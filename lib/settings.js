// Cấu hình hệ thống lưu trong DB (data/db.json), sửa qua trang quản trị /admin.
// Lần chạy đầu tiên, nếu .env có sẵn các giá trị này thì nhập vào DB một lần; sau đó chỉ đọc từ DB.
const db = require('./db');
const box = require('./secretbox'); // khóa bí mật (Shopee Secret, Resend key) được mã hoá trong DB

const DEFAULT_ENDPOINT = 'https://open-api.affiliate.shopee.vn/graphql';

// type: str | secret | url | bool | share | int
const FIELDS = {
  shopeeAppId:    { env: 'SHOPEE_APP_ID', type: 'str', max: 64, label: 'Shopee App ID' },
  shopeeSecret:   { env: 'SHOPEE_SECRET', type: 'secret', max: 200, label: 'Shopee Secret' },
  shopeeEndpoint: { env: 'SHOPEE_ENDPOINT', type: 'url', label: 'Shopee endpoint' },
  useMock:        { env: 'USE_MOCK', type: 'bool', label: 'Dùng dữ liệu giả' },
  cashbackShare:  { env: 'CASHBACK_SHARE', type: 'share', label: 'Tỉ lệ hoàn tiền' },
  resendApiKey:   { env: 'RESEND_API_KEY', type: 'secret', max: 200, label: 'Resend API key' },
  mailFrom:       { env: 'MAIL_FROM', type: 'str', max: 200, label: 'Địa chỉ gửi email' },
  appUrl:         { env: 'APP_URL', type: 'url', label: 'Địa chỉ web' },
  // Cài đặt chung
  allowRegister:  { env: 'ALLOW_REGISTER', type: 'bool', label: 'Cho phép đăng ký mới' },
  maxDevices:     { env: 'MAX_DEVICES', type: 'int', min: 1, max: 10, label: 'Số thiết bị tối đa' },
  minPayout:      { env: 'MIN_PAYOUT', type: 'int', min: 0, max: 100_000_000, label: 'Mức hoàn tối thiểu để chi trả' },
  announcement:   { env: 'ANNOUNCEMENT', type: 'str', max: 300, label: 'Thông báo cho người dùng' },
  geoLookup:      { env: 'GEO_LOOKUP', type: 'bool', label: 'Tra vị trí theo IP' },
  // Đồng bộ đơn Shopee, sao lưu, email báo khách
  syncEnabled:    { env: 'SHOPEE_SYNC', type: 'bool', label: 'Tự đồng bộ đơn Shopee' },
  syncEvery:      { env: 'SHOPEE_SYNC_MINUTES', type: 'int', min: 15, max: 1440, label: 'Chu kỳ đồng bộ (phút)' },
  backupEnabled:  { env: 'BACKUP_ENABLED', type: 'bool', label: 'Sao lưu tự động' },
  backupHour:     { env: 'BACKUP_HOUR', type: 'int', min: 0, max: 23, label: 'Giờ sao lưu' },
  backupKeep:     { env: 'BACKUP_KEEP', type: 'int', min: 1, max: 90, label: 'Số bản sao lưu giữ lại' },
  notifyPayout:   { env: 'NOTIFY_PAYOUT', type: 'bool', label: 'Email báo khách khi trả tiền' },
};
const DEFAULTS = {
  shopeeEndpoint: DEFAULT_ENDPOINT, useMock: false, cashbackShare: 0.5, allowRegister: true, geoLookup: true, maxDevices: 4, minPayout: 50000,
  syncEnabled: true, syncEvery: 60, backupEnabled: true, backupHour: 3, backupKeep: 14, notifyPayout: true,
};

const store = db.section('settings');
const listeners = [];

class SettingsError extends Error { constructor(msg) { super(msg); this.status = 400; } }

// Chuyển và kiểm tra một giá trị; trả undefined = xóa (dùng mặc định)
// Địa chỉ gửi: "email" hoặc "Tên <email>". Không nhận hộp thư miễn phí (Gmail, Yahoo…):
// Resend chỉ gửi từ tên miền bạn đã xác minh, hoặc onboarding@resend.dev để thử.
const FREE_MAIL = /^(gmail|googlemail|yahoo|ymail|outlook|hotmail|live|msn|icloud|me|mac|aol|proton|protonmail|zoho|yandex|mail|gmx)\.[a-z.]+$/i;
function checkMailFrom(s) {
  const m = s.match(/<([^<>]+)>\s*$/);
  const email = (m ? m[1] : s).trim();
  if (!/^[^\s@<>]+@[^\s@<>]+\.[a-z]{2,}$/i.test(email)) throw new SettingsError('Địa chỉ gửi không hợp lệ. Ví dụ: LinkDeal <no-reply@ten-mien-cua-ban.vn>, hoặc onboarding@resend.dev để thử.');
  const domain = email.split('@')[1].toLowerCase();
  if (FREE_MAIL.test(domain)) throw new SettingsError(`Không gửi được từ địa chỉ @${domain}: Resend chỉ gửi từ tên miền bạn sở hữu và đã xác minh. Để thử ngay, dùng onboarding@resend.dev (chỉ gửi tới email đăng ký Resend); để gửi cho khách, xác minh tên miền riêng ở resend.com/domains.`);
}
function parse(key, v) {
  const f = FIELDS[key];
  if (f.type === 'bool') return v === true || v === '1' || v === 'true';
  if (v == null || String(v).trim() === '') return undefined;
  const s = String(v).trim();
  if (f.type === 'share') {
    const n = Number(s);
    if (!Number.isFinite(n) || n < 0 || n > 1) throw new SettingsError('Tỉ lệ hoàn tiền phải từ 0 đến 100%.');
    return Math.round(n * 1000) / 1000;
  }
  if (f.type === 'int') {
    const n = Number(s.replace(/[.,\s]/g, ''));
    if (!Number.isInteger(n) || n < f.min || n > f.max) throw new SettingsError(`${f.label} phải là số nguyên từ ${f.min.toLocaleString('vi-VN')} đến ${f.max.toLocaleString('vi-VN')}.`);
    return n;
  }
  if (f.type === 'url') {
    let u;
    try { u = new URL(s); } catch { throw new SettingsError(`${f.label} không phải địa chỉ hợp lệ.`); }
    if (!/^https?:$/.test(u.protocol)) throw new SettingsError(`${f.label} phải bắt đầu bằng http:// hoặc https://.`);
    if (key === 'shopeeEndpoint' && u.protocol !== 'https:') throw new SettingsError('Shopee endpoint phải dùng https://.');
    return s.replace(/\/+$/, '');
  }
  if (s.length > f.max) throw new SettingsError(`${f.label} quá dài (tối đa ${f.max} ký tự).`);
  if (/[\s]/.test(s) && f.type !== 'str') throw new SettingsError(`${f.label} không được chứa khoảng trắng.`);
  if (key === 'shopeeAppId' && !/^[A-Za-z0-9_-]+$/.test(s)) throw new SettingsError('Shopee App ID chỉ gồm chữ và số.');
  if (key === 'mailFrom') checkMailFrom(s);
  return s;
}

function sealSecret(key, plain) { return box.seal(plain, 'setting:' + key); }

// Nhập từ .env một lần (giữ cho người đã cấu hình bằng .env trước đây)
if (!store._initAt) {
  let n = 0;
  for (const [k, f] of Object.entries(FIELDS)) {
    if (process.env[f.env] == null || process.env[f.env] === '') continue;
    try { const v = parse(k, process.env[f.env]); if (v !== undefined) { store[k] = f.type === 'secret' ? sealSecret(k, v) : v; n++; } } catch {}
  }
  store._initAt = Date.now();
  db.save();
  if (n) console.log(`Đã chuyển ${n} cấu hình từ .env vào DB. Từ giờ sửa tại trang /admin.`);
}

// Bản cũ lưu khóa bí mật dạng chữ thường: mã hoá lại
{
  for (const [k, f] of Object.entries(FIELDS)) if (f.type === 'secret' && box.isSealed(store[k])) box.open(store[k], 'setting:' + k); // khóa sai: dừng
  let n = 0;
  for (const [k, f] of Object.entries(FIELDS)) {
    if (f.type === 'secret' && typeof store[k] === 'string' && !box.isSealed(store[k])) { store[k] = sealSecret(k, store[k]); n++; }
  }
  if (n) { db.save(); console.log(`🔐 Đã mã hoá ${n} khóa bí mật trong cài đặt.`); }
}

function get(key) {
  const v = store[key];
  if (v !== undefined) return FIELDS[key]?.type === 'secret' ? box.open(v, 'setting:' + key) : v;
  return DEFAULTS[key] ?? '';
}
const hasShopeeKeys = () => !!(get('shopeeAppId') && get('shopeeSecret'));
const live = () => hasShopeeKeys() && !get('useMock');
const mailLive = () => !!(get('resendApiKey') && get('mailFrom'));

const mask = (s) => (s ? '••••' + String(s).slice(-4) : '');

// Dữ liệu gửi về trang quản trị: không bao giờ trả khóa bí mật, chỉ 4 ký tự cuối
function view() {
  const out = {};
  for (const [k, f] of Object.entries(FIELDS)) {
    out[k] = f.type === 'secret' ? { set: !!store[k], hint: mask(get(k)) } : get(k);
  }
  out.defaults = { shopeeEndpoint: DEFAULT_ENDPOINT };
  out.status = { mode: live() ? 'live' : 'mock', hasShopeeKeys: hasShopeeKeys(), mail: mailLive() ? 'resend' : 'mock', updatedAt: store._updatedAt || null };
  return out;
}

// Cập nhật một phần. Khóa bí mật: để trống = giữ nguyên; muốn xóa thì gửi tên trong `clear`.
function update(body = {}) {
  const next = {};
  for (const [k, f] of Object.entries(FIELDS)) {
    if (f.type === 'secret') {
      if (Array.isArray(body.clear) && body.clear.includes(k)) next[k] = undefined;
      else if (typeof body[k] === 'string' && body[k].trim()) next[k] = parse(k, body[k]);
    } else if (k in body) {
      next[k] = parse(k, body[k]);
    }
  }
  // Kiểm tra hết rồi mới ghi, để không lưu dở dang
  for (const [k, v] of Object.entries(next)) {
    if (v === undefined) delete store[k];
    else store[k] = FIELDS[k].type === 'secret' ? sealSecret(k, v) : v;
  }
  store._updatedAt = Date.now();
  db.save();
  for (const fn of listeners) { try { fn(); } catch (e) { console.error(e); } }
  return view();
}

const onChange = (fn) => listeners.push(fn);

module.exports = { get, live, hasShopeeKeys, mailLive, view, update, onChange, SettingsError, FIELDS };
