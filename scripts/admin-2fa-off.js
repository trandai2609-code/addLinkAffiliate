// Tắt xác thực 2 bước của tài khoản quản trị: dùng khi mất điện thoại VÀ mất hết mã dự phòng.
//
//   npm run admin:2fa-off      (hoặc: node scripts/admin-2fa-off.js)
//
// Chỉ chạy được trên máy chủ (cần file .env và quyền vào cơ sở dữ liệu), nên người ngoài không dùng được.
// Mật khẩu quản trị giữ nguyên; mọi phiên quản trị đang mở bị đăng xuất. Đăng nhập lại rồi bật 2 bước với điện thoại mới.
// PHẢI DỪNG SERVER trước khi chạy, vì server giữ dữ liệu trong bộ nhớ và sẽ ghi đè.
const fs = require('fs');
const net = require('net');
const path = require('path');

const envFile = path.join(__dirname, '..', '.env');
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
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
  if (!process.env.DATA_ENCRYPTION_KEY) throw new Error('Thiếu DATA_ENCRYPTION_KEY trong .env. Khôi phục .env từ bản sao lưu.');
  require('../lib/secretbox').init(envFile);
  await require('./pg').ensure(process.env.DATABASE_URL);
  const db = require('../lib/db');
  await db.init();
  const store = db.section('admin');
  if (!store.passwordHash) throw new Error('Chưa có tài khoản quản trị.');
  if (!store.totpSecret) { console.log('Xác thực 2 bước đang tắt sẵn, không cần làm gì.'); await db.close(); process.exit(0); }
  for (const k of ['totpSecret', 'totpAt', 'totpLast', 'recoveryCodes']) delete store[k];
  store.sessions = [];
  db.save();
  await db.close();
  console.log('Đã tắt xác thực 2 bước và đăng xuất mọi phiên quản trị. Khởi động server, đăng nhập bằng mật khẩu rồi bật lại 2 bước với điện thoại mới.');
  process.exit(0);
}
