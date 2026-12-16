// Lịch sử truy cập của khách: mỗi khách giữ tối đa 10 lần truy cập gần nhất (thời điểm, IP, thiết bị, vị trí).
// Ghi khi: đăng ký, đăng nhập, đặt lại mật khẩu, đổi số điện thoại, và khi một phiên đang dùng đổi sang IP khác.
// Vị trí tra theo IP (ipwho.is, có thể tắt ở Cài đặt → Chung); IP mạng nội bộ ghi là "Mạng nội bộ".
const db = require('./db');
const settings = require('./settings');
const { deviceName } = require('./auth');

const MAX = 10;
const TYPES = { register: 'Đăng ký', login: 'Đăng nhập', reset: 'Đặt lại mật khẩu', phone: 'Đổi số điện thoại', payinfo: 'Đổi thông tin nhận tiền', visit: 'Đổi mạng (IP mới)' };

// IP của người truy cập. Chỉ tin X-Forwarded-For khi chạy sau proxy của mình (TRUST_PROXY=1, vd Nginx/Cloudflare).
function clientIp(req) {
  let ip = req.socket.remoteAddress || '';
  if (process.env.TRUST_PROXY === '1') {
    const fwd = String(req.headers['cf-connecting-ip'] || req.headers['x-forwarded-for'] || '').split(',')[0].trim();
    if (fwd) ip = fwd;
  }
  ip = ip.replace(/^::ffff:/, '');
  return ip === '::1' ? '127.0.0.1' : ip.slice(0, 64);
}

function isPrivate(ip) {
  return /^(10\.|127\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)/.test(ip)
    || /^(f[cd]|fe80:|::1$|::$)/i.test(ip) || ip === '';
}

/* ----- Tra vị trí theo IP (lưu đệm 1 ngày) ----- */
const cache = new Map(); // ip -> { loc, t }
async function locate(ip) {
  if (isPrivate(ip)) return 'Mạng nội bộ';
  if (!settings.get('geoLookup')) return '';
  const c = cache.get(ip);
  if (c && Date.now() - c.t < 864e5) return c.loc;
  let loc = '';
  try {
    const r = await fetch(`https://ipwho.is/${encodeURIComponent(ip)}?fields=success,city,region,country`, { signal: AbortSignal.timeout(4000) });
    const d = await r.json();
    if (d.success) loc = [...new Set([d.city, d.region, d.country].filter(Boolean))].join(', ').slice(0, 120);
  } catch { return ''; } // lỗi mạng: không lưu đệm, lần sau thử lại
  if (cache.size > 5000) cache.clear();
  cache.set(ip, { loc, t: Date.now() });
  return loc;
}

// Ghi một lần truy cập; vị trí được điền sau (không làm chậm đăng nhập)
function record(phone, { req, type, sid }) {
  const u = db.getUser(phone);
  if (!u) return;
  const ip = clientIp(req);
  const ua = String(req.headers['user-agent'] || '').slice(0, 300);
  const entry = { at: Date.now(), type, ip, device: deviceName(ua), ua, sid: sid || '', loc: isPrivate(ip) ? 'Mạng nội bộ' : '' };
  const list = [entry, ...(Array.isArray(u.access) ? u.access : [])].slice(0, MAX);
  db.upsertUser(phone, { access: list });
  if (!entry.loc) {
    locate(ip).then((loc) => {
      if (!loc) return;
      entry.loc = loc;
      const owner = db.getUser(phone)?.access?.includes(entry) ? db.getUser(phone) : findOwner(entry);
      if (owner) db.upsertUser(owner.phone, {}); // đánh dấu để ghi xuống DB
    }).catch(() => {});
  }
}
// Khách đổi số trong lúc chờ tra vị trí: tìm người đang giữ bản ghi này
function findOwner(entry) { return db.allUsers().find((u) => Array.isArray(u.access) && u.access.includes(entry)) || null; }

// Gọi ở mỗi request đã đăng nhập: phiên đang dùng mà đổi IP (vd từ Wi-Fi sang 4G) thì ghi thêm một dòng
const lastIp = new Map(); // `${phone}.${sid}` -> ip
function seen(phone, sid, req) {
  const ip = clientIp(req);
  const key = phone + '.' + sid;
  let prev = lastIp.get(key);
  if (prev === undefined) {
    // Sau khi khởi động lại server: lấy IP lần gần nhất của phiên này từ lịch sử
    const hit = (db.getUser(phone)?.access || []).find((a) => a.sid === sid);
    prev = hit ? hit.ip : ip; // phiên cũ chưa có lịch sử: coi IP hiện tại là điểm bắt đầu
  }
  lastIp.set(key, ip);
  if (prev !== ip) record(phone, { req, type: 'visit', sid });
  if (lastIp.size > 20000) lastIp.clear();
}

// Dữ liệu cho trang quản trị (bỏ mã phiên)
function list(phone) {
  return (db.getUser(phone)?.access || []).map(({ sid, ...a }) => ({ ...a, typeLabel: TYPES[a.type] || a.type }));
}

module.exports = { record, seen, list, clientIp, isPrivate, locate, MAX };
