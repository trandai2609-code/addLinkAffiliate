// Gửi email (link đặt lại mật khẩu, thư báo trả tiền).
// Cấu hình ở trang quản trị /admin → Cài đặt → Email (lưu trong DB), chọn một trong hai cách:
// - Gmail / SMTP: đăng nhập bằng địa chỉ Gmail + Mật khẩu ứng dụng (16 ký tự), gửi tới bất kỳ ai.
// - Resend (https://resend.com): API key; địa chỉ gửi phải thuộc tên miền đã xác minh trên Resend.
// Chưa cấu hình đủ: chế độ thử, không gửi thật, in nội dung ra console.
const settings = require('./settings');
const smtp = require('./smtp');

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

// Lý do lỗi dễ hiểu khi gửi bằng SMTP (Gmail)
function smtpReason(e) {
  const host = settings.get('smtpHost');
  const gmail = /gmail|google/i.test(host);
  if (e.code === 'ENOTFOUND' || e.code === 'EAI_AGAIN') return `Không tìm thấy máy chủ ${host}. Kiểm tra lại tên máy chủ SMTP và kết nối mạng.`;
  if (e.code === 'ECONNREFUSED' || e.code === 'ETIMEDOUT' || e.code === 'ECONNRESET') return `Không kết nối được tới ${host}:${settings.get('smtpPort')}. Kiểm tra cổng (465 hoặc 587) và tường lửa / mạng có chặn cổng gửi mail không.`;
  if (/certificate|SSL|TLS|wrong version/i.test(e.message || '') && !e.stage) return `Lỗi mã hoá khi kết nối ${host}:${settings.get('smtpPort')}. Cổng 465 dùng SSL, cổng 587 dùng STARTTLS; kiểm tra lại số cổng.`;
  if (e.stage === 'AUTH' || e.code === 535 || e.code === 534) {
    return gmail
      ? 'Gmail từ chối đăng nhập. Phải dùng Mật khẩu ứng dụng 16 ký tự (không phải mật khẩu Gmail): bật Xác minh 2 bước rồi tạo ở myaccount.google.com/apppasswords. Kiểm tra cả địa chỉ Gmail.'
      : `Máy chủ từ chối đăng nhập (${e.code}): sai tài khoản hoặc mật khẩu SMTP.`;
  }
  if (e.stage === 'RCPT') return `Máy chủ không nhận địa chỉ người nhận: ${e.message}`;
  if (e.stage === 'MAIL') return `Máy chủ không cho gửi từ địa chỉ này${gmail ? ' (với Gmail, địa chỉ gửi phải là chính Gmail đăng nhập)' : ''}: ${e.message}`;
  if (e.code === 421 || e.code === 450 || e.code === 451 || e.code === 452 || e.code === 454 || /limit|quota|rate/i.test(e.message || '')) return `Máy chủ tạm từ chối (${e.code || ''}), có thể do gửi quá nhiều${gmail ? ' (Gmail giới hạn khoảng 500 thư/ngày)' : ''}. Thử lại sau. ${e.message}`;
  return `SMTP báo lỗi${e.code ? ' ' + e.code : ''}: ${e.message}`;
}

async function viaSmtp({ to, subject, text, html }) {
  try {
    const r = await smtp.send({
      host: settings.get('smtpHost'), port: settings.get('smtpPort'),
      user: settings.get('smtpUser'), pass: settings.get('smtpPass'),
      from: settings.get('mailFrom') || settings.get('smtpUser'), to, subject, text, html,
    });
    return { id: r.id };
  } catch (e) {
    console.error('SMTP lỗi:', e.code || '', e.stage || '', e.message);
    throw Object.assign(new Error('Không gửi được email, vui lòng thử lại sau.'), { detail: smtpReason(e) });
  }
}

async function sendMail({ to, subject, text, html }) {
  if (isMock()) {
    console.log(`\n[Email giả] Tới: ${to}\nTiêu đề: ${subject}\n${text}\n`);
    return { mock: true };
  }
  if (settings.get('mailProvider') === 'smtp') return viaSmtp({ to, subject, text, html });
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

module.exports = { sendMail, isMock, smtpReason };
