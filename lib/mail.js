// Gửi email (dùng cho link đặt lại mật khẩu).
// MAIL_MODE=mock (mặc định khi chưa cấu hình): không gửi thật, in nội dung ra console
//   và trả link về giao diện để thử.
// MAIL_MODE=resend: gửi qua Resend (https://resend.com), cần RESEND_API_KEY và MAIL_FROM
//   (địa chỉ gửi thuộc tên miền đã xác minh trên Resend).
const MODE = process.env.MAIL_MODE || (process.env.RESEND_API_KEY ? 'resend' : 'mock');

async function sendMail({ to, subject, text, html }) {
  if (MODE === 'mock') {
    console.log(`\n[Email giả] Tới: ${to}\nTiêu đề: ${subject}\n${text}\n`);
    return { mock: true };
  }
  if (MODE === 'resend') {
    if (!process.env.RESEND_API_KEY || !process.env.MAIL_FROM) throw new Error('Thiếu RESEND_API_KEY hoặc MAIL_FROM.');
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: process.env.MAIL_FROM, to: [to], subject, text, html }),
    });
    if (!res.ok) {
      console.error('Resend lỗi:', res.status, await res.text().catch(() => ''));
      throw new Error('Không gửi được email, vui lòng thử lại sau.');
    }
    return {};
  }
  throw new Error(`MAIL_MODE "${MODE}" không hợp lệ.`);
}

module.exports = { sendMail, isMock: MODE === 'mock' };
