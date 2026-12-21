'use strict';
// Email báo cho khách khi admin ghi nhận đã chuyển tiền hoàn (bật/tắt ở Cài đặt → Email).
// Chế độ thử (chưa có Resend): không gửi thật, nội dung in ra cửa sổ chạy server.
const db = require('./db');
const settings = require('./settings');
const mail = require('./mail');
const payinfo = require('./payinfo');

const vnd = (n) => Number(n || 0).toLocaleString('vi-VN') + '₫';
const phoneVN = (p) => String(p).replace(/^\+84/, '0').replace(/^(\d{4})(\d{3})(\d+)$/, '$1 $2 $3');
const dateVN = (t) => new Date(Number(t) + 7 * 3600 * 1000).toISOString().slice(0, 10).split('-').reverse().join('/');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const tail = (s) => (String(s || '').length > 4 ? '••••' + String(s).slice(-4) : String(s || ''));

// Trả về: 'sent' (đã gửi) | 'mock' (chế độ thử) | 'off' (đã tắt / admin bỏ chọn) | 'no-email' (khách chưa có email) | 'failed'
async function payout({ phone, payment, owed, send = true }) {
  if (!send || !settings.get('notifyPayout')) return { notified: 'off' };
  const u = db.getUser(phone);
  if (!u?.email) return { notified: 'no-email' };
  const acc = payinfo.get(phone);
  const where = !acc ? '' : acc.bank ? `${acc.bank} ${tail(acc.account)}` : `${acc.methodLabel} ${tail(acc.account)}`;
  const rows = [
    ['Số tiền', vnd(payment.amount)],
    ['Ngày chuyển', dateVN(payment.paidAt)],
    where && ['Chuyển vào', where],
    payment.orderId && ['Mã lệnh', payment.orderId],
    payment.ref && ['Mã giao dịch', payment.ref],
  ].filter(Boolean);
  const rest = owed > 0
    ? `Bạn còn ${vnd(owed)} tiền hoàn đang chờ; LinkDeal sẽ chuyển khi đủ mức tối thiểu.`
    : 'Bạn đã nhận đủ tiền hoàn của các đơn đã hoàn thành.';
  const app = settings.get('appUrl');
  try {
    const r = await mail.sendMail({
      to: u.email,
      subject: `LinkDeal – Bạn vừa nhận ${vnd(payment.amount)} tiền hoàn`,
      text: `Xin chào,\n\nLinkDeal đã chuyển tiền hoàn cho tài khoản ${phoneVN(phone)}:\n`
        + rows.map(([k, v]) => `- ${k}: ${v}`).join('\n')
        + `\n\n${rest}\nNếu sau 24 giờ vẫn chưa thấy tiền về, hãy trả lời email này để được hỗ trợ.${app ? `\n\n${app}` : ''}\n`,
      html: `<p>Xin chào,</p><p>LinkDeal đã chuyển tiền hoàn cho tài khoản <b>${esc(phoneVN(phone))}</b>:</p>`
        + `<table style="border-collapse:collapse;font-size:15px">${rows.map(([k, v]) => `<tr><td style="padding:4px 16px 4px 0;color:#6b7280">${esc(k)}</td><td style="padding:4px 0"><b>${esc(v)}</b></td></tr>`).join('')}</table>`
        + `<p>${esc(rest)}</p><p style="color:#6b7280">Nếu sau 24 giờ vẫn chưa thấy tiền về, hãy trả lời email này để được hỗ trợ.</p>`
        + (app ? `<p><a href="${esc(app)}">${esc(app)}</a></p>` : ''),
    });
    return { notified: r.mock ? 'mock' : 'sent', email: u.email };
  } catch (e) {
    console.error('Không gửi được email báo trả tiền cho', phone, '-', e.detail || e.message);
    return { notified: 'failed', email: u.email, mailError: e.detail || e.message };
  }
}

module.exports = { payout };
