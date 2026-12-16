'use strict';
// Thông tin nhận tiền hoàn của khách (ngân hàng hoặc ví điện tử).
// Lưu ở user.bankInfo (cột jsonb "extra" khi dùng PostgreSQL):
//   { method: 'bank'|'momo'|'zalopay', bank, account, holder, updatedAt }
const db = require('./db');
const auth = require('./auth');

const METHODS = { bank: 'Ngân hàng', momo: 'MoMo', zalopay: 'ZaloPay' };
// Danh mục phương thức thanh toán DÙNG CHUNG cho khách (Thông tin thanh toán) và quản trị (hộp Ghi nhận trả).
// supported = false: hiện "Chưa hỗ trợ", không chọn / không lưu được.
const CATALOG = [
  { key: 'bank', label: 'Ngân hàng', supported: true },
  { key: 'momo', label: 'Ví MoMo', supported: true },
  { key: 'zalopay', label: 'ZaloPay', supported: false },
  { key: 'shopeepay', label: 'ShopeePay', supported: false },
  { key: 'viettelmoney', label: 'Viettel Money', supported: false },
  { key: 'vietqr', label: 'VietQR', supported: false },
  { key: 'vnpayqr', label: 'VNPAY-QR', supported: false },
];
// Nhãn của các dòng chi trả cũ (trước khi đồng bộ) – chỉ để hiển thị, không chọn được nữa
const LEGACY = { cash: 'Tiền mặt', other: 'Khác' };
const LABELS = { ...Object.fromEntries(CATALOG.map((m) => [m.key, m.label])), ...LEGACY };
const UNSUPPORTED = Object.fromEntries(CATALOG.filter((m) => !m.supported).map((m) => [m.key, m.label]));
const isSupported = (k) => CATALOG.some((m) => m.key === k && m.supported);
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
  if (UNSUPPORTED[method]) throw bad(`${UNSUPPORTED[method]} chưa được hỗ trợ. Vui lòng chọn ngân hàng hoặc MoMo.`);
  if (!METHODS[method]) throw bad('Chọn hình thức nhận tiền: ngân hàng hoặc MoMo.');
  if (method === 'bank') {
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

const view = (x) => (x && x.method ? { ...x, methodLabel: METHODS[x.method] || x.method } : null);
// Một dòng tóm tắt, dùng ở trang quản trị và file CSV
const summary = (x) => (!x || !x.method ? '' : x.method === 'bank'
  ? `${x.bank} · ${x.account} · ${x.holder}` : `${METHODS[x.method]} · ${x.account} · ${x.holder}`);

const fails = new Map(); // số lần nhập sai mật khẩu khi đổi thông tin, theo số điện thoại

function get(phone) { return view(db.getUser(phone)?.bankInfo); }

// Khách tự thiết lập hoặc sửa. Mọi lần lưu có thay đổi đều phải xác nhận mật khẩu hiện tại
// (tài khoản cũ chưa có mật khẩu thì bỏ qua bước này).
async function update(phone, body = {}) {
  const u = db.getUser(phone);
  if (!u) throw bad('Không tìm thấy tài khoản.');
  const next = normalize(body);
  const prev = u.bankInfo;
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
  db.upsertUser(phone, { bankInfo });
  return { bankInfo: view(bankInfo), changed: true, first: !prev };
}

module.exports = { METHODS, BANKS, CATALOG, LABELS, UNSUPPORTED, isSupported, normalize, update, get, view, summary };
