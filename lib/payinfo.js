'use strict';
// Thông tin nhận tiền hoàn của khách (ngân hàng hoặc ví điện tử).
// Lưu ở user.bankInfo (cột jsonb "extra" khi dùng PostgreSQL):
//   { method: <key trong CATALOG>, bank, account, holder, updatedAt }
const db = require('./db');
const auth = require('./auth');
const box = require('./secretbox');

// DANH MỤC PHƯƠNG THỨC THANH TOÁN – nguồn DUY NHẤT, dùng cho:
//   - màn chọn phương thức của khách (Thông tin thanh toán, gửi qua /api/me),
//   - hộp Ghi nhận trả của quản trị (gửi qua /api/admin/refunds),
//   - kiểm tra khi lưu / ghi nhận ở server.
// Bật một phương thức: đổi supported thành true. Thêm phương thức: thêm một dòng.
//   form: 'bank'   → nhập tên ngân hàng + số tài khoản
//         'wallet' → nhập số điện thoại ví
//   icon: tên biểu tượng ở giao diện (card | phone | qr); sub: mô tả ngắn trên thẻ chọn
const CATALOG = [
  { key: 'bank', label: 'Ngân hàng', sub: 'Chuyển khoản vào tài khoản ngân hàng', icon: 'card', form: 'bank', supported: true },
  { key: 'momo', label: 'Ví MoMo', sub: 'Nhận qua số điện thoại MoMo', icon: 'phone', form: 'wallet', supported: true },
  { key: 'zalopay', label: 'ZaloPay', sub: 'Ví ZaloPay', icon: 'phone', form: 'wallet', supported: false },
  { key: 'shopeepay', label: 'ShopeePay', sub: 'Ví ShopeePay', icon: 'phone', form: 'wallet', supported: false },
  { key: 'viettelmoney', label: 'Viettel Money', sub: 'Ví Viettel Money', icon: 'phone', form: 'wallet', supported: false },
  { key: 'vietqr', label: 'VietQR', sub: 'Mã QR chuyển khoản', icon: 'qr', form: 'bank', supported: false },
  { key: 'vnpayqr', label: 'VNPAY-QR', sub: 'Mã QR VNPAY', icon: 'qr', form: 'bank', supported: false },
];
const byKey = (k) => CATALOG.find((m) => m.key === k);
// Nhãn của các dòng chi trả cũ (trước khi đồng bộ) – chỉ để hiển thị, không chọn được nữa
const LEGACY = { cash: 'Tiền mặt', other: 'Khác' };
const LABELS = { ...Object.fromEntries(CATALOG.map((m) => [m.key, m.label])), ...LEGACY };
const UNSUPPORTED = Object.fromEntries(CATALOG.filter((m) => !m.supported).map((m) => [m.key, m.label]));
const isSupported = (k) => !!byKey(k)?.supported;
const METHODS = LABELS; // giữ tên cũ cho mã đang dùng
// "Ngân hàng hoặc Ví MoMo" – tự đổi theo danh mục
const supportedText = () => {
  const n = CATALOG.filter((m) => m.supported).map((m) => m.label);
  return n.length > 1 ? n.slice(0, -1).join(', ') + ' hoặc ' + n[n.length - 1] : n.join('');
};
// Ngân hàng phổ biến, hiện làm gợi ý; vẫn nhận tên khác
const BANKS = ['Vietcombank', 'VietinBank', 'BIDV', 'Agribank', 'Techcombank', 'MB Bank', 'ACB', 'VPBank', 'TPBank', 'Sacombank',
  'HDBank', 'VIB', 'SHB', 'SeABank', 'OCB', 'MSB', 'Eximbank', 'LPBank', 'Nam A Bank', 'Bac A Bank', 'Cake', 'Timo'];

const bad = (msg) => Object.assign(new Error(msg), { status: 400 });
const clean = (v, n) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
// Tên chủ tài khoản theo kiểu ngân hàng: in hoa, không dấu
const holderName = (v) => clean(v, 60).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'D').toUpperCase();

function holderOf(input) {
  const holder = holderName(input.holder);
  if (holder.length < 2) throw bad('Nhập tên chủ tài khoản.');
  if (!/^[A-Z ]+$/.test(holder)) throw bad('Tên chủ tài khoản chỉ gồm chữ cái.');
  return holder;
}
function normalize(input = {}) {
  const method = String(input.method || '');
  if (UNSUPPORTED[method]) throw bad(`${UNSUPPORTED[method]} chưa được hỗ trợ. Vui lòng chọn ${supportedText()}.`);
  if (!isSupported(method)) throw bad(`Chọn hình thức nhận tiền: ${supportedText()}.`);
  if (byKey(method).form === 'bank') {
    const bank = clean(input.bank, 60);
    if (bank.length < 2) throw bad('Chọn hoặc nhập tên ngân hàng.');
    const account = String(input.account || '').replace(/[\s.-]/g, '');
    if (!/^\d{6,19}$/.test(account)) throw bad('Số tài khoản gồm 6–19 chữ số.');
    return { method, bank, account, holder: holderOf(input) };
  }
  const p = auth.normalizePhone(String(input.account || ''));
  if (!p) throw bad(`Số điện thoại ${METHODS[method]} không hợp lệ.`);
  return { method, bank: '', account: '0' + p.slice(3), holder: holderOf(input) };
}

// Trong database, bankInfo được mã hoá (AES-256-GCM, lib/secretbox.js): chỉ server có khóa mới đọc được.
// view() / summary() nhận cả bản mã lẫn dữ liệu cũ chưa mã hoá.
const PURPOSE = 'bankInfo';
const open = (x) => (box.isSealed(x) ? JSON.parse(box.open(x, PURPOSE)) : x);
const seal = (x) => box.seal(JSON.stringify(x), PURPOSE);

const view = (raw) => { const x = open(raw); return x && x.method ? { ...x, methodLabel: METHODS[x.method] || x.method } : null; };
// Một dòng tóm tắt, dùng ở trang quản trị và file CSV
const summary = (raw) => { const x = open(raw); return !x || !x.method ? '' : x.bank
  ? `${x.bank} · ${x.account} · ${x.holder}` : `${METHODS[x.method] || x.method} · ${x.account} · ${x.holder}`; };

// Lần đầu chạy bản có mã hoá: mã hoá thông tin nhận tiền đang lưu dạng chữ thường
(function sealOld() {
  const users = db.allUsers();
  // Thử giải mã một bản trước: khóa sai thì dừng khởi động ngay, chưa kịp ghi gì bằng khóa sai
  const sample = users.find((u) => box.isSealed(u.bankInfo));
  if (sample) open(sample.bankInfo);
  let n = 0;
  for (const u of users) {
    if (u.bankInfo && typeof u.bankInfo === 'object') { db.upsertUser(u.phone, { bankInfo: seal(u.bankInfo) }); n++; }
  }
  if (n) console.log(`🔐 Đã mã hoá thông tin nhận tiền của ${n} khách trong database.`);
})();

const fails = new Map(); // số lần nhập sai mật khẩu khi đổi thông tin, theo số điện thoại

function get(phone) { return view(db.getUser(phone)?.bankInfo); }

// Khách tự thiết lập hoặc sửa. Mọi lần lưu có thay đổi đều phải xác nhận mật khẩu hiện tại
// (tài khoản cũ chưa có mật khẩu thì bỏ qua bước này).
async function update(phone, body = {}) {
  const u = db.getUser(phone);
  if (!u) throw bad('Không tìm thấy tài khoản.');
  const next = normalize(body);
  const prev = open(u.bankInfo);
  const same = prev && ['method', 'bank', 'account', 'holder'].every((k) => prev[k] === next[k]);
  if (same) return { bankInfo: view(prev), changed: false };
  if (u.passwordHash) {
    const need = (msg) => new auth.AuthError(400, msg, 'need_password');
    if (!body.password) throw need('Nhập mật khẩu để xác nhận lưu thông tin thanh toán.');
    const f = fails.get(phone);
    if (f && f.n >= 5 && Date.now() - f.at < 15 * 60e3) throw need('Nhập sai mật khẩu quá nhiều lần. Thử lại sau 15 phút.');
    if (!(await auth.checkPassword(String(body.password), u.passwordHash))) {
      fails.set(phone, { n: (f && Date.now() - f.at < 15 * 60e3 ? f.n : 0) + 1, at: Date.now() });
      throw need('Mật khẩu hiện tại không đúng.');
    }
    fails.delete(phone);
  }
  const bankInfo = { ...next, updatedAt: Date.now() };
  db.upsertUser(phone, { bankInfo: seal(bankInfo) });
  return { bankInfo: view(bankInfo), changed: true, first: !prev };
}

module.exports = { METHODS, BANKS, CATALOG, LABELS, UNSUPPORTED, isSupported, supportedText, normalize, update, get, view, summary };
