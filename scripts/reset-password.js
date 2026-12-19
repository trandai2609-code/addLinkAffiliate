// Đặt lại mật khẩu cho người dùng quên mật khẩu (dành cho quản trị viên).
//
//   node scripts/reset-password.js 0912345678            -> xóa mật khẩu; người dùng vào "Đăng ký" để đặt mật khẩu mới
//   node scripts/reset-password.js 0912345678 Tam-Thoi-2026 -> đặt mật khẩu tạm (ít nhất 8 ký tự), báo lại cho người dùng
//
// Lịch sử link được giữ nguyên. Mọi thiết bị đang đăng nhập số này sẽ bị đăng xuất.
// PHẢI DỪNG SERVER trước khi chạy, vì server giữ dữ liệu trong bộ nhớ và sẽ ghi đè.
// Khi server đang chạy, dùng trang quản trị: Khách hàng → chọn khách → "Đặt mật khẩu tạm".
const fs = require('fs');
const net = require('net');
const path = require('path');

// Đọc .env để dùng đúng DATABASE_URL / PORT như server
const envFile = path.join(__dirname, '..', '.env');
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}

const [rawPhone, newPassword] = process.argv.slice(2);
if (!rawPhone) {
  console.log('Cách dùng: node scripts/reset-password.js <số điện thoại> [mật khẩu tạm]');
  process.exit(1);
}

const port = Number(process.env.PORT) || 3000;
const sock = net.connect(port, '127.0.0.1');
sock.on('connect', () => {
  sock.destroy();
  console.error(`Server đang chạy ở cổng ${port}. Hãy dừng server rồi chạy lại lệnh này.`);
  process.exit(1);
});
sock.on('error', () => run().catch((e) => { console.error(e.message); process.exit(1); }));

async function run() {
  // Giống server.js: nạp khóa mã hoá (dữ liệu nhạy cảm trong DB được mã hoá) và bật PostgreSQL riêng nếu chưa chạy
  if (!process.env.DATA_ENCRYPTION_KEY) throw new Error('Thiếu DATA_ENCRYPTION_KEY trong .env. Chạy server một lần để tạo khóa, hoặc khôi phục .env từ bản sao lưu.');
  require('../lib/secretbox').init(envFile);
  await require('./pg').ensure(process.env.DATABASE_URL);
  const db = require('../lib/db');
  await db.init();
  const auth = require('../lib/auth');
  const phone = auth.normalizePhone(rawPhone);
  if (!phone) throw new Error('Số điện thoại không hợp lệ.');
  if (!db.getUser(phone)) throw new Error(`Không có tài khoản ${phone}.`);

  if (newPassword) {
    await auth.adminSetPassword(phone, newPassword); // cùng quy tắc mật khẩu như trang quản trị
  } else {
    db.upsertUser(phone, { passwordHash: undefined, passwordChangedAt: Date.now() });
  }
  db.clearSessions(phone);
  await db.close();
  console.log(newPassword
    ? `Đã đặt mật khẩu tạm cho ${phone}. Người dùng nên đổi lại trong mục Tài khoản.`
    : `Đã xóa mật khẩu của ${phone}. Người dùng vào tab "Đăng ký" để đặt mật khẩu mới (lịch sử link vẫn giữ).`);
  process.exit(0);
}
