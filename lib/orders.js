// Đơn hàng affiliate và doanh thu (trang quản trị).
// Nguồn dữ liệu: file báo cáo đơn hàng (CSV) tải từ trang Shopee Affiliate, hoặc dữ liệu mẫu để thử.
// Mỗi dòng = 1 sản phẩm trong 1 đơn. Sub ID (mã u...) cho biết đơn thuộc khách hàng nào.
//
// Doanh thu của bạn = hoa hồng Shopee trả. Trong đó:
//   tiền hoàn cho khách = hoa hồng × tỉ lệ hoàn (chốt lúc nhập đơn), lợi nhuận = hoa hồng − tiền hoàn.
const crypto = require('crypto');
const db = require('./db');
const settings = require('./settings');
const payinfo = require('./payinfo');

const orders = db.section('orders'); // id -> đơn
const STATUS = ['pending', 'completed', 'cancelled'];
const DAY = 24 * 3600 * 1000;
const VN = 7 * 3600 * 1000;
const vnDate = (t) => new Date(t + VN).toISOString().slice(0, 10); // YYYY-MM-DD theo giờ VN

const cashbackOf = (commission) => Math.floor((commission * settings.get('cashbackShare')) / 100) * 100;

// Mã khách (Sub ID) -> số điện thoại
function codeMap() {
  const m = new Map();
  for (const u of db.allUsers()) if (u.code) m.set(u.code, u.phone);
  return m;
}

/* ===================== Đọc file CSV ===================== */
function parseCsv(text) {
  text = String(text).replace(/^﻿/, '');
  const first = text.slice(0, text.indexOf('\n') >>> 0);
  const delim = [',', ';', '\t'].sort((a, b) => first.split(b).length - first.split(a).length)[0];
  const rows = [];
  let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === delim) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); cell = '';
      if (row.some((x) => x.trim() !== '')) rows.push(row);
      row = [];
    } else cell += c;
  }
  row.push(cell);
  if (row.some((x) => x.trim() !== '')) rows.push(row);
  return rows;
}

// Bỏ dấu, chữ thường, chỉ giữ chữ số: "Hoa hồng ròng (₫)" -> "hoahongrong"
const norm = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9]/g, '');

// Tên cột trong báo cáo Shopee (tiếng Việt hoặc tiếng Anh), ưu tiên từ trên xuống
const COLUMNS = {
  orderId: ['idDonHang', 'maDonHang', 'orderId', 'orderSn'],
  itemId: ['itemId', 'idItem', 'idSanPham', 'productId'],
  name: ['tenItem', 'tenSanPham', 'itemName', 'productName'],
  status: ['trangThaiDatHang', 'trangThaiDonHang', 'orderStatus', 'trangThai', 'status'],
  time: ['thoiGianDatHang', 'ngayDatHang', 'purchaseTime', 'orderTime', 'orderedTime', 'thoiGianMua'],
  value: ['giaTriDonHang', 'giaTriMuaHang', 'purchaseValue', 'orderValue', 'actualAmount'],
  commission: ['hoaHongRongTiepThiLienKet', 'hoaHongRong', 'netCommission', 'tongHoaHongSanPham', 'tongHoaHongDonHang', 'itemTotalCommission', 'totalCommission', 'tongHoaHong', 'hoaHong', 'commission'],
  subId: ['subId1', 'subId', 'sub_id1'],
};
function mapHeader(header) {
  const h = header.map(norm);
  const map = {};
  for (const [field, names] of Object.entries(COLUMNS)) {
    for (const n of names.map(norm)) {
      const i = h.findIndex((x, j) => x.startsWith(n) && !Object.values(map).includes(j));
      if (i >= 0) { map[field] = i; break; }
    }
  }
  return map;
}

// "1.234.567" / "1,234,567" / "12345.5" / "12.345,5 ₫" -> số
function num(s) {
  s = String(s ?? '').replace(/[^\d.,-]/g, '');
  if (!s) return 0;
  if (/^-?\d{1,3}([.,]\d{3})+$/.test(s)) return Number(s.replace(/[.,]/g, ''));
  const lastDot = s.lastIndexOf('.'), lastComma = s.lastIndexOf(',');
  if (lastDot >= 0 && lastComma >= 0) {
    s = lastComma > lastDot ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  } else s = s.replace(',', '.');
  return Number(s) || 0;
}
// "2026-12-01 14:03:22" hoặc "01/12/2026 14:03" (giờ VN) -> ms
function time(s) {
  s = String(s || '').trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (m) return Date.UTC(m[1], m[2] - 1, m[3], m[4] || 0, m[5] || 0, m[6] || 0) - VN;
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (m) return Date.UTC(m[3], m[2] - 1, m[1], m[4] || 0, m[5] || 0, m[6] || 0) - VN;
  const t = Date.parse(s);
  return Number.isFinite(t) ? t : 0;
}
// Trạng thái đơn: "Hoàn thành"/"Completed" -> completed; "Đã hủy"/"Cancelled" -> cancelled;
// còn lại (Đang chờ, Chưa thanh toán/Unpaid...) -> chờ duyệt
function status(s) {
  const n = ' ' + String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9]+/g, ' ') + ' ';
  if (/ chua thanh toan | unpaid /.test(n)) return 'pending';
  if (/ huy | cancel| invalid | khong hop le | tu choi | reject| fail/.test(n)) return 'cancelled';
  if (/ hoan thanh | complete| da thanh toan | paid | approved | da duyet | duoc duyet /.test(n)) return 'completed';
  return 'pending';
}

// Ghi/cập nhật một đơn. Đơn đã chi trả hoàn tiền thì giữ nguyên số tiền hoàn đã trả.
function upsert(o, codes) {
  const old = orders[o.id];
  const phone = codes.get(o.subId) || null;
  const next = {
    ...(old || {}),
    ...o,
    phone,
    importedAt: Date.now(),
    payout: old?.payout || 'unpaid',
  };
  // Đơn đã được trả (đủ hoặc một phần) giữ nguyên số tiền hoàn đã chốt
  if (next.payout !== 'paid' && next.payout !== 'partial') next.cashback = o.status === 'cancelled' ? 0 : cashbackOf(o.commission);
  orders[o.id] = next;
  return old ? 'updated' : 'added';
}

function importCsv(text) {
  const rows = parseCsv(text);
  if (rows.length < 2) throw Object.assign(new Error('File trống hoặc không phải CSV.'), { status: 400 });
  const map = mapHeader(rows[0]);
  const missing = ['orderId', 'commission'].filter((k) => map[k] == null);
  if (missing.length) {
    throw Object.assign(new Error(`Không tìm thấy cột ${missing.map((k) => (k === 'orderId' ? '"ID đơn hàng"' : '"Hoa hồng"')).join(', ')} trong file. Hãy dùng file báo cáo đơn hàng (Conversion report) tải từ Shopee Affiliate.`), { status: 400 });
  }
  const codes = codeMap();
  const merged = new Map();
  let skipped = 0;
  for (const r of rows.slice(1)) {
    const get = (k) => (map[k] == null ? '' : String(r[map[k]] ?? '').trim());
    const orderId = get('orderId');
    if (!orderId) { skipped++; continue; }
    const itemId = get('itemId');
    const name = get('name').slice(0, 200);
    const id = 'o_' + crypto.createHash('sha1').update(`${orderId}|${itemId}|${itemId ? '' : name}`).digest('hex').slice(0, 16);
    const prev = merged.get(id);
    const o = {
      id, orderId: orderId.slice(0, 40), itemId: itemId.slice(0, 40), name,
      subId: get('subId').slice(0, 40), status: status(get('status')),
      purchaseTime: time(get('time')) || prev?.purchaseTime || Date.now(),
      orderValue: Math.round(num(get('value'))) + (prev?.orderValue || 0),
      commission: Math.round(num(get('commission'))) + (prev?.commission || 0),
      source: 'csv',
    };
    merged.set(id, o);
  }
  const r = saveOrders([...merged.values()], codes);
  return { rows: rows.length - 1, ...r, skipped, columns: Object.keys(map) };
}

// Ghi nhiều dòng đơn (từ file CSV hoặc đồng bộ Shopee API) rồi phân bổ lại tiền đã trả
function saveOrders(list, codes = codeMap()) {
  let added = 0, updated = 0, matched = 0;
  for (const o of list) {
    if (upsert(o, codes) === 'added') added++; else updated++;
    if (orders[o.id].phone) matched++;
  }
  allocateAll(); // đơn mới hoàn thành có thể nhận phần đã trả trước
  db.save();
  return { orders: list.length, added, updated, matched, unmatched: list.length - matched };
}

/* ===================== Dữ liệu mẫu ===================== */
// Tạo đơn giả từ các link khách đã tạo (để xem thử trang doanh thu khi chưa có báo cáo thật)
function generateDemo() {
  const codes = codeMap();
  const users = db.allUsers().filter((u) => u.code);
  const pool = [];
  for (const u of users) for (const l of db.allLinks(u.phone)) pool.push({ code: u.code, l });
  if (!pool.length) {
    const names = ['Tai nghe Bluetooth', 'Áo thun cotton', 'Kem chống nắng', 'Bình giữ nhiệt', 'Chuột không dây', 'Nồi chiên không dầu'];
    for (const u of users.length ? users : [{ code: 'u_demo' }]) for (const n of names) pool.push({ code: u.code, l: { name: n, productId: String(Math.floor(Math.random() * 1e9)), price: 99000 + Math.floor(Math.random() * 20) * 25000 } });
  }
  let n = 0;
  for (let i = 0; i < 60; i++) {
    const { code, l } = pool[Math.floor(Math.random() * pool.length)];
    const age = Math.floor(Math.random() * 45) * DAY + Math.floor(Math.random() * DAY);
    const value = Math.max(20000, Number(l.price) || 150000) * (1 + Math.floor(Math.random() * 2));
    const rate = 0.02 + Math.random() * 0.1;
    const r = Math.random();
    const st = age > 20 * DAY ? (r < 0.8 ? 'completed' : 'cancelled') : r < 0.75 ? 'pending' : r < 0.92 ? 'completed' : 'cancelled';
    const orderId = 'DEMO' + crypto.randomBytes(5).toString('hex').toUpperCase();
    upsert({
      id: 'o_demo_' + orderId, orderId, itemId: String(l.productId || ''), name: String(l.name || 'Sản phẩm mẫu').slice(0, 200),
      subId: code, status: st, purchaseTime: Date.now() - age, orderValue: Math.round(value),
      commission: Math.round(value * rate), source: 'demo',
    }, codes);
    n++;
  }
  allocateAll();
  db.save();
  return { added: n };
}
function clearDemo() {
  let n = 0;
  for (const [id, o] of Object.entries(orders)) if (o.source === 'demo') { delete orders[id]; n++; }
  for (const [id, x] of Object.entries(payments)) if (x.source === 'demo') delete payments[id];
  allocateAll();
  db.save();
  return { removed: n };
}

/* ===================== Báo cáo ===================== */
// Gắn đơn chưa rõ khách khi Sub ID đã có tài khoản (vd khách đăng ký sau khi nhập báo cáo)
function relink() {
  let codes = null, n = 0;
  for (const o of Object.values(orders)) {
    if (o.phone && db.getUser(o.phone)) continue;
    codes ||= codeMap();
    const p = codes.get(o.subId) || null;
    if (p !== o.phone) { o.phone = p; n++; }
  }
  if (n) { allocateAll(); db.save(); }
}

function inRange(o, from, to) { return (!from || o.purchaseTime >= from) && (!to || o.purchaseTime < to); }

function summary({ from, to } = {}) {
  relink();
  const list = Object.values(orders).filter((o) => inRange(o, from, to));
  const t = {
    orders: 0, gmv: 0, commission: 0, cashback: 0, profit: 0,
    byStatus: Object.fromEntries(STATUS.map((s) => [s, { orders: 0, commission: 0, cashback: 0 }])),
  };
  const days = new Map();
  const perCustomer = new Map();
  for (const o of list) {
    const b = t.byStatus[o.status] || t.byStatus.pending;
    b.orders++; b.commission += o.commission; b.cashback += o.cashback;
    if (o.status === 'cancelled') continue;
    t.orders++; t.gmv += o.orderValue; t.commission += o.commission; t.cashback += o.cashback;
    const d = vnDate(o.purchaseTime);
    const day = days.get(d) || { date: d, orders: 0, commission: 0, cashback: 0 };
    day.orders++; day.commission += o.commission; day.cashback += o.cashback;
    days.set(d, day);
    if (o.phone) {
      const c = perCustomer.get(o.phone) || { phone: o.phone, orders: 0, gmv: 0, commission: 0 };
      c.orders++; c.gmv += o.orderValue; c.commission += o.commission;
      perCustomer.set(o.phone, c);
    }
  }
  t.profit = t.commission - t.cashback;
  // Chuỗi ngày liên tục (kể cả ngày không có đơn) để vẽ biểu đồ
  const series = [];
  if (list.length) {
    const start = from || Math.min(...list.map((o) => o.purchaseTime));
    const end = Math.min(to || Date.now(), Date.now());
    for (let d = vnDate(start); d <= vnDate(end); d = vnDate(Date.parse(d) + DAY)) {
      series.push(days.get(d) || { date: d, orders: 0, commission: 0, cashback: 0 });
      if (series.length > 400) break;
    }
  }
  const top = [...perCustomer.values()].sort((a, b) => b.commission - a.commission).slice(0, 5);
  return { totals: t, series, top, unmatched: list.filter((o) => !o.phone && o.status !== 'cancelled').length };
}

function listOrders({ from, to, status: st, q, limit = 200 } = {}) {
  relink();
  q = String(q || '').trim().toLowerCase();
  const all = Object.values(orders)
    .filter((o) => inRange(o, from, to) && (!st || o.status === st || (st === 'unpaid' && o.status === 'completed' && o.payout !== 'paid')))
    .filter((o) => !q || [o.orderId, o.name, o.subId, o.phone].some((x) => String(x || '').toLowerCase().includes(q)))
    .sort((a, b) => b.purchaseTime - a.purchaseTime);
  return { total: all.length, items: all.slice(0, limit) };
}

/* ===================== Chi trả hoàn tiền (sổ chi trả) ===================== */
// Mỗi lần chuyển tiền cho khách là một dòng trong sổ (payments): trả đủ hoặc một phần, có ngày chuyển thực tế.
// Số đã trả được phân bổ vào các đơn hoàn thành cũ nhất trước -> trạng thái từng đơn: paid / partial / unpaid.
// Ghi nhầm thì "hủy" dòng đó (giữ lại để đối soát), không xóa.
const payments = db.section('payments');
// Hình thức chuyển tiền: lấy từ danh mục chung ở payinfo.js (đồng bộ với Thông tin thanh toán của khách)
const METHODS = payinfo.LABELS;
const bad = (msg) => Object.assign(new Error(msg), { status: 400 });

const activePayments = (phone) => Object.values(payments).filter((x) => x.phone === phone && !x.voidedAt);

function allocate(phone) {
  let left = activePayments(phone).reduce((s, x) => s + x.amount, 0);
  let changed = false;
  const list = Object.values(orders).filter((o) => o.phone === phone)
    .sort((a, b) => a.purchaseTime - b.purchaseTime || (a.id < b.id ? -1 : 1));
  for (const o of list) {
    let paid = 0;
    if (o.status === 'completed' && o.cashback > 0) { paid = Math.min(left, o.cashback); left -= paid; }
    const next = paid > 0 && paid >= o.cashback ? 'paid' : paid > 0 ? 'partial' : 'unpaid';
    if (o.payout !== next) { o.payout = next; o.paidAt = next === 'paid' ? Date.now() : null; changed = true; }
    o.paidAmount = paid; // tính lại mỗi lần, không lưu xuống DB
  }
  return changed;
}
function allocateAll() {
  const phones = new Set([...Object.values(orders).map((o) => o.phone), ...Object.values(payments).map((x) => x.phone)]);
  let changed = false;
  for (const p of phones) if (p && allocate(p)) changed = true;
  if (changed) db.save();
}

// Dữ liệu cũ (trước khi có sổ chi trả): đơn đã đánh dấu "đã trả" -> tạo dòng chi trả tương ứng
(function migrateOldPayouts() {
  const has = new Set(Object.values(payments).map((x) => x.phone));
  const groups = new Map();
  for (const o of Object.values(orders)) {
    if (!o.phone || o.payout !== 'paid' || has.has(o.phone) || !o.cashback) continue;
    const k = o.phone + '|' + (o.paidAt || 0);
    const g = groups.get(k) || { phone: o.phone, amount: 0, paidAt: o.paidAt || o.purchaseTime };
    g.amount += o.cashback;
    groups.set(k, g);
  }
  for (const g of groups.values()) {
    const id = 'pay_' + crypto.randomBytes(8).toString('hex');
    payments[id] = { id, phone: g.phone, amount: g.amount, paidAt: g.paidAt, method: 'other', ref: '', note: 'Ghi nhận trước khi có sổ chi trả', createdAt: Date.now() };
  }
  if (groups.size) db.save();
})();
allocateAll();

// Số dư hoàn tiền của từng khách
function balances() {
  relink();
  const m = new Map();
  const get = (phone) => {
    let b = m.get(phone);
    if (!b) m.set(phone, (b = { phone, orders: 0, commission: 0, cashback: 0, earned: 0, pending: 0, paid: 0, owed: 0, credit: 0, unpaidOrders: 0, since: 0, lastPaidAt: 0, payments: 0 }));
    return b;
  };
  for (const o of Object.values(orders)) {
    if (!o.phone || o.status === 'cancelled') continue;
    const b = get(o.phone);
    b.orders++; b.commission += o.commission; b.cashback += o.cashback;
    if (o.status === 'pending') b.pending += o.cashback;
    if (o.status === 'completed') {
      b.earned += o.cashback;
      if (o.payout !== 'paid' && o.cashback > 0) { b.unpaidOrders++; b.since = b.since ? Math.min(b.since, o.purchaseTime) : o.purchaseTime; }
    }
  }
  for (const x of Object.values(payments)) {
    if (x.voidedAt) continue;
    const b = get(x.phone);
    b.paid += x.amount; b.payments++; b.lastPaidAt = Math.max(b.lastPaidAt, x.paidAt);
  }
  for (const b of m.values()) {
    b.owed = Math.max(0, b.earned - b.paid);
    b.credit = Math.max(0, b.paid - b.earned);
    b.state = b.credit ? 'over' : !b.owed ? (b.paid ? 'paid' : 'none') : b.paid ? 'partial' : 'unpaid';
  }
  return m;
}

// Khoản cần chi trả (khung ở trang Doanh thu)
function payouts() {
  const min = settings.get('minPayout');
  const items = [...balances().values()].filter((b) => b.owed > 0)
    .map((b) => ({ phone: b.phone, orders: b.unpaidOrders, amount: b.owed, paid: b.paid, partial: b.state === 'partial', since: b.since, email: db.getUser(b.phone)?.email || '', ready: b.owed >= min, bankInfo: payinfo.view(db.getUser(b.phone)?.bankInfo) }))
    .sort((a, b) => b.amount - a.amount);
  return { min, items, total: items.reduce((s, p) => s + p.amount, 0) };
}

// Màn "Quản lý hoàn trả": danh sách khách theo trạng thái hoàn trả + thống kê
function refunds({ q = '', filter = 'owed' } = {}) {
  const min = settings.get('minPayout');
  const all = [...balances().values()].filter((b) => b.earned || b.paid || b.pending);
  const monthStart = Date.parse(vnDate(Date.now()).slice(0, 8) + '01') - VN;
  const live = Object.values(payments).filter((x) => !x.voidedAt);
  const stats = {
    owed: all.reduce((s, b) => s + b.owed, 0),
    owedCustomers: all.filter((b) => b.owed > 0).length,
    ready: all.filter((b) => b.owed >= min && b.owed > 0).reduce((s, b) => s + b.owed, 0),
    readyCustomers: all.filter((b) => b.owed >= min && b.owed > 0).length,
    below: all.filter((b) => b.owed > 0 && b.owed < min).reduce((s, b) => s + b.owed, 0), // chưa đủ mức, cộng dồn chờ trả sau
    belowCustomers: all.filter((b) => b.owed > 0 && b.owed < min).length,
    paidCustomers: all.filter((b) => b.state === 'paid' || b.state === 'over').length,
    partial: all.filter((b) => b.state === 'partial').length,
    paidMonth: live.filter((x) => x.paidAt >= monthStart).reduce((s, x) => s + x.amount, 0),
    paidTotal: live.reduce((s, x) => s + x.amount, 0),
    pending: all.reduce((s, b) => s + b.pending, 0),
    min,
  };
  q = String(q).trim().toLowerCase().replace(/^0/, '');
  const F = {
    owed: (b) => b.owed > 0, ready: (b) => b.owed > 0 && b.owed >= min, below: (b) => b.owed > 0 && b.owed < min, partial: (b) => b.state === 'partial',
    unpaid: (b) => b.state === 'unpaid', paid: (b) => b.state === 'paid' || b.state === 'over', all: () => true,
  };
  const rows = all.filter(F[filter] || F.owed).map((b) => {
    const u = db.getUser(b.phone);
    return { ...b, email: u?.email || '', note: u?.note || '', exists: !!u, ready: b.owed >= min,
      bankInfo: payinfo.view(u?.bankInfo), payText: payinfo.summary(u?.bankInfo) };
  }).filter((r) => !q || [r.phone, r.email, r.note, r.payText].some((x) => String(x).toLowerCase().includes(q)))
    .sort((a, b) => b.owed - a.owed || (a.since || Infinity) - (b.since || Infinity) || b.lastPaidAt - a.lastPaidAt);
  return { stats, total: rows.length, items: rows.slice(0, 500), methods: payinfo.CATALOG };
}

// Ghi nhận một lần chuyển tiền (trả đủ, trả một phần, hoặc ghi bù lần đã chuyển trước đây)
// demo = true: lần chi trả mẫu, bị xóa cùng đơn mẫu (không nhận từ API)
// Mã lệnh chi trả: 15 số = yyMMdd (ngày cấp, giờ VN) + 9 số ngẫu nhiên, không trùng trong ngày.
// Các mã đã cấp trong ngày lưu ở settings._payIds (kể cả mã đã hiện trên QR mà chưa ghi nhận).
const ORDER_ID = /^\d{15}$/;
const vnDay = (t = Date.now()) => new Date(t + 7 * 3600e3).toISOString().slice(2, 10).replace(/-/g, ''); // yyMMdd
function newOrderId() {
  const st = db.section('settings');
  const day = vnDay();
  const ids = st._payIds?.day === day ? st._payIds.ids : [];
  const used = new Set(ids);
  for (const x of Object.values(payments)) if (x.orderId && x.orderId.startsWith(day)) used.add(x.orderId);
  let id;
  do id = day + String(crypto.randomInt(0, 1e9)).padStart(9, '0'); while (used.has(id));
  st._payIds = { day, ids: [...ids, id] };
  db.save();
  return id;
}
// Nội dung chuyển khoản: "LinkDeal hoan tien" + 5 số cuối của mã lệnh
const transferInfo = (orderId) => 'LinkDeal hoan tien' + (ORDER_ID.test(String(orderId || '')) ? ' ' + String(orderId).slice(-5) : '');

function recordPayment({ phone, amount, paidAt, method = 'bank', ref = '', note = '', orderId = '' } = {}, { demo = false } = {}) {
  const b = balances().get(phone);
  if (!b || (!b.earned && !b.paid)) throw bad('Khách này chưa có tiền hoàn nào.');
  if (amount == null || amount === '') amount = b.owed; // không nhập = trả đủ
  amount = Number(String(amount).replace(/[.,\s₫đ]/g, ''));
  if (!Number.isInteger(amount) || amount <= 0) throw bad('Số tiền phải là số nguyên lớn hơn 0.');
  if (!b.owed) throw bad('Khách này đã được trả đủ tiền hoàn.');
  if (amount > b.owed) throw bad(`Số tiền lớn hơn số còn phải trả (${b.owed.toLocaleString('vi-VN')}₫).`);
  const now = Date.now();
  paidAt = paidAt ? Number(paidAt) : now;
  if (!Number.isFinite(paidAt) || paidAt > now + DAY || paidAt < Date.UTC(2020, 0, 1)) throw bad('Ngày chuyển tiền không hợp lệ.');
  if (payinfo.UNSUPPORTED[method]) throw bad(`${payinfo.UNSUPPORTED[method]} chưa được hỗ trợ. Chọn ${payinfo.supportedText()}.`);
  if (!payinfo.isSupported(method)) throw bad('Hình thức chuyển không hợp lệ.');
  ref = String(ref || '').trim().slice(0, 100);
  note = String(note || '').trim().slice(0, 300);
  orderId = String(orderId || '').trim();
  if (orderId && !ORDER_ID.test(orderId)) throw bad('Mã lệnh không hợp lệ.');
  if (orderId && Object.values(payments).some((x) => x.orderId === orderId && !x.voidedAt)) throw Object.assign(new Error(`Mã lệnh ${orderId} đã được ghi nhận rồi.`), { status: 409 });
  if (!orderId) orderId = newOrderId();
  const id = 'pay_' + crypto.randomBytes(8).toString('hex');
  payments[id] = { id, phone, amount, paidAt, method, ref, note, orderId, createdAt: now, ...(demo ? { source: 'demo' } : {}) };
  allocate(phone);
  db.save();
  const after = balances().get(phone);
  return { payment: payments[id], owed: after.owed, paid: after.paid, full: !after.owed };
}

// Hủy một dòng chi trả ghi nhầm (giữ lại trong sổ, không tính vào số đã trả)
function voidPayment(id, reason = '') {
  const x = payments[id];
  if (!x) throw Object.assign(new Error('Không tìm thấy lần chuyển tiền này.'), { status: 404 });
  if (x.voidedAt) throw bad('Lần chuyển tiền này đã được hủy ghi nhận trước đó.');
  x.voidedAt = Date.now();
  x.voidReason = String(reason || '').trim().slice(0, 200);
  allocate(x.phone);
  db.save();
  return { voided: id, owed: balances().get(x.phone)?.owed || 0 };
}

// Sổ chi trả (mới nhất trước)
function listPayments({ phone, q = '', voided = true, limit = 300 } = {}) {
  q = String(q).trim().toLowerCase().replace(/^0/, '');
  const all = Object.values(payments)
    .filter((x) => (!phone || x.phone === phone) && (voided || !x.voidedAt))
    .filter((x) => !q || [x.phone, x.ref, x.note, x.orderId].some((v) => String(v || '').toLowerCase().includes(q)))
    .sort((a, b) => b.paidAt - a.paidAt || b.createdAt - a.createdAt);
  return { total: all.length, items: all.slice(0, limit).map((x) => ({ ...x, methodLabel: METHODS[x.method] || x.method })) };
}

// Giữ cho mã cũ: "Đã chuyển" = trả đủ số còn lại hôm nay
function markPaid(phone) {
  const r = recordPayment({ phone });
  return { orders: 0, amount: r.payment.amount };
}

// Số liệu theo từng khách (dùng cho danh sách khách hàng)
function customerTotals() {
  const m = new Map();
  for (const [p, b] of balances()) m.set(p, { orders: b.orders, commission: b.commission, cashback: b.cashback, paid: b.paid, owed: b.owed, credit: b.credit, refundState: b.state });
  return m;
}
const ordersOf = (phone) => Object.values(orders).filter((o) => o.phone === phone).sort((a, b) => b.purchaseTime - a.purchaseTime);

// Khi khách đổi số điện thoại thì đơn đi theo
function renamePhone(oldPhone, newPhone) {
  let n = 0;
  for (const o of Object.values(orders)) if (o.phone === oldPhone) { o.phone = newPhone; n++; }
  for (const x of Object.values(payments)) if (x.phone === oldPhone) { x.phone = newPhone; n++; }
  if (n) db.save();
}

module.exports = { newOrderId, transferInfo, saveOrders, refunds, recordPayment, voidPayment, listPayments, balances, allocateAll, METHODS, importCsv, generateDemo, clearDemo, summary, listOrders, payouts, markPaid, customerTotals, ordersOf, renamePhone, parseCsv, num, time, status };
