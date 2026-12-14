// Gửi mã OTP qua SMS.
// SMS_MODE=mock (mặc định): không gửi thật, in mã ra console và trả mã về giao diện để thử.
// Khi dùng thật: chọn nhà cung cấp (vd eSMS.vn, SpeedSMS, Twilio, Firebase Auth) và viết hàm sendReal bên dưới.
const MODE = process.env.SMS_MODE || 'mock';

async function sendOtp(phone, code) {
  if (MODE === 'mock') {
    console.log(`[SMS giả] Gửi tới ${phone}: Ma xac thuc cua ban la ${code}`);
    return { devCode: code };
  }
  await sendReal(phone, `Ma xac thuc cua ban la ${code}. Het han sau 5 phut.`);
  return {};
}

async function sendReal(phone, text) {
  // TODO: gọi API của nhà cung cấp SMS, ví dụ:
  // await fetch('https://...', { method: 'POST', headers: {...}, body: JSON.stringify({ phone, text }) });
  throw new Error('Chưa cấu hình nhà cung cấp SMS (SMS_MODE khác mock).');
}

module.exports = { sendOtp, isMock: MODE === 'mock' };
