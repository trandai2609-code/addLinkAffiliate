// Kết nối Claude (MCP): thực hiện các công cụ trong lib/mcp-tools.js khi Claude trên máy này gọi vào.
//
// - Xác thực bằng mã kết nối riêng, chỉ lưu bản băm trong DB; quản trị thu hồi được bất cứ lúc nào.
// - Chỉ nhận từ chính máy chạy app (127.0.0.1), không nhận qua proxy hay từ trình duyệt.
// - Claude không duyệt được việc: mọi thay đổi đi qua autopilot.propose, cùng danh sách việc, quyền và hạn mức của BOT.
const crypto = require('crypto');
const path = require('path');
const db = require('./db');
const settings = require('./settings');
const bots = require('./bots');
const autopilot = require('./autopilot');
const missions = require('./missions');
const { TOOLS } = require('./mcp-tools');

const cfg = db.section('settings'); // cfg._mcp = { hash, hint, createdAt, lastAt, level }
const NAME = 'Claude (MCP)';
const LEVELS = ['read', 'propose'];
const bad = (msg, status = 400) => Object.assign(new Error(msg), { status });
const hash = (t) => crypto.createHash('sha256').update(t).digest('hex');
const set = (patch) => { cfg._mcp = { ...(cfg._mcp || {}), ...patch }; db.save(); };
const level = () => (LEVELS.includes(cfg._mcp?.level) ? cfg._mcp.level : 'propose');

/* ===================== Mã kết nối (trang quản trị) ===================== */
function view() {
  const c = cfg._mcp || {};
  const port = Number(process.env.PORT || 3000), script = path.join(__dirname, '..', 'scripts', 'connect-claude.js');
  const scheme = process.env.TLS_CERT_FILE ? 'https' : 'http';
  return {
    connected: !!c.hash, hint: c.hint || '', createdAt: c.createdAt || null, lastAt: c.lastAt || null, level: level(),
    command: `node "${script}"` + (port === 3000 && scheme === 'http' ? '' : ` --url ${scheme}://localhost:${port}`),
    tools: TOOLS.map((t) => ({ title: t.title, write: !!t.write })),
  };
}
function createToken() {
  const token = 'ldm_' + crypto.randomBytes(32).toString('base64url');
  set({ hash: hash(token), hint: token.slice(-4), createdAt: Date.now(), lastAt: null, level: level() });
  return { token, ...view() }; // chỉ trả về một lần
}
function revoke() { cfg._mcp = { level: level() }; db.save(); return view(); }
function setLevel(v) { if (!LEVELS.includes(v)) throw bad('Quyền không hợp lệ.'); set({ level: v }); return view(); }

/* ===================== Kiểm tra người gọi ===================== */
function authorize(req) {
  const local = /^(::1|(::ffff:)?127\.\d+\.\d+\.\d+)$/.test(req.socket.remoteAddress || '');
  if (!local || req.headers['x-forwarded-for'] || req.headers.forwarded || req.headers.origin) throw bad('Chỉ kết nối được từ máy đang chạy LinkDeal.', 403);
  const token = /^Bearer (\S+)$/.exec(req.headers.authorization || '')?.[1] || '', want = cfg._mcp?.hash;
  if (!want || !token || !crypto.timingSafeEqual(Buffer.from(hash(token)), Buffer.from(want))) throw bad('Mã kết nối không đúng hoặc đã bị thu hồi. Tạo mã mới ở trang quản trị, mục BOT → Claude MCP.', 401);
  if (Date.now() - (cfg._mcp.lastAt || 0) > 60_000) set({ lastAt: Date.now() });
}

/* ===================== Công cụ ===================== */
const when = (t) => new Date(t).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
const STATUS = { pending: 'chờ duyệt ở trang quản trị (BOT → Điều hành)', done: 'đã làm xong', failed: 'bị lỗi', rejected: 'chủ web từ chối', expired: 'quá hạn duyệt', undone: 'đã hoàn tác' };
const item = (x) => ({ 'việc': x.title, 'trạng thái': STATUS[x.status] || x.status, 'lý do': x.reason || undefined, 'kết quả': x.result || undefined, 'người đề xuất': x.botName || 'BOT', 'lúc': when(x.at) });
const outcome = (r) => ({ 'việc': autopilot.actionsOf(r.made.map((x) => x.id)).map(item), 'không nhận': r.skipped });
const RUN = {
  get_overview: () => {
    const o = autopilot.overview();
    return { 'giờ hiện tại': when(Date.now()), 'tình trạng': o.checks.map((c) => `${c.title}: ${c.detail}`), 'số liệu': bots.reportData(), 'thông báo đang hiện': settings.get('announcement') || '(không có)', 'việc chờ duyệt': o.pending.map(item) };
  },
  get_data: ({ topics }) => {
    if (!Array.isArray(topics) || !topics.length) throw bad('Chọn ít nhất một mục trong topics.');
    return missions.readData(topics.map(String));
  },
  list_missions: () => missions.overview().missions.map((m) => ({
    id: m.id, 'tên': m.name, 'mục tiêu': m.goal, 'số bước': m.steps.length, 'chạy theo lịch': m.enabled,
    'lần gần nhất': m.last ? { 'lúc': when(m.last.at), 'kết luận': m.last.summary, 'thành công': m.last.ok } : null,
  })),
  get_mission: ({ id }) => missions.script(id),
  list_proposals: () => { const o = autopilot.overview(); return { 'chờ duyệt': o.pending.map(item), 'gần đây': o.recent.map(item) }; },
  save_mission_result: async (a) => {
    const r = await missions.saveResult(a.id, a, { botName: NAME });
    return { 'đã lưu': r.name, ...outcome(r) };
  },
  propose_action: (a) => autopilot.locked(async () => outcome(await autopilot.propose([a], { source: 'claude', botName: NAME }))),
};
async function call({ name, arguments: args } = {}) {
  const t = TOOLS.find((x) => x.name === name);
  if (!t) throw bad('Không có công cụ này.', 404);
  if (t.write && level() !== 'propose') throw bad('Chủ web chỉ cho Claude xem số liệu. Muốn đề xuất việc hoặc lưu kết quả, đổi quyền ở trang quản trị, mục BOT → Claude MCP.', 403);
  const data = await RUN[name](args && typeof args === 'object' && !Array.isArray(args) ? args : {});
  if (t.write) console.log(`[MCP] ${t.title}`);
  return { data };
}

module.exports = { view, createToken, revoke, setLevel, authorize, call };
