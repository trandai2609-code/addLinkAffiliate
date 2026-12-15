// Tài khoản quản trị (chỉ một người: chủ web), tách riêng với tài khoản người dùng.
// Lần đầu: mở /admin, nhập mã thiết lập in trong cửa sổ chạy server + đặt mật khẩu quản trị.
// Mã thiết lập đổi mỗi lần khởi động server và hết tác dụng khi đã có mật khẩu.
const crypto = require('crypto');
const db = require('./db');
const { hashPassword, checkPassword, AuthError } = require('./auth');

const COOKIE = 'adm';
const SESSION_MS = 12 * 3600 * 1000;   // phiên quản trị 12 giờ
const MAX_SESSIONS = 5;
const MIN_PASSWORD = 8;
const MAX_FAILS = 5, LOCK_MS = 15 * 60 * 1000;

const store = db.section('admin');
if (!Array.isArray(store.sessions)) store.sessions = [];
const sha = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
const fails = new Map(); // ip -> { n, until }

const configured = () => !!store.passwordHash;
// Mã thiết lập: lấy từ ADMIN_SETUP_CODE trong .env nếu có (không đưa lên git), không thì tạo ngẫu nhiên 8 ký tự
// và chỉ hiện trong console server. Dùng được một lần, hết tác dụng khi đã đặt mật khẩu quản trị.
const fixedCode = String(process.env.ADMIN_SETUP_CODE || '').trim().toUpperCase();
const setupCode = configured() ? null : fixedCode || crypto.randomBytes(4).toString('hex').toUpperCase();

function checkLock(ip) {
  const f = fails.get(ip);
  if (f && f.until > Date.now()) {
    throw new AuthError(429, `Sai quá nhiều lần. Thử lại sau ${Math.ceil((f.until - Date.now()) / 60000)} phút.`);
  }
}
function fail(ip) {
  const f = fails.get(ip) || { n: 0, until: 0 };
  f.n++;
  if (f.n >= MAX_FAILS) { f.until = Date.now() + LOCK_MS; f.n = 0; }
  fails.set(ip, f);
}
function validate(pw) {
  pw = String(pw || '');
  if (pw.length < MIN_PASSWORD) throw new AuthError(400, `Mật khẩu quản trị phải có ít nhất ${MIN_PASSWORD} ký tự.`);
  if (pw.length > 100) throw new AuthError(400, 'Mật khẩu quá dài.');
  return pw;
}
function newSession(ua) {
  const token = crypto.randomBytes(32).toString('base64url');
  const now = Date.now();
  store.sessions = store.sessions.filter((s) => s.expiresAt > now);
  store.sessions.push({ tokenHash: sha(token), createdAt: now, expiresAt: now + SESSION_MS, ua: String(ua || '').slice(0, 200) });
  if (store.sessions.length > MAX_SESSIONS) store.sessions.splice(0, store.sessions.length - MAX_SESSIONS);
  db.save();
  return { token, expiresAt: now + SESSION_MS };
}

async function setup(code, password, ip, ua) {
  if (configured()) throw new AuthError(409, 'Tài khoản quản trị đã được thiết lập. Hãy đăng nhập.');
  checkLock(ip);
  const a = Buffer.from(sha(String(code || '').trim().toUpperCase())), b = Buffer.from(sha(setupCode));
  if (!crypto.timingSafeEqual(a, b)) { fail(ip); throw new AuthError(401, 'Mã thiết lập không đúng. Xem mã trong cửa sổ chạy server.'); }
  store.passwordHash = await hashPassword(validate(password));
  store.passwordChangedAt = Date.now();
  fails.delete(ip);
  return newSession(ua);
}

async function login(password, ip, ua) {
  if (!configured()) throw new AuthError(409, 'Chưa thiết lập tài khoản quản trị.', 'not_configured');
  checkLock(ip);
  if (!(await checkPassword(String(password || ''), store.passwordHash))) {
    fail(ip);
    throw new AuthError(401, 'Mật khẩu quản trị không đúng.');
  }
  fails.delete(ip);
  store.lastLoginAt = Date.now();
  return newSession(ua);
}

function readToken(req) {
  const m = (req.headers.cookie || '').match(new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`));
  return m ? decodeURIComponent(m[1]) : null;
}
function current(req) {
  const t = readToken(req);
  if (!t || !configured()) return null;
  const h = sha(t);
  return store.sessions.find((s) => s.tokenHash === h && s.expiresAt > Date.now()) || null;
}
function require_(req) {
  const s = current(req);
  if (!s) throw new AuthError(401, 'Phiên quản trị đã hết hạn, vui lòng đăng nhập lại.', 'admin_auth');
  return s;
}
function logout(req) {
  const t = readToken(req);
  if (!t) return;
  const h = sha(t);
  store.sessions = store.sessions.filter((s) => s.tokenHash !== h);
  db.save();
}

// Đổi mật khẩu: đăng xuất mọi phiên quản trị khác, giữ phiên hiện tại
async function changePassword(req, oldPassword, newPassword, ip) {
  const cur = require_(req);
  checkLock(ip);
  if (!(await checkPassword(String(oldPassword || ''), store.passwordHash))) { fail(ip); throw new AuthError(401, 'Mật khẩu hiện tại không đúng.'); }
  store.passwordHash = await hashPassword(validate(newPassword));
  store.passwordChangedAt = Date.now();
  store.sessions = [cur];
  db.save();
  return { ok: true };
}

function cookieHeader(token, expiresAt) {
  const secure = process.env.COOKIE_SECURE === '1' ? '; Secure' : '';
  return token
    ? `${COOKIE}=${encodeURIComponent(token)}; HttpOnly; SameSite=Strict; Path=/; Expires=${new Date(expiresAt).toUTCString()}${secure}`
    : `${COOKIE}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0${secure}`;
}

setInterval(() => {
  const now = Date.now();
  for (const [k, v] of fails) if (v.until < now) fails.delete(k);
}, 3600 * 1000).unref();

module.exports = { configured, setupCode: () => setupCode, setupCodeFixed: !!fixedCode, setup, login, logout, current, require: require_, changePassword, cookieHeader, MIN_PASSWORD };
