// Gửi email (dùng cho link đặt lại mật khẩu).
// Cấu hình ở trang quản trị /admin (lưu trong DB):
// - Chưa có Resend API key + địa chỉ gửi: chế độ thử, không gửi thật, in nội dung ra console
//   link chỉ hiện trên giao diện khi mở web ngay trên máy chạy server (localhost).
// - Có đủ: gửi qua Resend (https://resend.com); địa chỉ gửi phải thuộc tên miền đã xác minh trên Resend.
const settings = require('./settings');

const isMock = () => !settings.mailLive();

// Lý do lỗi dễ hiểu cho chủ web (từ câu trả lời của Resend)
function reason(status, body, to) {
  let msg = '';
  try { msg = JSON.parse(body).message || ''; } catch { msg = body.slice(0, 200); }
  const from = settings.get('mailFrom') || '';
  if (/domain is not verified/i.test(msg)) {
    const d = (msg.match(/The (\S+) domain/i) || [])[1] || 'của địa chỉ gửi';
    return `Tên miền ${d} chưa được xác minh ở Resend. Xác minh tên miền ở resend.com/domains, hoặc tạm dùng địa chỉ gửi onboarding@resend.dev.`;
  }
  if (/only send testing emails to your own email/i.test(msg)) return `Địa chỉ gửi ${from} chỉ gửi được tới email đăng ký tài khoản Resend, không gửi được tới ${to}. Muốn gửi cho khách, xác minh tên miền riêng ở resend.com/domains.`;
  if (status === 401 || /api key is invalid|invalid api key|missing api key/i.test(msg)) return 'Resend API key sai hoặc đã bị xóa. Tạo key mới ở resend.com/api-keys rồi nhập lại.';
  if (/restricted_api_key|not have permission/i.test(msg)) return 'API key không có quyền gửi email. Tạo key với quyền "Sending access".';
  if (status === 429) return 'Resend báo gửi quá nhiều trong thời gian ngắn hoặc hết hạn mức tháng. Thử lại sau.';
  if (/invalid `?from`?|from field/i.test(msg)) return `Địa chỉ gửi "${from}" không hợp lệ theo Resend: ${msg}`;
  return `Resend báo lỗi ${status}${msg ? ': ' + msg : ''}`;
}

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
    const body = await res.text().catch(() => '');
    console.error('Resend lỗi:', res.status, body);
    // Khách chỉ thấy câu chung; err.detail (lý do cụ thể) chỉ trả cho trang quản trị
    throw Object.assign(new Error('Không gửi được email, vui lòng thử lại sau.'), { detail: reason(res.status, body, to) });
  }
  return {};
}

module.exports = { sendMail, isMock };
