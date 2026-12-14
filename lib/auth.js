// Đăng nhập chỉ bằng số điện thoại (không OTP, không mật khẩu).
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

function login(rawPhone, userAgent) {
  const phone = normalizePhone(rawPhone);
  if (!phone) throw new AuthError(400, 'Số điện thoại không hợp lệ.');
  const type = deviceType(userAgent);

  db.upsertUser(phone);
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
}, 60 * 60 * 1000).unref();

module.exports = { nextReset, resetLabel, deviceType, DEVICE_LABEL, login, authenticate, logout, readToken, cookieHeader, normalizePhone, AuthError };
