'use strict';
// PostgreSQL riêng của LinkDeal chạy ngay trên máy (cụm dữ liệu ở data/pg), không cần Docker hay dịch vụ Windows.
//   npm run db:start | db:stop | db:status
// server.js gọi ensure() để tự bật cụm này nếu nó chưa chạy.
// Tìm pg_ctl theo biến PG_BIN, nếu không có thì tìm trong C:\Program Files\PostgreSQL\<bản mới nhất>\bin.
const fs = require('fs');
const path = require('path');
const net = require('net');
const { spawn } = require('child_process');

const ROOT = path.join(__dirname, '..');
const DIR = process.env.PG_DATA_DIR || path.join(ROOT, 'data', 'pg');

function binDir() {
  if (process.env.PG_BIN) return process.env.PG_BIN;
  const base = 'C:\\Program Files\\PostgreSQL';
  try {
    const v = fs.readdirSync(base).filter((d) => /^\d+$/.test(d)).sort((a, b) => b - a);
    for (const d of v) if (fs.existsSync(path.join(base, d, 'bin', 'pg_ctl.exe'))) return path.join(base, d, 'bin');
  } catch {}
  return ''; // dùng pg_ctl trong PATH
}
const pgCtl = () => { const b = binDir(); return b ? path.join(b, process.platform === 'win32' ? 'pg_ctl.exe' : 'pg_ctl') : 'pg_ctl'; };
const exists = () => fs.existsSync(path.join(DIR, 'PG_VERSION'));

// Cổng của cụm: dòng "port = …" cuối cùng trong postgresql.conf
function port() {
  try {
    const m = [...fs.readFileSync(path.join(DIR, 'postgresql.conf'), 'utf8').matchAll(/^\s*port\s*=\s*(\d+)/gm)];
    if (m.length) return Number(m[m.length - 1][1]);
  } catch {}
  return 5432;
}
const listening = (p = port()) => new Promise((res) => {
  const s = net.connect({ host: '127.0.0.1', port: p });
  s.once('connect', () => { s.destroy(); res(true); });
  s.once('error', () => res(false));
  s.setTimeout(1000, () => { s.destroy(); res(false); });
});

// Chạy pg_ctl tách hẳn khỏi tiến trình này (không giữ luồng xuất), chờ nó báo xong
function run(args) {
  return new Promise((res, rej) => {
    const c = spawn(pgCtl(), ['-D', DIR, ...args], { stdio: 'ignore', detached: true, windowsHide: true });
    c.once('error', rej);
    c.once('exit', (code) => (code === 0 ? res() : rej(new Error(`pg_ctl ${args.join(' ')} thoát với mã ${code} (xem ${path.join(DIR, 'server.log')})`))));
  });
}

async function start() {
  if (!exists()) throw new Error(`Chưa có cụm PostgreSQL ở ${DIR} (xem docs/cai-dat.md).`);
  if (await listening()) return false;
  await run(['-l', path.join(DIR, 'server.log'), '-w', '-t', '60', 'start']);
  return true;
}
const stop = () => run(['-m', 'fast', '-w', 'stop']);

// Dùng trong server.js: DATABASE_URL trỏ vào máy này đúng cổng của cụm data/pg mà cụm chưa chạy → bật lên
async function ensure(url) {
  if (!url || !exists()) return;
  let u; try { u = new URL(url); } catch { return; }
  if (!['localhost', '127.0.0.1', '::1', '[::1]'].includes(u.hostname) || Number(u.port || 5432) !== port()) return;
  if (await listening()) return;
  console.log(`PostgreSQL (data/pg, cổng ${port()}) chưa chạy, đang bật…`);
  await start();
}

module.exports = { start, stop, ensure, listening, port, exists, binDir, DIR };

if (require.main === module) {
  const cmd = process.argv[2] || 'status';
  (async () => {
    if (cmd === 'start') console.log((await start()) ? `Đã bật PostgreSQL ở cổng ${port()}.` : `PostgreSQL đã chạy sẵn ở cổng ${port()}.`);
    else if (cmd === 'stop') { if (await listening()) { await stop(); console.log('Đã tắt PostgreSQL.'); } else console.log('PostgreSQL không chạy.'); }
    else console.log(exists() ? `Cụm ${DIR}, cổng ${port()}: ${(await listening()) ? 'đang chạy' : 'đang tắt'}` : `Chưa có cụm ở ${DIR}.`);
  })().catch((e) => { console.error(e.message); process.exit(1); });
}
