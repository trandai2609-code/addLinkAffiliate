// Đơn hàng affiliate và doanh thu (trang quản trị).
// Nguồn dữ liệu: file báo cáo đơn hàng (CSV) tải từ trang Shopee Affiliate, hoặc dữ liệu mẫu để thử.
// Mỗi dòng = 1 sản phẩm trong 1 đơn. Sub ID (mã u...) cho biết đơn thuộc khách hàng nào.
//
// Doanh thu của bạn = hoa hồng Shopee trả. Trong đó:
//   tiền hoàn cho khách = hoa hồng × tỉ lệ hoàn (chốt lúc nhập đơn), lợi nhuận = hoa hồng − tiền hoàn.
const crypto = require('crypto');
const db = require('./db');
const settings = require('./settings');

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
  if (next.payout !== 'paid') next.cashback = o.status === 'cancelled' ? 0 : cashbackOf(o.commission);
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
  let added = 0, updated = 0, matched = 0;
  for (const o of merged.values()) {
    if (upsert(o, codes) === 'added') added++; else updated++;
    if (orders[o.id].phone) matched++;
  }
  db.save();
  return { rows: rows.length - 1, orders: merged.size, added, updated, matched, unmatched: merged.size - matched, skipped, columns: Object.keys(map) };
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
  db.save();
  return { added: n };
}
function clearDemo() {
  let n = 0;
  for (const [id, o] of Object.entries(orders)) if (o.source === 'demo') { delete orders[id]; n++; }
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
  if (n) db.save();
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

// Tiền hoàn cần chuyển cho từng khách: đơn đã hoàn thành, chưa chi trả
function payouts() {
  relink();
  const min = settings.get('minPayout');
  const m = new Map();
  for (const o of Object.values(orders)) {
    if (!o.phone || o.status !== 'completed' || o.payout === 'paid' || !o.cashback) continue;
    const p = m.get(o.phone) || { phone: o.phone, orders: 0, amount: 0, since: o.purchaseTime };
    p.orders++; p.amount += o.cashback; p.since = Math.min(p.since, o.purchaseTime);
    m.set(o.phone, p);
  }
  const items = [...m.values()].map((p) => ({ ...p, email: db.getUser(p.phone)?.email || '', ready: p.amount >= min })).sort((a, b) => b.amount - a.amount);
  return { min, items, total: items.reduce((s, p) => s + p.amount, 0) };
}
function markPaid(phone) {
  let n = 0, amount = 0;
  const now = Date.now();
  for (const o of Object.values(orders)) {
    if (o.phone !== phone || o.status !== 'completed' || o.payout === 'paid' || !o.cashback) continue;
    o.payout = 'paid'; o.paidAt = now; n++; amount += o.cashback;
  }
  if (!n) throw Object.assign(new Error('Khách này không còn khoản hoàn nào cần chi trả.'), { status: 400 });
  db.save();
  return { orders: n, amount };
}

// Số liệu theo từng khách (dùng cho danh sách khách hàng)
function customerTotals() {
  relink();
  const m = new Map();
  for (const o of Object.values(orders)) {
    if (!o.phone || o.status === 'cancelled') continue;
    const c = m.get(o.phone) || { orders: 0, commission: 0, cashback: 0, paid: 0, owed: 0 };
    c.orders++; c.commission += o.commission; c.cashback += o.cashback;
    if (o.payout === 'paid') c.paid += o.cashback;
    else if (o.status === 'completed') c.owed += o.cashback;
    m.set(o.phone, c);
  }
  return m;
}
const ordersOf = (phone) => Object.values(orders).filter((o) => o.phone === phone).sort((a, b) => b.purchaseTime - a.purchaseTime);

// Khi khách đổi số điện thoại thì đơn đi theo
function renamePhone(oldPhone, newPhone) {
  let n = 0;
  for (const o of Object.values(orders)) if (o.phone === oldPhone) { o.phone = newPhone; n++; }
  if (n) db.save();
}

module.exports = { importCsv, generateDemo, clearDemo, summary, listOrders, payouts, markPaid, customerTotals, ordersOf, renamePhone, parseCsv, num, time, status };
