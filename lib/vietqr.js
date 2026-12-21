'use strict';
// Mã VietQR (chuẩn NAPAS 247 / EMVCo) để admin quét bằng app ngân hàng khi chi trả tiền hoàn.
// Mã chứa: ngân hàng (BIN) + số tài khoản + số tiền + nội dung. Tạo ngay trên server, không gọi dịch vụ ngoài.
const QRCode = require('qrcode');

// Mã BIN (NAPAS) của các ngân hàng. keys: tên đã chuẩn hóa (xem norm()).
const BANKS = [
  ['Vietcombank', '970436', ['vietcom', 'vcb', 'ngoaithuong']],
  ['VietinBank', '970415', ['vietin', 'ctg', 'congthuong']],
  ['BIDV', '970418', ['bidv', 'dautuvaphattrien']],
  ['Agribank', '970405', ['agri', 'nongnghiep', 'nongnghiepvaphattriennongthon']],
  ['Techcombank', '970407', ['techcom', 'tcb', 'kythuong']],
  ['MB Bank', '970422', ['mb', 'quandoi']],
  ['ACB', '970416', ['acb', 'achau']],
  ['VPBank', '970432', ['vp', 'vietnamthinhvuong']],
  ['TPBank', '970423', ['tp', 'tienphong']],
  ['Sacombank', '970403', ['sacom', 'stb', 'saigonthuongtin']],
  ['HDBank', '970437', ['hd', 'phattrientphcm']],
  ['VIB', '970441', ['vib', 'quocte']],
  ['SHB', '970443', ['shb', 'saigonhanoi']],
  ['SeABank', '970440', ['sea', 'dongnama']],
  ['OCB', '970448', ['ocb', 'phuongdong']],
  ['MSB', '970426', ['msb', 'maritime', 'hanghai']],
  ['Eximbank', '970431', ['exim', 'eib', 'xuatnhapkhau']],
  ['LPBank', '970449', ['lp', 'lpb', 'lienvietpost', 'lienviet', 'locphat']],
  ['Nam A Bank', '970428', ['nama']],
  ['Bac A Bank', '970409', ['baca']],
  ['SCB', '970429', ['scb', 'saigon']],
  ['ABBANK', '970425', ['ab', 'anbinh']],
  ['PVcomBank', '970412', ['pvcom']],
  ['Kienlongbank', '970452', ['kienlong', 'klb']],
  ['Vietbank', '970433', ['viet', 'vietnamthuongtin']],
  ['NCB', '970419', ['ncb', 'quocdan']],
  ['BVBank', '970454', ['bv', 'banviet', 'vietcapital']],
  ['BaoViet Bank', '970438', ['baoviet']],
  ['Saigonbank', '970400', ['saigonbank', 'saigoncongthuong']],
  ['PGBank', '970430', ['pg', 'thinhvuongvaphattrien']],
  ['VietABank', '970427', ['vieta']],
  ['GPBank', '970408', ['gp', 'daukhitoancau']],
  ['Shinhan Bank', '970424', ['shinhan']],
  ['Woori Bank', '970457', ['woori']],
  ['Cake', '546034', ['cake', 'cakebyvpbank']],
  ['Ubank', '546035', ['u', 'ubank', 'ubankbyvpbank']],
  ['Timo', '963388', ['timo', 'timobybanviet']],
];
// Chuẩn hóa tên ngân hàng khách gõ: bỏ dấu, khoảng trắng, "ngân hàng", "TMCP", đuôi "bank"
const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd')
  .toLowerCase().replace(/[^a-z0-9]/g, '').replace(/^nganhang/, '').replace(/^tmcp/, '').replace(/bank$/, '') || '';
const INDEX = new Map();
for (const [name, bin, keys] of BANKS) for (const k of [norm(name), ...keys]) if (k && !INDEX.has(k)) INDEX.set(k, { name, bin });
const findBank = (name) => INDEX.get(norm(name)) || null;

// TLV theo EMVCo: id(2) + độ dài(2) + giá trị
const tlv = (id, v) => id + String(v.length).padStart(2, '0') + v;
// CRC-16/CCITT-FALSE (poly 0x1021, init 0xFFFF)
function crc16(s) {
  let c = 0xffff;
  for (let i = 0; i < s.length; i++) {
    c ^= s.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) c = c & 0x8000 ? ((c << 1) ^ 0x1021) & 0xffff : (c << 1) & 0xffff;
  }
  return c.toString(16).toUpperCase().padStart(4, '0');
}
// Nội dung chuyển khoản: chỉ chữ không dấu, số, khoảng trắng; tối đa 25 ký tự (nhiều ngân hàng cắt bớt)
const ascii = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'D')
  .replace(/[^A-Za-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 25);

function payload({ bin, account, amount, info }) {
  const merchant = tlv('00', 'A000000727') + tlv('01', tlv('00', bin) + tlv('01', account)) + tlv('02', 'QRIBFTTA');
  let s = tlv('00', '01') + tlv('01', amount ? '12' : '11') + tlv('38', merchant) + tlv('53', '704');
  if (amount) s += tlv('54', String(amount));
  s += tlv('58', 'VN');
  if (info) s += tlv('62', tlv('08', info));
  s += '6304';
  return s + crc16(s);
}

// Mã QR "nhận tiền" của ví MoMo cá nhân (quét bằng app MoMo): số điện thoại ví + tên + số tiền + lời nhắn.
// Định dạng: 2|99|<sđt>|<tên>|<email>|0|0|<số tiền>|<lời nhắn>|transfer_myqr
const momoPayload = ({ phone, name, amount, info }) =>
  ['2', '99', phone, String(name || '').replace(/\|/g, ' '), '', '0', '0', String(amount || 0), String(info || '').replace(/\|/g, ' '), 'transfer_myqr'].join('|');

const svgOf = (text) => QRCode.toString(text, { type: 'svg', errorCorrectionLevel: 'M', margin: 2, color: { dark: '#111111', light: '#ffffff' } });

const bad = (msg) => Object.assign(new Error(msg), { status: 400 });

// bankInfo: thông tin nhận tiền của khách; amount: số tiền (đồng)
async function forPayout(bankInfo, amount, info) {
  amount = Math.round(Number(amount) || 0);
  if (amount < 1000 || amount > 500e6) throw bad('Số tiền để tạo mã QR phải từ 1.000₫ đến 500.000.000₫.');
  if (!bankInfo) return { ok: false, reason: 'Khách chưa khai thông tin thanh toán nên chưa tạo được mã QR.' };
  if (bankInfo.method === 'momo') {
    const phone = String(bankInfo.account || '').replace(/\D/g, '');
    if (!/^0\d{9}$/.test(phone)) return { ok: false, reason: 'Số điện thoại MoMo của khách không hợp lệ nên chưa tạo được mã QR.' };
    const text = momoPayload({ phone, name: bankInfo.holder, amount, info: ascii(info) });
    return { ok: true, kind: 'momo', scan: 'Quét bằng app MoMo', svg: await svgOf(text), payload: text, bank: 'Ví MoMo', account: phone, holder: bankInfo.holder, amount, info: ascii(info) };
  }
  if (bankInfo.method !== 'bank') return { ok: false, reason: 'Phương thức này chưa tạo được mã QR. Chuyển theo thông tin khách đã khai.' };
  const bank = findBank(bankInfo.bank);
  if (!bank) return { ok: false, reason: `Chưa nhận ra ngân hàng "${bankInfo.bank}" để tạo mã QR. Chuyển khoản theo số tài khoản.` };
  const text = payload({ bin: bank.bin, account: bankInfo.account, amount, info: ascii(info) });
  const svg = await svgOf(text);
  return { ok: true, kind: 'bank', scan: 'Quét bằng app ngân hàng (hoặc MoMo)', svg, payload: text, bank: bank.name, bin: bank.bin, account: bankInfo.account, holder: bankInfo.holder, amount, info: ascii(info) };
}

module.exports = { forPayout, payload, momoPayload, crc16, findBank, BANKS };
