// Đăng nhập bằng số điện thoại + mật khẩu (không OTP).
// Mỗi tài khoản đăng nhập tối đa MAX_DEVICES (mặc định 4) thiết bị cùng lúc, loại nào cũng được.
// Đăng nhập thiết bị tiếp theo sẽ đăng xuất thiết bị đăng nhập lâu nhất.
// Mọi phiên hết hạn lúc 04:00 sáng mỗi ngày (giờ VN).
const crypto = require('crypto');
const db = require('./db');
const settings = require('./settings');

// Số thiết bị tối đa và việc cho đăng ký mới: đổi ở trang quản trị (Cài đặt chung)
const maxDevices = () => settings.get('maxDevices');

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
const MIN_PASSWORD = 8;              // mật khẩu MỚI (đặt / đổi / đặt lại); mật khẩu cũ ngắn hơn vẫn đăng nhập được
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
// Mật khẩu hay bị dò nhất (bản rút gọn), so sánh không phân biệt hoa thường
const COMMON = new Set(['12345678', '123456789', '1234567890', '87654321', '11111111', '00000000', '88888888', '66666666',
  '99999999', '12341234', '11223344', '123123123', 'password', 'password1', 'abc12345', 'abcd1234', 'qwerty123', 'qwertyui',
  'iloveyou', 'matkhau123', 'matkhau1', 'anhyeuem', 'emyeuanh', 'linkdeal', 'linkdeal123', 'shopee123', '1q2w3e4r', 'aa123456']);
function validatePassword(pw, phone) {
  pw = String(pw || '');
  if (pw.length < MIN_PASSWORD) throw new AuthError(400, `Mật khẩu phải có ít nhất ${MIN_PASSWORD} ký tự.`);
  if (pw.length > 100) throw new AuthError(400, 'Mật khẩu quá dài.');
  if (COMMON.has(pw.toLowerCase()) || /^(.)\1+$/.test(pw)) throw new AuthError(400, 'Mật khẩu này quá dễ đoán. Hãy chọn mật khẩu khác.');
  const local = phone ? '0' + String(phone).replace(/^\+84/, '') : '';
  if (local && (pw.includes(local) || pw.includes(local.slice(1)))) throw new AuthError(400, 'Mật khẩu không được chứa số điện thoại.');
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

// ===== Email =====
function normalizeEmail(input) {
  const e = String(input || '').trim().toLowerCase();
  return e.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e) ? e : null;
}
function checkEmailFree(email, phone) {
  const other = db.findUserByEmail(email);
  if (other && other.phone !== phone) throw new AuthError(409, 'Email này đã được dùng cho tài khoản khác.');
}

// Đăng ký: số mới, hoặc số đã dùng từ trước nhưng chưa đặt mật khẩu (giữ nguyên lịch sử link)
async function register(rawPhone, password, rawEmail, userAgent) {
  const phone = normalizePhone(rawPhone);
  if (!phone) throw new AuthError(400, 'Số điện thoại không hợp lệ.');
  const email = normalizeEmail(rawEmail);
  if (!email) throw new AuthError(400, 'Email không hợp lệ (dùng để lấy lại mật khẩu khi quên).');
  validatePassword(password, phone);
  if (db.getUser(phone)?.passwordHash) throw new AuthError(409, 'Số này đã được đăng ký. Vui lòng đăng nhập.');
  if (!settings.get('allowRegister') && !db.getUser(phone)) throw new AuthError(403, 'Hiện LinkDeal tạm ngừng nhận đăng ký mới. Vui lòng quay lại sau.');
  checkEmailFree(email, phone);
  db.upsertUser(phone, { email, passwordHash: await hashPassword(password), passwordChangedAt: Date.now() });
  return createSession(phone, userAgent);
}

// Thêm/đổi email: chỉ cần đang đăng nhập, không hỏi lại mật khẩu
async function setEmail(phone, rawEmail) {
  const email = normalizeEmail(rawEmail);
  if (!email) throw new AuthError(400, 'Email không hợp lệ.');
  checkEmailFree(email, phone);
  db.upsertUser(phone, { email });
  return { email };
}

// Chỉnh sửa thông tin (số điện thoại, email). Đổi số: dữ liệu chuyển sang số mới,
// các thiết bị khác bị đăng xuất, thiết bị hiện tại nhận phiên mới theo số mới.
async function updateProfile(phone, sessionId, { phone: rawPhone, email: rawEmail }, userAgent) {
  const newPhone = normalizePhone(rawPhone);
  if (!newPhone) throw new AuthError(400, 'Số điện thoại không hợp lệ.');
  const email = normalizeEmail(rawEmail);
  if (!email) throw new AuthError(400, 'Email không hợp lệ (dùng để lấy lại mật khẩu khi quên).');
  checkEmailFree(email, phone);
  const changePhone = newPhone !== phone;
  if (changePhone && db.getUser(newPhone)) throw new AuthError(409, 'Số điện thoại này đã có tài khoản khác.');
  if (db.getUser(phone)?.email !== email) clearReset(phone); // đổi email: link đã gửi tới email cũ hết hiệu lực
  db.upsertUser(phone, { email });
  if (!changePhone) return { phone, email, phoneChanged: false };

  const current = db.getSession(phone, sessionId);
  const old = db.renameUser(phone, newPhone);
  for (const s of old) if (s.id !== sessionId) replaced.set(s.tokenHash, { t: Date.now(), reason: 'phone' });
  if (current) replaced.set(current.tokenHash, { t: Date.now(), reason: 'phone' });
  const session = createSession(newPhone, userAgent);
  return { ...session, email, phoneChanged: true, loggedOutOthers: old.length - (current ? 1 : 0) };
}

// ===== Quên mật khẩu: gửi link đặt lại qua email =====
const RESET_TTL = 30 * 60 * 1000;        // link có hiệu lực 30 phút
// Link đặt lại lưu trong DB, ở hồ sơ khách: user.reset = { hash, expires, asks }
// (hash = sha256 của token, không lưu token gốc; asks = thời điểm các lần yêu cầu, tối đa 3 lần / giờ).
// Server khởi động lại thì link đã gửi vẫn dùng được.
const findReset = (hash) => db.allUsers().find((u) => u.reset?.hash === hash) || null;
const clearReset = (phone) => { const u = db.getUser(phone); if (u?.reset?.hash) db.upsertUser(phone, { reset: { asks: u.reset.asks || [] } }); };

// showDevLink: chỉ true khi email ở chế độ thử VÀ người bấm đang ngồi ngay trên máy chạy server.
// Không bao giờ trả link cho người khác: biết số điện thoại là chiếm được tài khoản.
async function requestReset(rawEmail, baseUrl, sendMail, { showDevLink = false } = {}) {
  const email = normalizeEmail(rawEmail);
  if (!email) throw new AuthError(400, 'Email không hợp lệ. Nhập email bạn đã khai trong tài khoản, ví dụ ban@gmail.com.');
  const user = db.findUserByEmail(email);
  const phone = user?.phone;
  // Luôn trả cùng một câu trả lời để người lạ không dò được email nào đã đăng ký
  const generic = { message: `Nếu ${email} là email của một tài khoản LinkDeal, link đặt lại mật khẩu đã được gửi tới đó. Link có hiệu lực 30 phút; nhớ xem cả thư mục Spam.` };
  if (!user || !user.passwordHash || user.disabled) return generic;

  const now = Date.now();
  const asks = (user.reset?.asks || []).filter((t) => now - t < 3600e3);
  if (asks.length >= 3) throw new AuthError(429, 'Bạn đã yêu cầu quá nhiều lần. Vui lòng thử lại sau 1 giờ.');

  // Chỉ link mới nhất có hiệu lực (ghi đè hash cũ)
  const token = crypto.randomBytes(32).toString('base64url');
  db.upsertUser(phone, { reset: { hash: sha(token), expires: now + RESET_TTL, asks: [...asks, now] } });
  const link = `${baseUrl}/#reset=${token}`;
  const r = await sendMail({
    to: user.email,
    subject: 'LinkDeal – Đặt lại mật khẩu',
    text: `Xin chào,\n\nBạn (hoặc ai đó) vừa yêu cầu đặt lại mật khẩu cho tài khoản ${phone.replace('+84', '0')}.\n`
      + `Bấm link sau để đặt mật khẩu mới (hiệu lực 30 phút):\n${link}\n\nNếu không phải bạn, hãy bỏ qua email này.`,
    html: `<p>Xin chào,</p><p>Bạn (hoặc ai đó) vừa yêu cầu đặt lại mật khẩu cho tài khoản <b>${phone.replace('+84', '0')}</b>.</p>`
      + `<p><a href="${link}" style="display:inline-block;padding:12px 20px;background:#0b7a6e;color:#fff;border-radius:8px;text-decoration:none">Đặt mật khẩu mới</a></p>`
      + `<p>Link có hiệu lực 30 phút. Nếu không phải bạn, hãy bỏ qua email này.</p>`,
  });
  return r.mock && showDevLink ? { ...generic, devLink: link } : generic;
}

function checkResetToken(token) {
  const u = token ? findReset(sha(String(token))) : null;
  if (!u || Date.now() > u.reset.expires || u.disabled) throw new AuthError(400, 'Link đặt lại mật khẩu không hợp lệ, đã dùng hoặc đã hết hạn. Vui lòng yêu cầu link mới.');
  return { phone: u.phone, expires: u.reset.expires };
}

async function resetPassword(token, newPassword, userAgent) {
  const rec = checkResetToken(token);
  validatePassword(newPassword, rec.phone);
  clearReset(rec.phone); // link chỉ dùng được một lần
  db.upsertUser(rec.phone, { passwordHash: await hashPassword(newPassword), passwordChangedAt: Date.now() });
  fails.delete(rec.phone);
  // Đăng xuất mọi thiết bị đang dùng mật khẩu cũ
  for (const s of [...db.getSessions(rec.phone)]) {
    replaced.set(s.tokenHash, { t: Date.now(), reason: 'password' });
    db.removeSession(rec.phone, s.id);
  }
  return createSession(rec.phone, userAgent);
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
  validatePassword(newPassword, phone);
  if (user?.passwordHash && oldPassword === newPassword) throw new AuthError(400, 'Mật khẩu mới phải khác mật khẩu cũ.');
  clearReset(phone);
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
  if (db.getUser(phone)?.disabled) throw new AuthError(403, 'Tài khoản này đã bị khóa. Vui lòng liên hệ hỗ trợ.', 'DISABLED');
  const now = Date.now();
  db.upsertUser(phone, { lastLoginAt: now });
  const list = db.getSessions(phone);
  for (const s of [...list]) if (now >= s.expiresAt) db.removeSession(phone, s.id); // bỏ phiên đã hết hạn

  const kicked = [];
  const active = [...db.getSessions(phone)].sort((a, b) => a.createdAt - b.createdAt);
  while (active.length >= maxDevices()) {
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
    if (r?.reason === 'phone') throw new AuthError(401, 'Số điện thoại của tài khoản vừa được đổi. Vui lòng đăng nhập bằng số mới.', 'SESSION_REPLACED');
    if (r?.reason === 'disabled') throw new AuthError(401, 'Tài khoản này đã bị khóa. Vui lòng liên hệ hỗ trợ.', 'SESSION_REPLACED');
    if (r?.reason === 'admin') throw new AuthError(401, 'Phiên đăng nhập đã được quản trị viên kết thúc. Vui lòng đăng nhập lại.', 'SESSION_REPLACED');
    if (r?.reason === 'remote') throw new AuthError(401, 'Thiết bị này đã bị đăng xuất từ một thiết bị khác.', 'SESSION_REPLACED');
    if (r) throw new AuthError(401, `Tài khoản này vừa đăng nhập trên thiết bị khác (tối đa ${maxDevices()} thiết bị cùng lúc).`, 'SESSION_REPLACED');
    throw new AuthError(401, 'Phiên đăng nhập không còn hiệu lực.', 'NO_SESSION');
  }
  if (Date.now() >= s.expiresAt) {
    db.removeSession(phone, id);
    throw new AuthError(401, `Phiên đăng nhập đã hết hạn lúc ${resetLabel}. Vui lòng đăng nhập lại.`, 'SESSION_EXPIRED');
  }
  if (db.getUser(phone)?.disabled) { logoutAll(phone, 'disabled'); throw new AuthError(401, 'Tài khoản này đã bị khóa. Vui lòng liên hệ hỗ trợ.', 'SESSION_REPLACED'); }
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

// ===== Dùng cho trang quản trị =====
// Đăng xuất mọi thiết bị của một tài khoản; reason quyết định lời báo trên thiết bị đó
function logoutAll(phone, reason = 'admin') {
  let n = 0;
  for (const s of [...db.getSessions(phone)]) {
    replaced.set(s.tokenHash, { t: Date.now(), reason });
    db.removeSession(phone, s.id);
    n++;
  }
  return n;
}
function setDisabled(phone, disabled) {
  if (!db.getUser(phone)) throw new AuthError(404, 'Không tìm thấy khách hàng.');
  db.upsertUser(phone, { disabled: !!disabled, disabledAt: disabled ? Date.now() : null });
  return disabled ? logoutAll(phone, 'disabled') : 0;
}
async function adminSetPassword(phone, password) {
  if (!db.getUser(phone)) throw new AuthError(404, 'Không tìm thấy khách hàng.');
  validatePassword(password, phone);
  clearReset(phone);
  db.upsertUser(phone, { passwordHash: await hashPassword(password), passwordChangedAt: Date.now() });
  fails.delete(phone);
  return logoutAll(phone, 'password');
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

module.exports = { get MAX_DEVICES() { return maxDevices(); }, logoutAll, setDisabled, adminSetPassword, nextReset, resetLabel, deviceType, deviceName, DEVICE_LABEL, listDevices, logoutDevice, normalizeEmail, setEmail, updateProfile,requestReset, checkResetToken, resetPassword, register, login, changePassword, hashPassword, checkPassword, MIN_PASSWORD, authenticate, logout, readToken, cookieHeader, normalizePhone, AuthError };
