// Phục vụ file tĩnh: giữ file trong bộ nhớ, nén sẵn gzip, trả 304 khi trình duyệt đã có bản mới nhất.
// Mỗi request chỉ stat() file (rẻ) để biết file có đổi không; đổi thì đọc và nén lại.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');

const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json',
};
const COMPRESSIBLE = /^(text\/|application\/(json|manifest\+json|javascript)|image\/svg)/;
const MIN_GZIP = 1024; // nhỏ hơn thì nén không đáng

const files = new Map(); // đường dẫn -> { mtimeMs, size, type, etag, raw, gz }

function acceptsGzip(req) {
  return /\bgzip\b/.test(req.headers['accept-encoding'] || '');
}

async function load(file) {
  const st = await fs.promises.stat(file);
  if (!st.isFile()) throw Object.assign(new Error('not a file'), { code: 'ENOENT' });
  const old = files.get(file);
  if (old && old.mtimeMs === st.mtimeMs && old.size === st.size) return old;
  const raw = await fs.promises.readFile(file);
  const type = MIME[path.extname(file)] || 'application/octet-stream';
  const gz = COMPRESSIBLE.test(type) && raw.length >= MIN_GZIP ? zlib.gzipSync(raw, { level: 9 }) : null;
  const etag = '"' + crypto.createHash('sha1').update(raw).digest('base64url').slice(0, 20) + '"';
  const entry = { mtimeMs: st.mtimeMs, size: st.size, type, etag, raw, gz };
  files.set(file, entry);
  return entry;
}

// Trả về false nếu không có file (để nơi gọi tự trả 404).
async function send(req, res, file, headers = {}) {
  let f;
  try { f = await load(file); } catch { return false; }
  const gzip = f.gz && acceptsGzip(req);
  const h = {
    'Content-Type': f.type,
    // Tên file không có mã phiên bản nên trình duyệt phải hỏi lại mỗi lần; nhờ ETag câu trả lời thường chỉ là 304 rỗng
    'Cache-Control': 'no-cache',
    ETag: f.etag,
    ...(f.gz ? { Vary: 'Accept-Encoding' } : {}),
    ...headers,
  };
  if (req.headers['if-none-match'] === f.etag) {
    res.writeHead(304, h);
    res.end();
    return true;
  }
  const body = gzip ? f.gz : f.raw;
  res.writeHead(200, { ...h, ...(gzip ? { 'Content-Encoding': 'gzip' } : {}), 'Content-Length': body.length });
  res.end(req.method === 'HEAD' ? undefined : body);
  return true;
}

// Nén câu trả lời JSON lớn (kết quả tìm kiếm, danh sách quản trị...) khi trình duyệt nhận gzip.
function sendJson(res, status, data, extra = {}) {
  const raw = Buffer.from(JSON.stringify(data));
  const h = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extra };
  const req = res.req;
  if (raw.length < MIN_GZIP || !req || !acceptsGzip(req)) {
    res.writeHead(status, { ...h, 'Content-Length': raw.length });
    return res.end(raw);
  }
  zlib.gzip(raw, { level: 6 }, (err, gz) => {
    if (res.headersSent || res.destroyed) return;
    if (err) { res.writeHead(status, { ...h, 'Content-Length': raw.length }); return res.end(raw); }
    res.writeHead(status, { ...h, 'Content-Encoding': 'gzip', Vary: 'Accept-Encoding', 'Content-Length': gz.length });
    res.end(gz);
  });
}

// JSON dùng lại nhiều lần (kết quả tìm kiếm trong cache): chuyển chuỗi + nén một lần, gửi bao nhiêu lần cũng được.
function prepareJson(data) {
  const raw = Buffer.from(JSON.stringify(data));
  return { data, raw, gz: raw.length >= MIN_GZIP ? zlib.gzipSync(raw, { level: 6 }) : null };
}

function sendPrepared(res, status, prep) {
  const gzip = prep.gz && res.req && acceptsGzip(res.req);
  const body = gzip ? prep.gz : prep.raw;
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Length': body.length,
    ...(prep.gz ? { Vary: 'Accept-Encoding' } : {}), ...(gzip ? { 'Content-Encoding': 'gzip' } : {}),
  });
  res.end(body);
}

module.exports = { send, sendJson, prepareJson, sendPrepared, MIME };
