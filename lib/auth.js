// Đăng nhập bằng số điện thoại + mật khẩu (không OTP).
// Mỗi tài khoản đăng nhập tối đa MAX_DEVICES (mặc định 4) thiết bị cùng lúc, loại nào cũng được.
// Đăng nhập thiết bị tiếp theo sẽ đăng xuất thiết bị đăng nhập lâu nhất.
// Mọi phiên hết hạn lúc 04:00 sáng mỗi ngày (giờ VN).
const crypto = require('crypto');
const db = require('./db');

const MAX_DEVICES = Math.max(1, Number(process.env.MAX_DEVICES) || 4);

// Phiên hết hạn vào giờ reset kế tiếp mỗi ngày (mặc định 4:00 sáng giờ Việt Nam, UTC+7)
const RESET_HOUR = Number(process.env.SESSION_RESET_HOUR ?? 4);
const TZ_OFFSET_H = Number(process.env.SESSION_TZ_OFFSET ?? 7);
const COOKIE = 'sid';
const DEVICE_LABEL = { mobile: 'điện thoại', desktop: 'máy tính' };

const replaced = new Map(); // tokenHash -> { t, reason: limit|password|remote } để báo lý do bị đăng xuất

const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');

// Thời điểm reset kế tiếp sau `from` (ms)
function nextReset(from = Date.now()) {
  const off = TZ_OFFSET_H * 3600 * 1000;
  const local = new Date(from + off); // dùng các hàm UTC để đọc "giờ địa phương"
  let reset = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate(), RESET_HOUR) - off;
  if (reset <= from) reset += 24 * 3600 * 1000;
  return reset;
}
const resetLabel = `${String(RESET_HOUR).padStart(2, '0')}:00`;

// Chuẩn hóa số VN: 0912345678 / 84912345678 / +84912345678 -> +84912345678
function normalizePhone(input) {
  const digits = String(input || '').replace(/[\s.\-()]/g, '');
  const m = digits.match(/^(?:\+?84|0)([35789]\d{8})$/);
  return m ? '+84' + m[1] : null;
}

// Phân loại thiết bị theo User-Agent: điện thoại/máy tính bảng -> mobile, còn lại -> desktop
function deviceType(userAgent) {
  return /Mobi|Android|iPhone|iPad|iPod|Windows Phone/i.test(String(userAgent || '')) ? 'mobile' : 'desktop';
}

class AuthError extends Error {
  constructor(status, message, code) { super(message); this.status = status; this.code = code; }
}

// ===== Mật khẩu (scrypt, có salt) =====
const MIN_PASSWORD = 5;
const MAX_FAILS = 5;                 // sai 5 lần liên tiếp
const LOCK_MS = 15 * 60 * 1000;      // thì khóa đăng nhập 15 phút
const fails = new Map();             // phone -> { n, until }

function scrypt(password, salt) {
  return new Promise((resolve, reject) =>
    crypto.scrypt(String(password), salt, 64, (err, key) => (err ? reject(err) : resolve(key))));
}
async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  return `scrypt$${salt.toString('base64')}$${(await scrypt(password, salt)).toString('base64')}`;
}
async function checkPassword(password, stored) {
  const [alg, salt, hash] = String(stored || '').split('$');
  if (alg !== 'scrypt') return false;
  const expected = Buffer.from(hash, 'base64');
  const got = await scrypt(password, Buffer.from(salt, 'base64'));
  return got.length === expected.length && crypto.timingSafeEqual(got, expected);
}
function validatePassword(pw) {
  pw = String(pw || '');
  if (pw.length < MIN_PASSWORD) throw new AuthError(400, `Mật khẩu phải có ít nhất ${MIN_PASSWORD} ký tự.`);
  if (pw.length > 100) throw new AuthError(400, 'Mật khẩu quá dài.');
  return pw;
}
function checkLock(phone) {
  const f = fails.get(phone);
  if (f && f.until > Date.now()) {
    const min = Math.ceil((f.until - Date.now()) / 60000);
    throw new AuthError(429, `Nhập sai quá nhiều lần. Thử lại sau ${min} phút.`);
  }
}
function recordFail(phone) {
  const f = fails.get(phone) || { n: 0, until: 0 };
  f.n++;
  if (f.n >= MAX_FAILS) { f.until = Date.now() + LOCK_MS; f.n = 0; }
  fails.set(phone, f);
  return f.until > Date.now() ? 0 : MAX_FAILS - f.n;
}

// Đăng ký: số mới, hoặc số đã dùng từ trước nhưng chưa đặt mật khẩu (giữ nguyên lịch sử link)
async function register(rawPhone, password, userAgent) {
  const phone = normalizePhone(rawPhone);
  if (!phone) throw new AuthError(400, 'Số điện thoại không hợp lệ.');
  validatePassword(password);
  if (db.getUser(phone)?.passwordHash) throw new AuthError(409, 'Số này đã được đăng ký. Vui lòng đăng nhập.');
  db.upsertUser(phone, { passwordHash: await hashPassword(password), passwordChangedAt: Date.now() });
  return createSession(phone, userAgent);
}

async function login(rawPhone, password, userAgent) {
  const phone = normalizePhone(rawPhone);
  if (!phone) throw new AuthError(400, 'Số điện thoại không hợp lệ.');
  checkLock(phone);
  const user = db.getUser(phone);
  if (!user?.passwordHash) throw new AuthError(404, 'Số này chưa đăng ký. Vui lòng chọn "Đăng ký".', 'NOT_REGISTERED');
  if (!(await checkPassword(password, user.passwordHash))) {
    const left = recordFail(phone);
    throw new AuthError(400, left ? `Mật khẩu không đúng (còn ${left} lần thử).` : 'Nhập sai quá nhiều lần. Thử lại sau 15 phút.');
  }
  fails.delete(phone);
  return createSession(phone, userAgent);
}

// Đổi mật khẩu: giữ phiên hiện tại, đăng xuất các thiết bị khác
async function changePassword(phone, sessionId, oldPassword, newPassword) {
  checkLock(phone);
  const user = db.getUser(phone);
  // Tài khoản cũ chưa có mật khẩu: cho đặt lần đầu, không cần mật khẩu hiện tại
  if (user?.passwordHash && !(await checkPassword(oldPassword, user.passwordHash))) {
    const left = recordFail(phone);
    throw new AuthError(400, left ? `Mật khẩu hiện tại không đúng (còn ${left} lần thử).` : 'Nhập sai quá nhiều lần. Thử lại sau 15 phút.');
  }
  fails.delete(phone);
  validatePassword(newPassword);
  if (user?.passwordHash && oldPassword === newPassword) throw new AuthError(400, 'Mật khẩu mới phải khác mật khẩu cũ.');
  db.upsertUser(phone, { passwordHash: await hashPassword(newPassword), passwordChangedAt: Date.now() });
  let n = 0;
  for (const s of [...db.getSessions(phone)]) {
    if (s.id === sessionId) continue;
    replaced.set(s.tokenHash, { t: Date.now(), reason: 'password' });
    db.removeSession(phone, s.id);
    n++;
  }
  return { loggedOutOthers: n };
}

// Tạo phiên mới; nếu đã đủ MAX_DEVICES thiết bị thì đăng xuất thiết bị đăng nhập lâu nhất
function createSession(phone, userAgent) {
  const now = Date.now();
  db.upsertUser(phone, { lastLoginAt: now });
  const list = db.getSessions(phone);
  for (const s of [...list]) if (now >= s.expiresAt) db.removeSession(phone, s.id); // bỏ phiên đã hết hạn

  const kicked = [];
  const active = [...db.getSessions(phone)].sort((a, b) => a.createdAt - b.createdAt);
  while (active.length >= MAX_DEVICES) {
    const old = active.shift();
    replaced.set(old.tokenHash, { t: now, reason: 'limit' });
    db.removeSession(phone, old.id);
    kicked.push(deviceName(old.device));
  }

  const id = crypto.randomBytes(6).toString('hex');
  const token = `${phone}.${id}.${crypto.randomBytes(32).toString('base64url')}`;
  const expiresAt = nextReset(now);
  db.addSession(phone, { id, tokenHash: sha(token), createdAt: now, lastSeen: now, expiresAt, device: String(userAgent || '').slice(0, 300) });
  const type = deviceType(userAgent);
  return { phone, token, sessionId: id, type, expiresAt, kickedOther: kicked.length > 0, kicked };
}

// Trả về { phone, sessionId, type, expiresAt } nếu token hợp lệ; ném lỗi kèm mã để giao diện báo đúng lý do
function authenticate(token) {
  if (!token) throw new AuthError(401, 'Vui lòng đăng nhập.', 'NO_SESSION');
  const [phone, id] = token.split('.');
  const s = id && db.getSession(phone, id);
  const h = sha(token);
  if (!s || s.tokenHash !== h) {
    const r = replaced.get(h);
    if (r?.reason === 'password') throw new AuthError(401, 'Mật khẩu vừa được đổi trên thiết bị khác. Vui lòng đăng nhập lại.', 'SESSION_REPLACED');
    if (r?.reason === 'remote') throw new AuthError(401, 'Thiết bị này đã bị đăng xuất từ một thiết bị khác.', 'SESSION_REPLACED');
    if (r) throw new AuthError(401, `Tài khoản này vừa đăng nhập trên thiết bị khác (tối đa ${MAX_DEVICES} thiết bị cùng lúc).`, 'SESSION_REPLACED');
    throw new AuthError(401, 'Phiên đăng nhập không còn hiệu lực.', 'NO_SESSION');
  }
  if (Date.now() >= s.expiresAt) {
    db.removeSession(phone, id);
    throw new AuthError(401, `Phiên đăng nhập đã hết hạn lúc ${resetLabel}. Vui lòng đăng nhập lại.`, 'SESSION_EXPIRED');
  }
  db.touchSession(phone, id);
  return { phone, sessionId: id, type: deviceType(s.device), expiresAt: s.expiresAt };
}

function logout(token) {
  if (!token) return;
  const [phone, id] = token.split('.');
  const s = id && db.getSession(phone, id);
  if (s && s.tokenHash === sha(token)) db.removeSession(phone, id);
}

// Danh sách thiết bị đang đăng nhập (để hiện trong mục Tài khoản)
function listDevices(phone, currentId) {
  const now = Date.now();
  return db.getSessions(phone)
    .filter((s) => now < s.expiresAt)
    .sort((a, b) => b.createdAt - a.createdAt)
    .map((s) => ({ id: s.id, name: deviceName(s.device), type: deviceType(s.device), createdAt: s.createdAt, lastSeen: s.lastSeen, current: s.id === currentId }));
}

// Đăng xuất một thiết bị khác của chính tài khoản
function logoutDevice(phone, currentId, id) {
  if (id === currentId) throw new AuthError(400, 'Dùng nút Đăng xuất để thoát thiết bị này.');
  const s = db.removeSession(phone, id);
  if (!s) throw new AuthError(404, 'Không tìm thấy thiết bị.');
  replaced.set(s.tokenHash, { t: Date.now(), reason: 'remote' });
}

// Tên thiết bị dễ đọc từ User-Agent, vd "iPhone · Safari", "Windows · Chrome"
function deviceName(ua) {
  ua = String(ua || '');
  const os = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android'
    : /Windows/.test(ua) ? 'Windows' : /Mac OS X|Macintosh/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : 'Thiết bị lạ';
  const br = /coc_coc/i.test(ua) ? 'Cốc Cốc' : /Edg\//.test(ua) ? 'Edge' : /Zalo/i.test(ua) ? 'Zalo'
    : /FBAN|FBAV/.test(ua) ? 'Facebook' : /Firefox|FxiOS/.test(ua) ? 'Firefox' : /Chrome|CriOS/.test(ua) ? 'Chrome'
    : /Safari/.test(ua) ? 'Safari' : '';
  return br ? `${os} · ${br}` : os;
}

// ===== Cookie =====
function readToken(req) {
  const m = (req.headers.cookie || '').match(new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`));
  return m ? decodeURIComponent(m[1]) : null;
}
function cookieHeader(token, expiresAt) {
  const secure = process.env.COOKIE_SECURE === '1' ? '; Secure' : '';
  return token
    ? `${COOKIE}=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Expires=${new Date(expiresAt).toUTCString()}${secure}`
    : `${COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secure}`;
}

// Dọn dữ liệu tạm định kỳ
setInterval(() => {
  const now = Date.now();
  for (const [k, v] of replaced) if (now - v.t > 2 * 24 * 3600 * 1000) replaced.delete(k);
  for (const [k, v] of fails) if (v.until < now && v.n === 0) fails.delete(k);
}, 60 * 60 * 1000).unref();

module.exports = { MAX_DEVICES, nextReset, resetLabel, deviceType, deviceName, DEVICE_LABEL, listDevices, logoutDevice, register, login, changePassword, hashPassword, MIN_PASSWORD, authenticate, logout, readToken, cookieHeader, normalizePhone, AuthError };
