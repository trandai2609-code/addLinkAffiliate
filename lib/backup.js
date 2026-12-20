'use strict';
// Sao lưu cơ sở dữ liệu tự động mỗi ngày + sao lưu ngay từ trang quản trị.
// - PostgreSQL: pg_dump định dạng custom (.dump), khôi phục bằng pg_restore (xem docs/cai-dat.md).
// - Chế độ file (chưa có PostgreSQL): chép data/db.json.
// File nằm trong data/backups (đổi bằng BACKUP_DIR), chỉ giữ N bản mới nhất.
// Lưu ý: số tài khoản khách và khóa Shopee/Resend trong bản sao lưu vẫn được mã hoá; muốn đọc lại cần .env
// (DATA_ENCRYPTION_KEY) đúng lúc sao lưu. Hãy chép bản sao lưu + .env sang nơi khác (ổ ngoài, Google Drive…).
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const db = require('./db');
const settings = require('./settings');

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
const DIR = process.env.BACKUP_DIR || path.join(DATA_DIR, 'backups');
const NAME = /^linkdeal-\d{8}-\d{6}\.(dump|json)$/;
const VN = 7 * 3600 * 1000;
const store = db.section('settings'); // trạng thái lần sao lưu gần nhất: store._backup

const vnStamp = (t = Date.now()) => new Date(t + VN).toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15); // YYYYMMDD-HHMMSS
const vnDay = (t) => new Date(t + VN).toISOString().slice(0, 10);
const vnHour = (t = Date.now()) => new Date(t + VN).getUTCHours();

function list() {
  let names = [];
  try { names = fs.readdirSync(DIR).filter((n) => NAME.test(n)); } catch {}
  return names.map((name) => {
    const st = fs.statSync(path.join(DIR, name));
    return { name, size: st.size, at: st.mtimeMs };
  }).sort((a, b) => b.name.localeCompare(a.name));
}

function status() {
  return {
    dir: DIR, storage: db.storage(), items: list(), last: store._backup || null,
    enabled: !!settings.get('backupEnabled'), hour: settings.get('backupHour'), keep: settings.get('backupKeep'),
  };
}

// pg_dump cùng thư mục với pg_ctl của PostgreSQL đã cài (scripts/pg.js), không thì tìm trong PATH
function pgDumpPath() {
  const dir = require('../scripts/pg').binDir();
  return dir ? path.join(dir, process.platform === 'win32' ? 'pg_dump.exe' : 'pg_dump') : 'pg_dump';
}

function dumpPostgres(file) {
  return new Promise((resolve, reject) => {
    const u = new URL(process.env.DATABASE_URL);
    const env = { ...process.env, PGPASSWORD: decodeURIComponent(u.password || '') };
    if (process.env.PGSSL === '1') env.PGSSLMODE = 'require';
    u.password = ''; // không đưa mật khẩu vào dòng lệnh (tiến trình khác trên máy đọc được)
    const c = spawn(pgDumpPath(), ['--format=custom', '--no-owner', '--no-privileges', `--file=${file}`, `--dbname=${u.toString()}`],
      { env, windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
    let err = '';
    c.stderr.on('data', (d) => { if (err.length < 2000) err += d; });
    const timer = setTimeout(() => c.kill(), 10 * 60 * 1000);
    c.once('error', (e) => { clearTimeout(timer); reject(new Error(e.code === 'ENOENT' ? 'Không tìm thấy pg_dump. Đặt PG_BIN trong .env trỏ tới thư mục bin của PostgreSQL.' : e.message)); });
    c.once('exit', (code) => {
      clearTimeout(timer);
      if (code === 0) resolve();
      else reject(new Error(`pg_dump lỗi (mã ${code}): ${err.trim().split('\n').pop() || 'không rõ'}`));
    });
  });
}

// Xóa bản cũ, chỉ giữ `keep` bản mới nhất
function prune(keep) {
  const items = list();
  for (const it of items.slice(Math.max(1, keep))) {
    try { fs.unlinkSync(path.join(DIR, it.name)); } catch {}
  }
}

let running = null;
function run(reason = 'manual') {
  if (running) return running;
  running = (async () => {
    const started = Date.now();
    const pg = db.storage() === 'postgres';
    const name = `linkdeal-${vnStamp(started)}.${pg ? 'dump' : 'json'}`;
    const file = path.join(DIR, name), tmp = file + '.tmp';
    store._backup = { ...(store._backup || {}), lastAttemptAt: started };
    try {
      fs.mkdirSync(DIR, { recursive: true });
      await db.flush(); // ghi nốt thay đổi đang chờ trước khi chụp
      if (pg) await dumpPostgres(tmp);
      else fs.copyFileSync(path.join(DATA_DIR, 'db.json'), tmp);
      fs.renameSync(tmp, file);
      const size = fs.statSync(file).size;
      prune(Number(settings.get('backupKeep')) || 14);
      store._backup = { lastAt: Date.now(), lastName: name, lastSize: size, lastReason: reason, lastAttemptAt: started, ms: Date.now() - started };
      db.save();
      console.log(`💾 Đã sao lưu DB: ${name} (${Math.round(size / 1024)} KB, ${reason === 'auto' ? 'tự động' : 'bấm tay'})`);
      return { ok: true, name, size };
    } catch (e) {
      try { fs.unlinkSync(tmp); } catch {}
      store._backup = { ...(store._backup || {}), lastAttemptAt: started, lastError: e.message, lastErrorAt: Date.now() };
      db.save();
      console.error('Sao lưu DB thất bại:', e.message);
      throw Object.assign(new Error('Sao lưu thất bại: ' + e.message), { status: 500, expose: true });
    } finally { running = null; }
  })();
  return running;
}

// Đường dẫn file để tải về (chỉ tên hợp lệ, nằm trong thư mục sao lưu)
function filePath(name) {
  name = String(name || '');
  if (!NAME.test(name)) return null;
  const f = path.join(DIR, name);
  return fs.existsSync(f) ? f : null;
}

// Hẹn giờ: kiểm tra mỗi 10 phút; tới giờ đã chọn mà hôm nay (giờ VN) chưa có bản nào thì sao lưu.
// Lỗi thì 1 giờ sau mới thử lại.
function due(now = Date.now()) {
  if (!settings.get('backupEnabled')) return false;
  if (vnHour(now) < Number(settings.get('backupHour'))) return false;
  const b = store._backup || {};
  if (b.lastAt && vnDay(b.lastAt) === vnDay(now)) return false;
  if (b.lastAttemptAt && now - b.lastAttemptAt < 3600 * 1000) return false;
  return true;
}
function start() {
  const tick = () => { if (due()) run('auto').catch(() => {}); };
  setTimeout(tick, 60 * 1000).unref();
  setInterval(tick, 10 * 60 * 1000).unref();
}

module.exports = { run, list, status, filePath, start, due, DIR };
