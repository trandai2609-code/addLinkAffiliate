// Gửi email (dùng cho link đặt lại mật khẩu).
// Cấu hình ở trang quản trị /admin (lưu trong DB):
// - Chưa có Resend API key + địa chỉ gửi: chế độ thử, không gửi thật, in nội dung ra console
//   link chỉ hiện trên giao diện khi mở web ngay trên máy chạy server (localhost).
// - Có đủ: gửi qua Resend (https://resend.com); địa chỉ gửi phải thuộc tên miền đã xác minh trên Resend.
const settings = require('./settings');

const isMock = () => !settings.mailLive();

async function sendMail({ to, subject, text, html }) {
  if (isMock()) {
    console.log(`\n[Email giả] Tới: ${to}\nTiêu đề: ${subject}\n${text}\n`);
    return { mock: true };
  }
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    signal: AbortSignal.timeout(15_000),
    headers: { Authorization: `Bearer ${settings.get('resendApiKey')}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: settings.get('mailFrom'), to: [to], subject, text, html }),
  });
  if (!res.ok) {
    console.error('Resend lỗi:', res.status, await res.text().catch(() => ''));
    throw new Error('Không gửi được email, vui lòng thử lại sau.');
  }
  return {};
}

module.exports = { sendMail, isMock };
