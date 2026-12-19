// Điểm khởi động: đọc .env, kết nối PostgreSQL, nạp dữ liệu rồi mới chạy ứng dụng (app.js).
//   npm start   (hoặc: node server.js)
const fs = require('fs');
const path = require('path');

loadEnv(path.join(__dirname, '.env'));
// Băm mật khẩu (scrypt) chạy trong nhóm luồng của Node, mặc định chỉ 4 luồng: nhiều người đăng nhập cùng lúc phải xếp hàng.
// Cho bằng số nhân CPU. Có tác dụng trên Linux; trên Windows phải đặt biến UV_THREADPOOL_SIZE trước khi chạy node.
process.env.UV_THREADPOOL_SIZE ||= String(Math.max(4, require('os').availableParallelism()));

// Khóa mã hoá dữ liệu nhạy cảm (DATA_ENCRYPTION_KEY): chưa có thì tạo và ghi thêm vào .env
if (require('./lib/secretbox').init(path.join(__dirname, '.env')).created) {
  console.log('🔐 Đã tạo khóa mã hoá DATA_ENCRYPTION_KEY trong .env. HÃY SAO LƯU .env: mất khóa là mất số tài khoản khách và khóa Shopee/Resend đã lưu.');
}

const db = require('./lib/db');
const pg = require('./scripts/pg'); // PostgreSQL riêng ở data/pg: tự bật nếu chưa chạy

pg.ensure(process.env.DATABASE_URL)
  .then(() => db.init())
  .then(() => {
    const server = require('./app');
    // Tắt êm: ghi nốt dữ liệu còn chờ xuống PostgreSQL rồi mới thoát
    let stopping = false;
    const stop = async (sig) => {
      if (stopping) return;
      stopping = true;
      console.log(`\nNhận ${sig}, đang ghi nốt dữ liệu và tắt server…`);
      server.close();
      try { await db.close(); } catch (e) { console.error('Lỗi khi đóng PostgreSQL:', e.message); }
      process.exit(0);
    };
    process.on('SIGINT', () => stop('SIGINT'));
    process.on('SIGTERM', () => stop('SIGTERM'));
  })
  .catch((e) => {
    console.error('\nKhông khởi động được: ' + e.message);
    if (/ECONNREFUSED|connect/i.test(e.message)) console.error('→ PostgreSQL chưa chạy? Chạy: npm run db:start   (hoặc docker compose up -d; xem docs/cai-dat.md)');
    process.exit(1);
  });

function loadEnv(file) {
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}
