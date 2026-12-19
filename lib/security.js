// Bảo mật lớp HTTP: HTTPS (mã hoá đường truyền), header bảo mật, chặn request từ trang khác,
// giới hạn số lần đăng nhập sai theo IP.
//
// HTTPS: mật khẩu chỉ được mã hoá trên đường truyền khi web chạy HTTPS. Hai cách:
//   1. Đặt Caddy/Nginx phía trước làm HTTPS (khuyên dùng khi đưa lên mạng, tự gia hạn chứng chỉ)
//      rồi đặt TRUST_PROXY=1 và FORCE_HTTPS=1.
//   2. Server tự chạy HTTPS: TLS_CERT_FILE + TLS_KEY_FILE (file PEM). HTTP_REDIRECT_PORT (vd 80)
//      để mở thêm cổng HTTP chỉ chuyển hướng sang HTTPS.
const fs = require('fs');
const http = require('http');
const https = require('https');
const access = require('./access');

const trustProxy = () => process.env.TRUST_PROXY === '1';

function isHttps(req) {
  if (req.socket.encrypted) return true;
  return trustProxy() && String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim() === 'https';
}

function hostOf(req) {
  const h = (trustProxy() && req.headers['x-forwarded-host']) || req.headers.host || '';
  return String(h).split(',')[0].trim().toLowerCase();
}

// Ảnh sản phẩm lấy thẳng từ máy chủ ảnh của Shopee
const IMG_HOSTS = 'https://*.susercontent.com https://*.shopee.vn https://cf.shopee.vn';
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'", // giao diện còn dùng vài thuộc tính style="" (không chạy được mã)
  `img-src 'self' data: ${IMG_HOSTS}`,
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

// Header gắn cho mọi câu trả lời. Trang quản trị ghi đè CSP bằng bản chặt hơn của nó.
function setHeaders(req, res) {
  res.setHeader('Content-Security-Policy', CSP);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  // Trình duyệt nhớ 180 ngày: chỉ vào web này bằng HTTPS (chỉ gửi khi đang là HTTPS)
  if (isHttps(req)) res.setHeader('Strict-Transport-Security', 'max-age=15552000');
}

// Request thay đổi dữ liệu (POST/PUT/PATCH/DELETE) gửi từ trang web khác → chặn (chống CSRF).
function crossSite(req) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return false;
  if (req.headers['sec-fetch-site'] === 'cross-site') return true;
  const origin = req.headers.origin;
  if (!origin) return false; // công cụ không phải trình duyệt (curl...) không gửi Origin
  try { return new URL(origin).host.toLowerCase() !== hostOf(req); } catch { return true; }
}

// Cookie đăng nhập: thêm Secure khi đang chạy HTTPS (cookie không bao giờ đi qua HTTP thường)
function secureCookie(req, cookie) {
  return isHttps(req) && !/;\s*Secure/i.test(cookie) ? cookie + '; Secure' : cookie;
}

// ===== Đăng nhập sai theo IP =====
// Khóa theo số điện thoại (lib/auth.js) không chặn được kiểu thử MỘT mật khẩu trên NHIỀU số.
// Mỗi IP được sai tối đa LOGIN_FAILS_PER_IP lần / 15 phút cho mọi thao tác đăng nhập, đăng ký, đặt lại mật khẩu.
const IP_WINDOW = 15 * 60 * 1000;
const IP_MAX = Number(process.env.LOGIN_FAILS_PER_IP) || 20;
const ipFails = new Map(); // ip -> { n, since }

function ipBlocked(req) {
  const f = ipFails.get(access.clientIp(req));
  if (!f || Date.now() - f.since > IP_WINDOW) return 0;
  return f.n >= IP_MAX ? Math.ceil((f.since + IP_WINDOW - Date.now()) / 60000) : 0;
}
function ipFail(req) {
  const ip = access.clientIp(req);
  let f = ipFails.get(ip);
  if (!f || Date.now() - f.since > IP_WINDOW) f = { n: 0, since: Date.now() };
  f.n++;
  ipFails.set(ip, f);
}
setInterval(() => {
  const now = Date.now();
  for (const [ip, f] of ipFails) if (now - f.since > IP_WINDOW) ipFails.delete(ip);
}, 5 * 60 * 1000).unref();

// ===== Tạo server: HTTP hoặc HTTPS =====
function tlsOptions() {
  const cert = process.env.TLS_CERT_FILE, key = process.env.TLS_KEY_FILE;
  if (!cert && !key) return null;
  if (!cert || !key) throw new Error('Cần đặt cả TLS_CERT_FILE và TLS_KEY_FILE để chạy HTTPS.');
  return { cert: fs.readFileSync(cert), key: fs.readFileSync(key), minVersion: 'TLSv1.2' };
}

function redirectToHttps(req, res) {
  const host = hostOf(req).replace(/:\d+$/, '');
  if (!/^[a-z0-9.-]+$/.test(host)) { res.writeHead(400); return res.end(); }
  const port = process.env.TLS_CERT_FILE ? Number(process.env.PORT || 3000) : 443;
  res.writeHead(308, { Location: `https://${host}${port === 443 ? '' : ':' + port}${req.url}` });
  res.end();
}

function createServer(handler) {
  const tls = tlsOptions();
  const force = process.env.FORCE_HTTPS === '1';
  const wrapped = (req, res) => {
    // Sau proxy HTTPS: ai vào bằng http:// thì chuyển sang https:// (trừ /api/health cho công cụ giám sát)
    if (force && !tls && !isHttps(req) && !req.url.startsWith('/api/health')) return redirectToHttps(req, res);
    setHeaders(req, res);
    return handler(req, res);
  };
  const server = tls ? https.createServer(tls, wrapped) : http.createServer(wrapped);
  server.tls = !!tls;
  const rport = Number(process.env.HTTP_REDIRECT_PORT);
  if (tls && rport) {
    http.createServer(redirectToHttps).listen(rport, () => console.log(`Cổng HTTP ${rport}: chuyển hướng sang HTTPS`));
  }
  return server;
}

module.exports = { createServer, isHttps, crossSite, secureCookie, ipBlocked, ipFail, setHeaders, CSP };
