// Tài khoản quản trị (chỉ một người: chủ web), tách riêng với tài khoản người dùng.
// Lần đầu: mở /admin, nhập mã thiết lập in trong cửa sổ chạy server + đặt mật khẩu quản trị.
// Mã thiết lập đổi mỗi lần khởi động server và hết tác dụng khi đã có mật khẩu.
const crypto = require('crypto');
const db = require('./db');
const box = require('./secretbox');
const totp = require('./totp');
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

/* ----- Xác thực 2 bước (TOTP) -----
   store.totpSecret: khóa (mã hoá, mục đích 'adminTotp'); store.totpAt: lúc bật; store.totpLast: bước mã đã dùng gần nhất
   (chống dùng lại một mã); store.recoveryCodes: hash SHA-256 của 10 mã dự phòng, cách nhau bởi dấu phẩy, mỗi mã dùng 1 lần. */
const TOTP_PURPOSE = 'adminTotp';
const TICKET_MS = 5 * 60 * 1000;          // đã đúng mật khẩu: có 5 phút để nhập mã 6 số
const tickets = new Map();                 // sha(ticket) -> { expires, tries }
const pending = new Map();                 // sha(token phiên) -> { secret, expires } (đang bật, chờ nhập mã đầu tiên)
const totpOn = () => !!store.totpSecret;
const recoveryList = () => (store.recoveryCodes ? String(store.recoveryCodes).split(',').filter(Boolean) : []);
const normCode = (c) => String(c || '').toUpperCase().replace(/[\s-]/g, '');
function newRecoveryCodes() {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // bỏ chữ dễ nhầm (I, O, 0, 1)
  const codes = Array.from({ length: 10 }, () => {
    const b = crypto.randomBytes(8);
    const s = [...b].map((x) => A[x % A.length]).join('');
    return s.slice(0, 4) + '-' + s.slice(4);
  });
  store.recoveryCodes = codes.map((c) => sha(normCode(c))).join(',');
  return codes;
}
// Kiểm tra mã 6 số từ app, hoặc một mã dự phòng (mã dự phòng bị xóa sau khi dùng). Trả về 'totp' | 'recovery' | null
function checkSecondFactor(code) {
  const c = normCode(code);
  if (/^\d{6}$/.test(c)) {
    const ctr = totp.verify(box.open(store.totpSecret, TOTP_PURPOSE), c, { lastCounter: Number(store.totpLast) || -1 });
    if (ctr < 0) return null;
    store.totpLast = ctr;
    return 'totp';
  }
  if (c.length === 8) {
    const h = sha(c), list = recoveryList();
    const i = list.findIndex((x) => crypto.timingSafeEqual(Buffer.from(x), Buffer.from(h)));
    if (i < 0) return null;
    list.splice(i, 1);
    store.recoveryCodes = list.join(',');
    return 'recovery';
  }
  return null;
}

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
  if (!crypto.timingSafeEqual(a, b)) { fail(ip); throw new AuthError(401, 'Mã thiết lập không đúng.'); }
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
  // Đã bật 2 bước: chưa tạo phiên, trả "vé" để nhập mã 6 số (bộ đếm sai theo IP giữ nguyên tới khi qua bước 2)
  if (totpOn()) {
    const ticket = crypto.randomBytes(24).toString('base64url');
    tickets.set(sha(ticket), { expires: Date.now() + TICKET_MS, tries: 0 });
    return { need2fa: true, ticket };
  }
  fails.delete(ip);
  store.lastLoginAt = Date.now();
  return newSession(ua);
}

async function login2fa(ticket, code, ip, ua) {
  checkLock(ip);
  const key = sha(String(ticket || ''));
  const t = tickets.get(key);
  if (!t || t.expires < Date.now() || !totpOn()) {
    tickets.delete(key);
    throw new AuthError(401, 'Hết thời gian nhập mã. Vui lòng nhập lại mật khẩu.', 'ticket');
  }
  const how = checkSecondFactor(code);
  if (!how) {
    fail(ip);
    if (++t.tries >= 5) { tickets.delete(key); throw new AuthError(401, 'Sai mã quá nhiều lần. Vui lòng nhập lại mật khẩu.', 'ticket'); }
    throw new AuthError(401, 'Mã xác thực không đúng. Mở app xác thực và nhập mã 6 số đang hiện.');
  }
  tickets.delete(key);
  fails.delete(ip);
  store.lastLoginAt = Date.now();
  const s = newSession(ua); // newSession gọi db.save(): lưu luôn totpLast / mã dự phòng đã dùng
  return { ...s, usedRecovery: how === 'recovery', recoveryLeft: recoveryList().length };
}

/* ----- Quản lý 2 bước (đã đăng nhập) ----- */
function totpStatus() {
  return { enabled: totpOn(), enabledAt: store.totpAt || null, recoveryLeft: recoveryList().length };
}
// Bước 1: tạo khóa mới, trả mã QR để quét. Chưa bật cho tới khi nhập đúng mã đầu tiên.
async function totpStart(req) {
  const cur = require_(req);
  if (totpOn()) throw new AuthError(409, 'Xác thực 2 bước đang bật.');
  const secret = totp.generateSecret();
  pending.set(cur.tokenHash, { secret, expires: Date.now() + 10 * 60 * 1000 });
  const url = totp.uri({ secret, label: 'Quản trị', issuer: 'LinkDeal' });
  const svg = await require('qrcode').toString(url, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' });
  return { secret: secret.replace(/(.{4})/g, '$1 ').trim(), svg };
}
// Bước 2: nhập mã 6 số đầu tiên từ app -> bật, trả 10 mã dự phòng (chỉ hiện 1 lần), đăng xuất các phiên khác
function totpEnable(req, code, ip) {
  const cur = require_(req);
  checkLock(ip);
  const p = pending.get(cur.tokenHash);
  if (!p || p.expires < Date.now()) throw new AuthError(400, 'Mã QR đã hết hạn. Bấm "Bật xác thực 2 bước" để tạo mã mới.');
  const ctr = totp.verify(p.secret, code);
  if (ctr < 0) { fail(ip); throw new AuthError(400, 'Mã chưa đúng. Kiểm tra giờ trên điện thoại đã tự động chưa rồi nhập mã đang hiện.'); }
  pending.delete(cur.tokenHash);
  store.totpSecret = box.seal(p.secret, TOTP_PURPOSE);
  store.totpAt = Date.now();
  store.totpLast = ctr;
  const codes = newRecoveryCodes();
  store.sessions = [cur];
  db.save();
  return { recoveryCodes: codes, ...totpStatus() };
}
// Tắt: cần mật khẩu + mã (6 số hoặc dự phòng)
async function totpDisable(req, password, code, ip) {
  require_(req);
  checkLock(ip);
  if (!totpOn()) return totpStatus();
  if (!(await checkPassword(String(password || ''), store.passwordHash))) { fail(ip); throw new AuthError(401, 'Mật khẩu quản trị không đúng.'); }
  if (!checkSecondFactor(code)) { fail(ip); throw new AuthError(401, 'Mã xác thực không đúng.'); }
  for (const k of ['totpSecret', 'totpAt', 'totpLast', 'recoveryCodes']) delete store[k];
  db.save();
  return totpStatus();
}
// Tạo bộ mã dự phòng mới (bộ cũ hết hiệu lực): cần mã 6 số đang hiện
function totpNewRecovery(req, code, ip) {
  require_(req);
  checkLock(ip);
  if (!totpOn()) throw new AuthError(400, 'Chưa bật xác thực 2 bước.');
  const c = normCode(code);
  if (!/^\d{6}$/.test(c) || checkSecondFactor(c) !== 'totp') { fail(ip); throw new AuthError(401, 'Mã xác thực không đúng.'); }
  const codes = newRecoveryCodes();
  db.save();
  return { recoveryCodes: codes, ...totpStatus() };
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
  for (const [k, v] of tickets) if (v.expires < now) tickets.delete(k);
  for (const [k, v] of pending) if (v.expires < now) pending.delete(k);
}, 3600 * 1000).unref();

module.exports = { totpStatus, totpStart, totpEnable, totpDisable, totpNewRecovery, login2fa, configured, setupCode: () => setupCode, setupCodeFixed: !!fixedCode, setup, login, logout, current, require: require_, changePassword, cookieHeader, MIN_PASSWORD };
