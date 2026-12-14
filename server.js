// Server tối giản, không cần cài thư viện: node server.js
const http = require('http');
const fs = require('fs');
const path = require('path');

loadEnv(path.join(__dirname, '.env'));

const PORT = Number(process.env.PORT) || 3000;
const USE_MOCK = !(process.env.SHOPEE_APP_ID && process.env.SHOPEE_SECRET) || process.env.USE_MOCK === '1';
const provider = USE_MOCK ? require('./lib/mock') : require('./lib/shopee');

const PUBLIC_DIR = path.join(__dirname, 'public');
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml' };

// Cache kết quả tìm kiếm 5 phút để tiết kiệm hạn mức API
const cache = new Map();
const CACHE_TTL = 5 * 60 * 1000;

// Giới hạn tốc độ đơn giản theo IP: 30 request / phút
const hits = new Map();
function rateLimited(ip) {
  const now = Date.now();
  const arr = (hits.get(ip) || []).filter((t) => now - t < 60_000);
  arr.push(now);
  hits.set(ip, arr);
  return arr.length > 30;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  try {
    if (url.pathname.startsWith('/api/')) {
      if (rateLimited(req.socket.remoteAddress)) return json(res, 429, { error: 'Quá nhiều yêu cầu, thử lại sau 1 phút.' });

      if (req.method === 'GET' && url.pathname === '/api/search') {
        const q = (url.searchParams.get('q') || '').trim();
        const page = Math.max(1, Number(url.searchParams.get('page')) || 1);
        const sort = url.searchParams.get('sort') || 'relevance';
        if (!q) return json(res, 400, { error: 'Thiếu từ khóa.' });
        const key = `${q.toLowerCase()}|${page}|${sort}`;
        const hit = cache.get(key);
        if (hit && Date.now() - hit.t < CACHE_TTL) return json(res, 200, hit.data);
        const data = await provider.searchProducts({ keyword: q, page, sort, limit: 20 });
        cache.set(key, { t: Date.now(), data });
        return json(res, 200, data);
      }

      if (req.method === 'POST' && url.pathname === '/api/link') {
        const body = await readJson(req);
        if (!body.url || !/^https:\/\/([a-z0-9-]+\.)*shopee\.vn\//i.test(body.url)) {
          return json(res, 400, { error: 'Link sản phẩm không hợp lệ.' });
        }
        const subId = String(body.subId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 50);
        const shortLink = await provider.generateShortLink({ originUrl: body.url, subIds: subId ? [subId] : [] });
        return json(res, 200, { shortLink });
      }

      if (url.pathname === '/api/status') return json(res, 200, { mode: USE_MOCK ? 'mock' : 'live' });
      return json(res, 404, { error: 'Không tìm thấy.' });
    }

    // File tĩnh
    let file = path.normalize(path.join(PUBLIC_DIR, url.pathname === '/' ? 'index.html' : url.pathname));
    if (!file.startsWith(PUBLIC_DIR)) return json(res, 403, { error: 'Forbidden' });
    fs.readFile(file, (err, buf) => {
      if (err) return json(res, 404, { error: 'Không tìm thấy.' });
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
      res.end(buf);
    });
  } catch (e) {
    console.error(e);
    json(res, 502, { error: e.message || 'Lỗi máy chủ.' });
  }
});

server.listen(PORT, () => {
  console.log(`Chạy tại http://localhost:${PORT}  (chế độ: ${USE_MOCK ? 'DỮ LIỆU GIẢ' : 'SHOPEE API THẬT'})`);
});

function json(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (c) => { raw += c; if (raw.length > 10_000) req.destroy(); });
    req.on('end', () => { try { resolve(JSON.parse(raw || '{}')); } catch { reject(new Error('JSON không hợp lệ.')); } });
    req.on('error', reject);
  });
}

function loadEnv(file) {
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}
