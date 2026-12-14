// Đăng nhập bằng số điện thoại + mật khẩu (không OTP).
// Mỗi số giữ tối đa 2 phiên: 1 trên điện thoại + 1 trên máy tính.
// Đăng nhập trên thiết bị mới cùng loại sẽ đá thiết bị cũ ra.
// Mọi phiên hết hạn lúc 04:00 sáng mỗi ngày (giờ VN).
const crypto = require('crypto');
const db = require('./db');

// Phiên hết hạn vào giờ reset kế tiếp mỗi ngày (mặc định 4:00 sáng giờ Việt Nam, UTC+7)
const RESET_HOUR = Number(process.env.SESSION_RESET_HOUR ?? 4);
const TZ_OFFSET_H = Number(process.env.SESSION_TZ_OFFSET ?? 7);
const COOKIE = 'sid';
const DEVICE_LABEL = { mobile: 'điện thoại', desktop: 'máy tính' };

const replaced = new Map(); // tokenHash -> { t, type } để báo "đăng nhập ở thiết bị khác"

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

// Đổi mật khẩu: giữ phiên hiện tại, đăng xuất thiết bị còn lại (nếu có)
async function changePassword(phone, type, oldPassword, newPassword) {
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
  const other = type === 'mobile' ? 'desktop' : 'mobile';
  const s = db.getSession(phone, other);
  if (s) {
    replaced.set(s.tokenHash, { t: Date.now(), reason: 'password' });
    db.deleteSession(phone, other);
  }
  return { loggedOutOther: !!s };
}

function createSession(phone, userAgent) {
  const type = deviceType(userAgent);
  db.upsertUser(phone, { lastLoginAt: Date.now() });
  const token = `${phone}.${type}.${crypto.randomBytes(32).toString('base64url')}`;
  const now = Date.now();
  const expiresAt = nextReset(now);
  const old = db.setSession(phone, type, {
    tokenHash: sha(token), createdAt: now, lastSeen: now, expiresAt, device: String(userAgent || '').slice(0, 200),
  });
  const kickedOther = !!old && now < old.expiresAt;
  if (kickedOther) replaced.set(old.tokenHash, { t: now, type });
  return { phone, token, type, expiresAt, kickedOther };
}

// Trả về { phone, type, expiresAt } nếu token hợp lệ; ném lỗi kèm mã để giao diện báo đúng lý do
function authenticate(token) {
  if (!token) throw new AuthError(401, 'Vui lòng đăng nhập.', 'NO_SESSION');
  const [phone, type] = token.split('.');
  const s = DEVICE_LABEL[type] && db.getSession(phone, type);
  const h = sha(token);
  if (!s || s.tokenHash !== h) {
    const r = replaced.get(h);
    if (r?.reason === 'password') throw new AuthError(401, 'Mật khẩu vừa được đổi trên thiết bị khác. Vui lòng đăng nhập lại.', 'SESSION_REPLACED');
    if (r) throw new AuthError(401, `Số điện thoại này vừa đăng nhập trên một ${DEVICE_LABEL[r.type]} khác.`, 'SESSION_REPLACED');
    throw new AuthError(401, 'Phiên đăng nhập không còn hiệu lực.', 'NO_SESSION');
  }
  if (Date.now() >= s.expiresAt) {
    db.deleteSession(phone, type);
    throw new AuthError(401, `Phiên đăng nhập đã hết hạn lúc ${resetLabel}. Vui lòng đăng nhập lại.`, 'SESSION_EXPIRED');
  }
  db.touchSession(phone, type);
  return { phone, type, expiresAt: s.expiresAt };
}

function logout(token) {
  if (!token) return;
  const [phone, type] = token.split('.');
  const s = db.getSession(phone, type);
  if (s && s.tokenHash === sha(token)) db.deleteSession(phone, type);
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

module.exports = { nextReset, resetLabel, deviceType, DEVICE_LABEL, register, login, changePassword, hashPassword, MIN_PASSWORD, authenticate, logout, readToken, cookieHeader, normalizePhone, AuthError };
