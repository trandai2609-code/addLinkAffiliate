// Đăng nhập bằng số điện thoại + OTP. Mỗi số chỉ giữ 1 phiên:
// đăng nhập ở thiết bị mới sẽ tự đăng xuất thiết bị cũ.
const crypto = require('crypto');
const db = require('./db');
const sms = require('./sms');

const OTP_TTL = 5 * 60 * 1000;        // mã OTP hết hạn sau 5 phút
const OTP_RESEND = 60 * 1000;         // gửi lại sau 60 giây
const OTP_MAX_ATTEMPTS = 5;           // nhập sai tối đa 5 lần
const OTP_MAX_PER_DAY = 10;           // mỗi số tối đa 10 mã / ngày
const SESSION_TTL = 30 * 24 * 3600 * 1000; // phiên sống 30 ngày
const COOKIE = 'sid';

const otps = new Map();     // phone -> { hash, expires, attempts, sentAt }
const otpCount = new Map(); // phone -> { day, n }
const replaced = new Map(); // tokenHash -> thời điểm bị thay (để báo "đăng nhập ở nơi khác")

const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');

// Chuẩn hóa số VN: 0912345678 / 84912345678 / +84912345678 -> +84912345678
function normalizePhone(input) {
  const digits = String(input || '').replace(/[\s.\-()]/g, '');
  const m = digits.match(/^(?:\+?84|0)([35789]\d{8})$/);
  return m ? '+84' + m[1] : null;
}

class AuthError extends Error {
  constructor(status, message, code) { super(message); this.status = status; this.code = code; }
}

async function requestOtp(rawPhone) {
  const phone = normalizePhone(rawPhone);
  if (!phone) throw new AuthError(400, 'Số điện thoại không hợp lệ.');

  const now = Date.now();
  const prev = otps.get(phone);
  if (prev && now - prev.sentAt < OTP_RESEND) {
    const wait = Math.ceil((OTP_RESEND - (now - prev.sentAt)) / 1000);
    throw new AuthError(429, `Vui lòng đợi ${wait} giây để gửi lại mã.`);
  }
  const day = new Date().toISOString().slice(0, 10);
  const cnt = otpCount.get(phone);
  const n = cnt && cnt.day === day ? cnt.n : 0;
  if (n >= OTP_MAX_PER_DAY) throw new AuthError(429, 'Số này đã yêu cầu quá nhiều mã hôm nay.');

  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
  otps.set(phone, { hash: sha(phone + code), expires: now + OTP_TTL, attempts: 0, sentAt: now });
  otpCount.set(phone, { day, n: n + 1 });

  const extra = await sms.sendOtp(phone, code);
  return { phone, resendIn: OTP_RESEND / 1000, ...extra };
}

function verifyOtp(rawPhone, code, device) {
  const phone = normalizePhone(rawPhone);
  const rec = phone && otps.get(phone);
  if (!rec || Date.now() > rec.expires) throw new AuthError(400, 'Mã đã hết hạn, vui lòng gửi lại.');
  if (rec.attempts >= OTP_MAX_ATTEMPTS) throw new AuthError(429, 'Nhập sai quá nhiều lần, vui lòng gửi lại mã.');
  rec.attempts++;
  const ok = crypto.timingSafeEqual(Buffer.from(rec.hash), Buffer.from(sha(phone + String(code || '').trim())));
  if (!ok) throw new AuthError(400, `Mã không đúng (còn ${OTP_MAX_ATTEMPTS - rec.attempts} lần thử).`);
  otps.delete(phone);

  db.upsertUser(phone);
  const token = `${phone}.${crypto.randomBytes(32).toString('base64url')}`;
  const now = Date.now();
  const old = db.setSession(phone, { tokenHash: sha(token), createdAt: now, lastSeen: now, device: String(device || '').slice(0, 200) });
  if (old) replaced.set(old.tokenHash, now); // phiên cũ bị đá ra
  return { phone, token, kickedOther: !!old };
}

// Trả về phone nếu token hợp lệ; ném lỗi kèm mã để giao diện báo đúng lý do
function authenticate(token) {
  if (!token) throw new AuthError(401, 'Vui lòng đăng nhập.', 'NO_SESSION');
  const phone = token.split('.')[0];
  const s = db.getSession(phone);
  const h = sha(token);
  if (!s || s.tokenHash !== h) {
    if (replaced.has(h)) throw new AuthError(401, 'Số điện thoại này vừa đăng nhập trên thiết bị khác.', 'SESSION_REPLACED');
    throw new AuthError(401, 'Phiên đăng nhập không còn hiệu lực.', 'NO_SESSION');
  }
  if (Date.now() - s.createdAt > SESSION_TTL) {
    db.deleteSession(phone);
    throw new AuthError(401, 'Phiên đăng nhập đã hết hạn.', 'NO_SESSION');
  }
  db.touchSession(phone);
  return phone;
}

function logout(token) {
  if (!token) return;
  const phone = token.split('.')[0];
  const s = db.getSession(phone);
  if (s && s.tokenHash === sha(token)) db.deleteSession(phone);
}

// ===== Cookie =====
function readToken(req) {
  const m = (req.headers.cookie || '').match(new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`));
  return m ? decodeURIComponent(m[1]) : null;
}
function cookieHeader(token) {
  const secure = process.env.COOKIE_SECURE === '1' ? '; Secure' : '';
  return token
    ? `${COOKIE}=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_TTL / 1000}${secure}`
    : `${COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secure}`;
}

// Dọn dữ liệu tạm định kỳ
setInterval(() => {
  const now = Date.now();
  for (const [k, v] of otps) if (now > v.expires) otps.delete(k);
  for (const [k, t] of replaced) if (now - t > 7 * 24 * 3600 * 1000) replaced.delete(k);
}, 10 * 60 * 1000).unref();

module.exports = { requestOtp, verifyOtp, authenticate, logout, readToken, cookieHeader, normalizePhone, AuthError };
