// Mã khuyến mãi Shopee do quản trị chọn lọc, hiện cho khách ở trang mua sắm.
// Mã hết hạn: không bao giờ trả ra API (lọc ngay khi đọc) và bị XÓA HẲN khỏi DB (quét khi khởi động, sau đó mỗi 30 giây).
const crypto = require('crypto');
const db = require('./db');

const store = db.section('vouchers'); // id -> mã
const TYPES = { amount: 'Giảm tiền', percent: 'Giảm %', freeship: 'Miễn phí vận chuyển', coin: 'Hoàn xu' };
const SOON = 24 * 3600 * 1000;
const MAX = 1000;
const MAX_USES = 1_000_000;
const MAX_MONEY = 1_000_000_000;

// Lượt dùng = số khách đã lấy mã (mỗi khách 1 lượt). Shopee không cho biết mã được dùng thật bao nhiêu lần.
const claims = db.section('voucherClaims');
const taken = new Map(); // id mã -> Map(mã khách -> khóa trong claims)
for (const [key, c] of Object.entries(claims)) {
  if (!store[c.voucherId]) { delete claims[key]; continue; } // sót lại từ mã đã xóa
  if (!taken.has(c.voucherId)) taken.set(c.voucherId, new Map());
  taken.get(c.voucherId).set(c.userCode, key);
}
const used = (id) => taken.get(id)?.size || 0;
const hasTaken = (id, user) => !!user && !!taken.get(id)?.has(user);
const isFull = (v) => !!v.maxUses && used(v.id) >= v.maxUses;
function drop(id) {
  for (const key of taken.get(id)?.values() || []) delete claims[key];
  taken.delete(id);
  delete store[id];
}

const bad = (msg, status = 400) => Object.assign(new Error(msg), { status });

// Xóa mã đã hết hạn khỏi bộ nhớ, db.save() ghi việc xóa xuống PostgreSQL
function purge(now = Date.now()) {
  const gone = Object.values(store).filter((v) => v.expiresAt <= now);
  if (!gone.length) return 0;
  for (const v of gone) drop(v.id);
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
  const maxUses = b.maxUses == null || String(b.maxUses).trim() === '' ? 0 : Number(String(b.maxUses).replace(/[.,\s]/g, ''));
  if (!Number.isInteger(maxUses) || maxUses < 0 || maxUses > MAX_USES) throw bad(`Số lượt dùng phải là số nguyên đến ${MAX_USES.toLocaleString('vi-VN')} (để trống = không giới hạn).`);
  const text = (v, max) => String(v || '').replace(/\s+/g, ' ').trim().slice(0, max);
  return {
    code, type, value,
    maxDiscount: type === 'amount' ? 0 : money(b.maxDiscount, 'Mức giảm tối đa'),
    minSpend: money(b.minSpend, 'Đơn tối thiểu'),
    scope: text(b.scope, 100), note: text(b.note, 300), link: shopeeLink(b.link),
    startAt, expiresAt, maxUses, hot: b.hot === true, hidden: b.hidden === true,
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
  drop(id);
  db.save();
  return { deleted: true, code };
}

const stateOf = (v, now) => (v.hidden ? 'hidden' : isFull(v) ? 'full' : v.startAt && v.startAt > now ? 'upcoming' : v.expiresAt - now <= SOON ? 'soon' : 'active');
// Nổi bật trước, rồi mã sắp hết hạn trước
const byBest = (a, b) => Number(b.hot) - Number(a.hot) || a.expiresAt - b.expiresAt;

function adminList({ q = '', filter = '' } = {}) {
  purge();
  const now = Date.now();
  const all = Object.values(store).map((v) => ({ ...v, maxUses: v.maxUses || 0, used: used(v.id), typeLabel: TYPES[v.type], state: stateOf(v, now) }));
  const count = (...s) => all.filter((v) => s.includes(v.state)).length;
  const stats = { all: all.length, active: count('active', 'soon'), soon: count('soon'), upcoming: count('upcoming'), full: count('full'), hidden: count('hidden') };
  const s = String(q).trim().toLowerCase();
  let items = all;
  if (filter === 'active') items = items.filter((v) => v.state === 'active' || v.state === 'soon');
  else if (filter) items = items.filter((v) => v.state === filter);
  if (s) items = items.filter((v) => [v.code, v.scope, v.note, v.typeLabel].some((x) => String(x || '').toLowerCase().includes(s)));
  return { stats, types: TYPES, items: items.sort(byBest) };
}
// Một mã nhìn từ phía khách. Mã có giới hạn lượt mà khách chưa lấy: giấu code và link, chỉ trả sau khi lấy mã
function publicView(v, user, now) {
  const mine = hasTaken(v.id, user);
  const locked = !!v.maxUses && !mine;
  const { id, type, value, maxDiscount, minSpend, scope, note, startAt, expiresAt, hot } = v;
  return {
    id, code: locked ? '' : v.code, link: locked ? '' : v.link, type, value, maxDiscount, minSpend, scope, note, startAt, expiresAt, hot,
    maxUses: v.maxUses || 0, left: v.maxUses ? Math.max(0, v.maxUses - used(v.id)) : null, mine, upcoming: !!(v.startAt && v.startAt > now),
  };
}
// Cho khách: bỏ mã đang ẩn. Xếp: dùng được, chưa tới giờ, đã hết lượt
function publicList(user) {
  const now = Date.now();
  const rank = (v) => (isFull(v) && !hasTaken(v.id, user) ? 2 : v.startAt && v.startAt > now ? 1 : 0);
  return {
    now,
    items: Object.values(store).filter((v) => !v.hidden && v.expiresAt > now)
      .sort((a, b) => rank(a) - rank(b) || byBest(a, b))
      .map((v) => publicView(v, user, now)),
  };
}
// Khách lấy mã (hoặc copy / Dùng ngay): tính 1 lượt, lấy lại lần nữa không tính thêm
function claim(id, user) {
  const now = Date.now();
  const v = Object.hasOwn(store, String(id)) ? store[id] : null;
  if (!v || v.hidden || v.expiresAt <= now) throw bad('Mã này không còn hoặc đã hết hạn.', 404);
  if (!hasTaken(v.id, user)) {
    if (v.maxUses && v.startAt && v.startAt > now) throw bad('Mã này chưa đến giờ sử dụng.');
    if (isFull(v)) throw bad('Mã này đã hết lượt.', 409);
    const key = v.id + '\u0001' + user;
    claims[key] = { voucherId: v.id, userCode: user, at: now };
    if (!taken.has(v.id)) taken.set(v.id, new Map());
    taken.get(v.id).set(user, key);
    db.save();
  }
  return { item: publicView(v, user, now) };
}

module.exports = { start, purge, save, setHidden, remove, adminList, publicList, claim, TYPES };
