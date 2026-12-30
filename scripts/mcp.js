// MCP server của LinkDeal (stdio): Claude chạy file này rồi trao đổi qua stdin/stdout, mỗi dòng một thông điệp JSON-RPC.
// File chỉ là cầu nối: mọi việc do app LinkDeal đang chạy thực hiện (lib/mcp.js). Không ghi gì khác ra stdout.
// Biến môi trường: LINKDEAL_TOKEN (mã kết nối), LINKDEAL_URL (mặc định http://localhost:3000)
const readline = require('readline');
const { TOOLS, INSTRUCTIONS } = require('../lib/mcp-tools');
const { version } = require('../package.json');

const URL_BASE = (process.env.LINKDEAL_URL || 'http://localhost:3000').replace(/\/+$/, '');
const VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
const send = (m) => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', ...m }) + '\n');
const text = (s, isError = false) => ({ content: [{ type: 'text', text: s }], isError });
const rpcError = (code, message) => Object.assign(new Error(message), { code });

async function callTool({ name, arguments: args } = {}) {
  if (!TOOLS.some((t) => t.name === name)) throw rpcError(-32602, `Unknown tool: ${name}`);
  let res, data;
  try {
    res = await fetch(`${URL_BASE}/api/mcp/call`, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(120_000),
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.LINKDEAL_TOKEN || ''}` },
      body: JSON.stringify({ name, arguments: args || {} }),
    });
    data = await res.json();
  } catch (e) {
    return text(e.name === 'TimeoutError' ? 'LinkDeal không phản hồi kịp. Thử lại sau.' : `Không kết nối được tới LinkDeal (${URL_BASE}). App có thể đang tắt: hãy bật app rồi thử lại.`, true);
  }
  return res.ok ? text(JSON.stringify(data.data, null, 1)) : text(data.error || `LinkDeal báo lỗi (mã ${res.status}).`, true);
}
const METHODS = {
  initialize: (p) => ({
    protocolVersion: VERSIONS.includes(p?.protocolVersion) ? p.protocolVersion : VERSIONS[0],
    capabilities: { tools: {} }, serverInfo: { name: 'linkdeal', title: 'LinkDeal', version }, instructions: INSTRUCTIONS,
  }),
  ping: () => ({}),
  'tools/list': () => ({
    tools: TOOLS.map(({ write, ...t }) => ({ ...t, annotations: { title: t.title, readOnlyHint: !write, destructiveHint: false, openWorldHint: false } })),
  }),
  'tools/call': callTool,
};

let open = 0, closed = false;
const finish = () => { if (closed && !open) process.exit(0); };
readline.createInterface({ input: process.stdin }).on('line', async (line) => {
  if (!line.trim()) return;
  let m;
  try { m = JSON.parse(line); } catch { return send({ id: null, error: { code: -32700, message: 'Parse error' } }); }
  if (!m || typeof m !== 'object' || Array.isArray(m)) return send({ id: null, error: { code: -32600, message: 'Invalid Request' } });
  if (m.id === undefined || typeof m.method !== 'string') return; // thông báo (notifications/...) không cần trả lời
  open++;
  try {
    if (!Object.hasOwn(METHODS, m.method)) throw rpcError(-32601, `Method not found: ${m.method}`);
    send({ id: m.id, result: await METHODS[m.method](m.params) });
  } catch (e) { send({ id: m.id, error: { code: e.code || -32603, message: e.code ? e.message : 'Internal error' } }); }
  open--;
  finish();
}).on('close', () => { closed = true; finish(); });
