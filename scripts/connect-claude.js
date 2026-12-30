// Thêm LinkDeal vào cấu hình của app Claude trên máy này:  node scripts/connect-claude.js [--url http://localhost:3000] [--remove]
// Hỏi mã kết nối rồi ghi vào claude_desktop_config.json, giữ nguyên các mục khác và lưu bản cũ thành .bak-linkdeal
const fs = require('fs');
const os = require('os');
const path = require('path');
const readline = require('readline');

const args = process.argv.slice(2), remove = args.includes('--remove');
const url = args.includes('--url') ? args[args.indexOf('--url') + 1] : 'http://localhost:3000';
const FILE = 'claude_desktop_config.json';
const die = (msg) => { console.error('✗ ' + msg); process.exit(1); };

// Claude cài từ gói MSIX trên Windows đọc bản riêng trong LocalCache; bản cài thường đọc trong Roaming
function folders() {
  if (process.env.CLAUDE_CONFIG_FOLDER) return [process.env.CLAUDE_CONFIG_FOLDER];
  if (process.platform === 'darwin') return [path.join(os.homedir(), 'Library', 'Application Support', 'Claude')];
  if (process.platform !== 'win32') return [path.join(os.homedir(), '.config', 'Claude')];
  const local = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'), pk = path.join(local, 'Packages');
  const msix = fs.existsSync(pk) ? fs.readdirSync(pk).filter((n) => /^(Claude|AnthropicPBC\.Claude)/i.test(n)).map((n) => path.join(pk, n, 'LocalCache', 'Roaming', 'Claude')) : [];
  return [path.join(process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'), 'Claude'), ...msix];
}
function apply(dir, token) {
  const file = path.join(dir, FILE), old = fs.existsSync(file) ? fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '') : '';
  let conf = {};
  if (old.trim()) try { conf = JSON.parse(old); } catch { die(`File cấu hình Claude đang bị lỗi định dạng, chưa sửa gì: ${file}`); }
  if (!conf || typeof conf !== 'object' || Array.isArray(conf)) die(`File cấu hình Claude không đúng dạng, chưa sửa gì: ${file}`);
  const servers = { ...(conf.mcpServers || {}) };
  if (remove && !servers.linkdeal) return;
  if (remove) delete servers.linkdeal;
  else servers.linkdeal = { command: process.execPath, args: [path.join(__dirname, 'mcp.js')], env: { LINKDEAL_URL: url, LINKDEAL_TOKEN: token } };
  if (old) fs.writeFileSync(file + '.bak-linkdeal', old);
  fs.writeFileSync(file, JSON.stringify({ ...conf, mcpServers: servers }, null, 2) + '\n');
  console.log(`✓ ${remove ? 'Đã gỡ LinkDeal khỏi' : 'Đã ghi'} ${file}`);
}
async function check(token) {
  try {
    const r = await fetch(url.replace(/\/+$/, '') + '/api/mcp/call', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: '{"name":"get_overview"}', signal: AbortSignal.timeout(15_000) });
    if (!r.ok) die((await r.json().catch(() => ({}))).error || `LinkDeal báo lỗi (mã ${r.status}).`);
  } catch { die(`Không kết nối được tới ${url}. Bật app LinkDeal rồi chạy lại lệnh này.`); }
}

(async () => {
  if (!/^https?:\/\/[^\s]+$/.test(url || '')) die('Địa chỉ --url không hợp lệ.');
  const dirs = folders().filter((d) => fs.existsSync(d));
  if (!dirs.length) die('Không tìm thấy app Claude trên máy này. Cài và mở Claude một lần rồi chạy lại.');
  let token = '';
  if (!remove) {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    token = (await new Promise((r) => { rl.question('Dán mã kết nối (bắt đầu bằng ldm_) rồi nhấn Enter: ', r); rl.on('close', () => r('')); })).trim();
    rl.close();
    if (!/^ldm_[\w-]{43}$/.test(token)) die('Mã kết nối không đúng. Tạo mã ở trang quản trị, mục BOT → Claude MCP, rồi copy đầy đủ.');
    await check(token);
  }
  for (const d of dirs) apply(d, token);
  console.log(remove ? 'Khởi động lại app Claude để áp dụng.' : 'Xong. Thoát hẳn app Claude (cả ở khay hệ thống) rồi mở lại, sau đó hỏi: "Tình hình LinkDeal hôm nay thế nào?"');
})();
