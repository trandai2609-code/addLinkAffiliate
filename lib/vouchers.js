// Mã khuyến mãi Shopee do quản trị chọn lọc, hiện cho khách ở trang mua sắm.
// Mã hết hạn: không bao giờ trả ra API (lọc ngay khi đọc) và bị XÓA HẲN khỏi DB (quét khi khởi động, sau đó mỗi 30 giây).
const crypto = require('crypto');
const db = require('./db');

const store = db.section('vouchers'); // id -> mã
const TYPES = { amount: 'Giảm tiền', percent: 'Giảm %', freeship: 'Miễn phí vận chuyển', coin: 'Hoàn xu' };
const SOON = 24 * 3600 * 1000;
const MAX = 1000;
const MAX_MONEY = 1_000_000_000;

const bad = (msg, status = 400) => Object.assign(new Error(msg), { status });

// Xóa mã đã hết hạn khỏi bộ nhớ, db.save() ghi việc xóa xuống PostgreSQL
function purge(now = Date.now()) {
  const gone = Object.values(store).filter((v) => v.expiresAt <= now);
  if (!gone.length) return 0;
  for (const v of gone) delete store[v.id];
  db.save();
  console.log(`[Mã khuyến mãi] Đã xóa ${gone.length} mã hết hạn: ${gone.map((v) => v.code).join(', ')}`);
  return gone.length;
}
function start() {
  purge();
  setInterval(purge, 30_000).unref();
}

function money(v, label) {
  if (v == null || String(v).trim() === '') return 0;
  const n = Number(String(v).replace(/[.,\s₫đ]/g, ''));
  if (!Number.isSafeInteger(n) || n < 0 || n > MAX_MONEY) throw bad(`${label} không hợp lệ.`);
  return n;
}
function time(v, label) {
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0 || n > 4102444800000) throw bad(`${label} không hợp lệ.`);
  return Math.round(n);
}
// Chỉ nhận link của Shopee: khách bấm từ trang mình, không được dẫn sang trang lạ
function shopeeLink(v) {
  const s = String(v || '').trim();
  if (!s) return '';
  let u;
  try { u = new URL(s); } catch { throw bad('Link không hợp lệ. Dán đầy đủ, bắt đầu bằng https://'); }
  const h = u.hostname.toLowerCase();
  const ok = ['shopee.vn', 'shope.ee', 'shp.ee'].some((d) => h === d || h.endsWith('.' + d));
  if (u.protocol !== 'https:' || !ok || u.username || u.password || s.length > 1000) throw bad('Link phải là link Shopee (https://shopee.vn/…, https://s.shopee.vn/…, https://shope.ee/…).');
  return u.toString();
}

function parse(b) {
  const code = String(b.code || '').trim().toUpperCase();
  if (!/^[A-Z0-9_-]{2,40}$/.test(code)) throw bad('Mã chỉ gồm chữ không dấu và số, từ 2 đến 40 ký tự.');
  const type = String(b.type || '');
  if (!Object.hasOwn(TYPES, type)) throw bad('Chọn loại ưu đãi.');
  const value = money(b.value, 'Mức giảm');
  if ((type === 'percent' || type === 'coin') && (value < 1 || value > 100)) throw bad('Phần trăm phải từ 1 đến 100.');
  if (type === 'amount' && value < 1) throw bad('Nhập số tiền được giảm.');
  const startAt = b.startAt ? time(b.startAt, 'Thời gian bắt đầu') : null;
  if (!b.expiresAt) throw bad('Nhập thời gian hết hạn.');
  const expiresAt = time(b.expiresAt, 'Thời gian hết hạn');
  if (expiresAt <= Date.now()) throw bad('Thời gian hết hạn phải ở tương lai (mã hết hạn bị xóa tự động).');
  if (startAt && startAt >= expiresAt) throw bad('Thời gian bắt đầu phải trước thời gian hết hạn.');
  const text = (v, max) => String(v || '').replace(/\s+/g, ' ').trim().slice(0, max);
  return {
    code, type, value,
    maxDiscount: type === 'amount' ? 0 : money(b.maxDiscount, 'Mức giảm tối đa'),
    minSpend: money(b.minSpend, 'Đơn tối thiểu'),
    scope: text(b.scope, 100), note: text(b.note, 300), link: shopeeLink(b.link),
    startAt, expiresAt, hot: b.hot === true, hidden: b.hidden === true,
  };
}

// Thêm (không có id) hoặc sửa (có id)
function save(body = {}) {
  purge();
  const id = body.id ? String(body.id) : '';
  if (id && !Object.hasOwn(store, id)) throw bad('Mã này không còn (đã xóa hoặc vừa hết hạn).', 404);
  const v = parse(body);
  if (Object.values(store).some((x) => x.code === v.code && x.id !== id)) throw bad(`Mã ${v.code} đã có trong danh sách.`, 409);
  if (!id && Object.keys(store).length >= MAX) throw bad(`Tối đa ${MAX} mã.`);
  const now = Date.now();
  const row = { id: id || crypto.randomUUID(), createdAt: id ? store[id].createdAt : now, updatedAt: now, ...v };
  store[row.id] = row;
  db.save();
  return row;
}
function setHidden(id, hidden) {
  purge();
  if (!Object.hasOwn(store, String(id))) throw bad('Mã này không còn (đã xóa hoặc vừa hết hạn).', 404);
  Object.assign(store[id], { hidden: !!hidden, updatedAt: Date.now() });
  db.save();
  return store[id];
}
function remove(id) {
  if (!Object.hasOwn(store, String(id))) throw bad('Mã này không còn (đã xóa hoặc vừa hết hạn).', 404);
  const { code } = store[id];
  delete store[id];
  db.save();
  return { deleted: true, code };
}

const stateOf = (v, now) => (v.hidden ? 'hidden' : v.startAt && v.startAt > now ? 'upcoming' : v.expiresAt - now <= SOON ? 'soon' : 'active');
// Nổi bật trước, rồi mã sắp hết hạn trước
const byBest = (a, b) => Number(b.hot) - Number(a.hot) || a.expiresAt - b.expiresAt;

function adminList({ q = '', filter = '' } = {}) {
  purge();
  const now = Date.now();
  const all = Object.values(store).map((v) => ({ ...v, typeLabel: TYPES[v.type], state: stateOf(v, now) }));
  const count = (...s) => all.filter((v) => s.includes(v.state)).length;
  const stats = { all: all.length, active: count('active', 'soon'), soon: count('soon'), upcoming: count('upcoming'), hidden: count('hidden') };
  const s = String(q).trim().toLowerCase();
  let items = all;
  if (filter === 'active') items = items.filter((v) => v.state === 'active' || v.state === 'soon');
  else if (filter) items = items.filter((v) => v.state === filter);
  if (s) items = items.filter((v) => [v.code, v.scope, v.note, v.typeLabel].some((x) => String(x || '').toLowerCase().includes(s)));
  return { stats, types: TYPES, items: items.sort(byBest) };
}
// Cho khách: bỏ mã đang ẩn; mã chưa tới giờ vẫn hiện kèm giờ bắt đầu, xếp sau
function publicList() {
  const now = Date.now();
  const up = (v) => (v.startAt && v.startAt > now ? 1 : 0);
  return {
    now,
    items: Object.values(store).filter((v) => !v.hidden && v.expiresAt > now)
      .sort((a, b) => up(a) - up(b) || byBest(a, b))
      .map(({ id, code, type, value, maxDiscount, minSpend, scope, note, link, startAt, expiresAt, hot }) => ({ id, code, type, value, maxDiscount, minSpend, scope, note, link, startAt, expiresAt, hot })),
  };
}

module.exports = { start, purge, save, setHidden, remove, adminList, publicList, TYPES };
