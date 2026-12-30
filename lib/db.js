// Lưu trữ bằng PostgreSQL.
//
// Cách hoạt động:
// - Khi khởi động (init), tạo bảng nếu chưa có rồi đọc toàn bộ dữ liệu vào bộ nhớ để các hàm đọc trả lời ngay.
// - Mọi thay đổi được đánh dấu theo từng phần (vd lịch sử link của 1 số điện thoại) và ghi xuống PostgreSQL
//   trong MỘT transaction, gộp các thay đổi gần nhau (200ms). Mất kết nối thì giữ lại và tự thử lại sau 5 giây.
// - Chỉ chạy MỘT tiến trình server trên một database (bộ nhớ là bản làm việc, PostgreSQL là nơi lưu chính).
//
// Kết nối: DATABASE_URL trong .env, ví dụ postgres://linkdeal:matkhau@localhost:5432/linkdeal
// Lần đầu chạy với database trống mà còn file data/db.json (phiên bản cũ) thì tự chuyển dữ liệu sang.
//
// Chưa đặt DATABASE_URL: chế độ DỰ PHÒNG, lưu tạm vào file data/db.json (chỉ để chạy thử).
// Khi đặt DATABASE_URL, dữ liệu trong file được tự chuyển sang PostgreSQL ở lần chạy đầu.
const fs = require('fs');
const path = require('path');
const { Pool, types } = require('pg');

types.setTypeParser(20, (v) => Number(v)); // bigint -> number (tiền VND, mốc thời gian ms)

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
const LEGACY_FILE = path.join(DATA_DIR, 'db.json');
const MAX_LINKS_PER_USER = 1000;
const MAX_FAVORITES = 500;

let pool = null;
let mode = 'none'; // 'postgres' | 'file'
let db = { users: {}, sessions: {}, links: {}, favorites: {}, settings: {}, admin: { sessions: [] }, orders: {}, payments: {}, vouchers: {}, voucherClaims: {}, bots: {}, botRuns: {}, botActions: {}, missions: {} };

/* ===================== Lược đồ ===================== */
// Mốc thời gian lưu dạng bigint (mili giây, giống Date.now()) để khớp với code; tiền lưu bigint (đồng).
const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  phone               text PRIMARY KEY,
  email               text UNIQUE,
  code                text UNIQUE,
  password_hash       text,
  created_at          bigint,
  last_login_at       bigint,
  password_changed_at bigint,
  phone_changed_at    bigint,
  disabled            boolean NOT NULL DEFAULT false,
  disabled_at         bigint,
  note                text NOT NULL DEFAULT '',
  extra               jsonb NOT NULL DEFAULT '{}'
);
CREATE TABLE IF NOT EXISTS sessions (
  phone       text NOT NULL REFERENCES users(phone) ON DELETE CASCADE ON UPDATE CASCADE,
  id          text NOT NULL,
  token_hash  text NOT NULL,
  created_at  bigint NOT NULL,
  last_seen   bigint,
  expires_at  bigint NOT NULL,
  device      text,
  PRIMARY KEY (phone, id)
);
CREATE TABLE IF NOT EXISTS links (
  id           text PRIMARY KEY,
  phone        text NOT NULL REFERENCES users(phone) ON DELETE CASCADE ON UPDATE CASCADE,
  short_link   text NOT NULL,
  product_link text,
  product_id   text,
  name         text,
  price        bigint,
  discount     integer,
  cashback     bigint,
  image        text,
  sub_id       text,
  created_at   bigint NOT NULL,
  extra        jsonb NOT NULL DEFAULT '{}'
);
CREATE INDEX IF NOT EXISTS links_phone_created ON links (phone, created_at DESC);
CREATE TABLE IF NOT EXISTS favorites (
  phone        text NOT NULL REFERENCES users(phone) ON DELETE CASCADE ON UPDATE CASCADE,
  id           text NOT NULL,
  name         text,
  price        bigint,
  price_max    bigint,
  discount     integer,
  cashback     bigint,
  sales        bigint,
  rating       real,
  shop         text,
  image        text,
  product_link text,
  saved_at     bigint NOT NULL,
  extra        jsonb NOT NULL DEFAULT '{}',
  PRIMARY KEY (phone, id)
);
CREATE TABLE IF NOT EXISTS orders (
  id            text PRIMARY KEY,
  order_id      text NOT NULL,
  item_id       text,
  name          text,
  sub_id        text,
  phone         text,
  status        text NOT NULL,
  purchase_time bigint NOT NULL,
  order_value   bigint NOT NULL DEFAULT 0,
  commission    bigint NOT NULL DEFAULT 0,
  cashback      bigint NOT NULL DEFAULT 0,
  payout        text NOT NULL DEFAULT 'unpaid',
  paid_at       bigint,
  source        text,
  imported_at   bigint
);
CREATE INDEX IF NOT EXISTS orders_purchase_time ON orders (purchase_time DESC);
CREATE INDEX IF NOT EXISTS orders_phone ON orders (phone);
-- Sổ chi trả hoàn tiền: mỗi lần chuyển tiền cho khách (trả đủ hoặc một phần); hủy thì ghi voided_at, không xóa
CREATE TABLE IF NOT EXISTS payments (
  id          text PRIMARY KEY,
  phone       text NOT NULL,
  amount      bigint NOT NULL,
  paid_at     bigint NOT NULL,
  method      text,
  ref         text,
  note        text,
  created_at  bigint NOT NULL,
  voided_at   bigint,
  void_reason text,
  source      text
);
ALTER TABLE payments ADD COLUMN IF NOT EXISTS source text;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS order_id text;
CREATE INDEX IF NOT EXISTS payments_phone ON payments (phone);
-- Mã khuyến mãi Shopee; dòng hết hạn (expires_at) bị xóa tự động (lib/vouchers.js)
CREATE TABLE IF NOT EXISTS vouchers (
  id             text PRIMARY KEY,
  code           text NOT NULL,
  type           text NOT NULL,
  discount_value bigint NOT NULL DEFAULT 0,
  max_discount   bigint NOT NULL DEFAULT 0,
  min_spend      bigint NOT NULL DEFAULT 0,
  scope          text,
  note           text,
  link           text,
  start_at       bigint,
  expires_at     bigint NOT NULL,
  hot            boolean NOT NULL DEFAULT false,
  hidden         boolean NOT NULL DEFAULT false,
  created_at     bigint NOT NULL,
  updated_at     bigint
);
ALTER TABLE vouchers ADD COLUMN IF NOT EXISTS max_uses bigint;
-- Lượt lấy mã: mỗi khách (users.code, không phải số điện thoại) tối đa 1 lượt mỗi mã; xóa cùng với mã
CREATE TABLE IF NOT EXISTS voucher_claims (
  voucher_id text NOT NULL,
  user_code  text NOT NULL,
  claimed_at bigint NOT NULL,
  PRIMARY KEY (voucher_id, user_code)
);
-- BOT: kết nối AI (api_key đã mã hoá) và nhật ký các lần chạy (giữ 200 lần gần nhất)
CREATE TABLE IF NOT EXISTS bots (
  id         text PRIMARY KEY,
  name       text NOT NULL,
  provider   text NOT NULL,
  model      text NOT NULL,
  api_key    text NOT NULL,
  enabled    boolean NOT NULL DEFAULT true,
  created_at bigint NOT NULL,
  updated_at bigint
);
CREATE TABLE IF NOT EXISTS bot_runs (
  id         text PRIMARY KEY,
  task       text NOT NULL,
  bot_name   text,
  provider   text,
  model      text,
  auto       boolean NOT NULL DEFAULT false,
  ok         boolean NOT NULL DEFAULT false,
  input      text,
  output     text,
  tokens_in  bigint,
  tokens_out bigint,
  ms         bigint,
  run_at     bigint NOT NULL
);
-- Việc BOT đề xuất / đã làm khi tự điều hành (params, undo_data: chuỗi JSON)
ALTER TABLE bot_runs ADD COLUMN IF NOT EXISTS mission_id text;
-- Nhiệm vụ: kịch bản, lịch, AI/model và kết quả lần gần nhất nằm trong extra
CREATE TABLE IF NOT EXISTS missions (
  id         text PRIMARY KEY,
  key        text,
  name       text NOT NULL,
  enabled    boolean NOT NULL DEFAULT false,
  created_at bigint NOT NULL,
  updated_at bigint NOT NULL,
  extra      jsonb NOT NULL DEFAULT '{}'
);
CREATE TABLE IF NOT EXISTS bot_actions (
  id        text PRIMARY KEY,
  action    text NOT NULL,
  title     text,
  params    text,
  reason    text,
  source    text,
  bot_name  text,
  status    text NOT NULL,
  mode      text,
  result    text,
  undo_data text,
  at        bigint NOT NULL,
  done_at   bigint
);
CREATE TABLE IF NOT EXISTS settings (
  key   text PRIMARY KEY,
  value jsonb
);
CREATE TABLE IF NOT EXISTS admin_account (
  id                  integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  password_hash       text,
  password_changed_at bigint,
  last_login_at       bigint
);
-- Xác thực 2 bước (TOTP): khóa được mã hoá, mã dự phòng chỉ lưu hash
ALTER TABLE admin_account ADD COLUMN IF NOT EXISTS totp_secret text;
ALTER TABLE admin_account ADD COLUMN IF NOT EXISTS totp_at bigint;
ALTER TABLE admin_account ADD COLUMN IF NOT EXISTS totp_last bigint;
ALTER TABLE admin_account ADD COLUMN IF NOT EXISTS recovery_codes text;
CREATE TABLE IF NOT EXISTS admin_sessions (
  token_hash  text PRIMARY KEY,
  created_at  bigint NOT NULL,
  expires_at  bigint NOT NULL,
  ua          text
);
`;

/* ===================== Ánh xạ JS <-> cột SQL ===================== */
// cols: field JS -> cột. Field không có cột riêng gom vào cột jsonb "extra" (nếu bảng có).
const T = {
  users: { pk: ['phone'], extra: true, cols: { phone: 'phone', email: 'email', code: 'code', passwordHash: 'password_hash', createdAt: 'created_at', lastLoginAt: 'last_login_at', passwordChangedAt: 'password_changed_at', phoneChangedAt: 'phone_changed_at', disabled: 'disabled', disabledAt: 'disabled_at', note: 'note' } },
  sessions: { pk: ['phone', 'id'], cols: { phone: 'phone', id: 'id', tokenHash: 'token_hash', createdAt: 'created_at', lastSeen: 'last_seen', expiresAt: 'expires_at', device: 'device' } },
  links: { pk: ['id'], extra: true, cols: { id: 'id', phone: 'phone', shortLink: 'short_link', productLink: 'product_link', productId: 'product_id', name: 'name', price: 'price', discount: 'discount', cashback: 'cashback', image: 'image', subId: 'sub_id', createdAt: 'created_at' } },
  favorites: { pk: ['phone', 'id'], extra: true, cols: { phone: 'phone', id: 'id', name: 'name', price: 'price', priceMax: 'price_max', discount: 'discount', cashback: 'cashback', sales: 'sales', rating: 'rating', shop: 'shop', image: 'image', productLink: 'product_link', savedAt: 'saved_at' } },
  orders: { pk: ['id'], cols: { id: 'id', orderId: 'order_id', itemId: 'item_id', name: 'name', subId: 'sub_id', phone: 'phone', status: 'status', purchaseTime: 'purchase_time', orderValue: 'order_value', commission: 'commission', cashback: 'cashback', payout: 'payout', paidAt: 'paid_at', source: 'source', importedAt: 'imported_at' } },
  payments: { pk: ['id'], cols: { id: 'id', phone: 'phone', amount: 'amount', paidAt: 'paid_at', method: 'method', ref: 'ref', note: 'note', createdAt: 'created_at', voidedAt: 'voided_at', voidReason: 'void_reason', source: 'source', orderId: 'order_id' } },
  vouchers: { pk: ['id'], cols: { id: 'id', code: 'code', type: 'type', value: 'discount_value', maxDiscount: 'max_discount', minSpend: 'min_spend', scope: 'scope', note: 'note', link: 'link', startAt: 'start_at', expiresAt: 'expires_at', hot: 'hot', hidden: 'hidden', createdAt: 'created_at', updatedAt: 'updated_at', maxUses: 'max_uses' } },
  voucher_claims: { pk: ['voucherId', 'userCode'], cols: { voucherId: 'voucher_id', userCode: 'user_code', at: 'claimed_at' } },
  bots: { pk: ['id'], cols: { id: 'id', name: 'name', provider: 'provider', model: 'model', key: 'api_key', enabled: 'enabled', createdAt: 'created_at', updatedAt: 'updated_at' } },
  bot_runs: { pk: ['id'], cols: { id: 'id', task: 'task', botName: 'bot_name', provider: 'provider', model: 'model', auto: 'auto', ok: 'ok', input: 'input', output: 'output', tokensIn: 'tokens_in', tokensOut: 'tokens_out', ms: 'ms', at: 'run_at', missionId: 'mission_id' } },
  missions: { pk: ['id'], extra: true, cols: { id: 'id', key: 'key', name: 'name', enabled: 'enabled', createdAt: 'created_at', updatedAt: 'updated_at' } },
  bot_actions: { pk: ['id'], cols: { id: 'id', action: 'action', title: 'title', params: 'params', reason: 'reason', source: 'source', botName: 'bot_name', status: 'status', mode: 'mode', result: 'result', undo: 'undo_data', at: 'at', doneAt: 'done_at' } },
  settings: { pk: ['key'], cols: { key: 'key', value: 'value' } },
  admin_account: { pk: ['id'], cols: { id: 'id', passwordHash: 'password_hash', passwordChangedAt: 'password_changed_at', lastLoginAt: 'last_login_at', totpSecret: 'totp_secret', totpAt: 'totp_at', totpLast: 'totp_last', recoveryCodes: 'recovery_codes' } },
  admin_sessions: { pk: ['tokenHash'], cols: { tokenHash: 'token_hash', createdAt: 'created_at', expiresAt: 'expires_at', ua: 'ua' } },
};
const NUMERIC = new Set(['price', 'discount', 'cashback', 'price_max', 'sales', 'rating', 'order_value', 'commission', 'amount']);
const INTEGER = new Set(['discount']);

function toRow(table, obj) {
  const t = T[table];
  const row = {};
  for (const [k, c] of Object.entries(t.cols)) {
    let v = obj[k];
    if (v === undefined) v = null;
    if (NUMERIC.has(c) && v != null) v = Number(v) || 0;
    if (INTEGER.has(c) && v != null) v = Math.round(v);
    row[c] = v;
  }
  if (table === 'users') { row.disabled = !!row.disabled; row.note ??= ''; }
  if (table === 'settings') row.value = JSON.stringify(row.value);
  if (t.extra) {
    const extra = {};
    for (const k of Object.keys(obj).sort()) if (!t.cols[k] && obj[k] !== undefined) extra[k] = obj[k];
    row.extra = JSON.stringify(extra);
  }
  return row;
}
function fromRow(table, row) {
  const t = T[table];
  const obj = {};
  for (const [k, c] of Object.entries(t.cols)) if (row[c] !== null && row[c] !== undefined) obj[k] = row[c];
  if (t.extra && row.extra) Object.assign(obj, row.extra);
  return obj;
}
const SEP = '\u0001';
const pkOf = (table, row) => T[table].pk.map((k) => row[T[table].cols[k]]).join(SEP);

/* ===================== Theo dõi thay đổi ===================== */
// snap[table]: Map(khóa chính -> JSON của dòng đã ghi); owner[kind]: Map(phone -> Set(khóa chính))
const snap = Object.fromEntries(Object.keys(T).map((k) => [k, new Map()]));
const owner = { sessions: new Map(), links: new Map(), favorites: new Map() };
const dirty = new Set(); // 'users:<phone>', 'sessions:<phone>', 'links:<phone>', 'favorites:<phone>', 'sections'
const renames = [];      // [số cũ, số mới] chờ ghi
let timer = null;
let flushing = Promise.resolve();
let lastError = null;

function mark(...keys) {
  for (const k of keys) dirty.add(k);
  clearTimeout(timer);
  timer = setTimeout(() => flush().catch(() => {}), 200);
}
// Gọi sau khi sửa trực tiếp các phần settings / admin / orders (lấy bằng section())
function save() { mark('sections'); }

function rowsOf(kind, phone) {
  if (kind === 'users') return db.users[phone] ? [toRow('users', db.users[phone])] : [];
  const list = kind === 'sessions' ? (Array.isArray(db.sessions[phone]) ? db.sessions[phone] : []) : db[kind][phone] || [];
  return list.map((x) => toRow(kind, { ...x, phone }));
}
function sectionRows() {
  const adm = db.admin;
  return {
    settings: Object.entries(db.settings).map(([key, value]) => toRow('settings', { key, value })),
    admin_account: adm.passwordHash ? [toRow('admin_account', { id: 1, ...adm })] : [],
    admin_sessions: (adm.sessions || []).map((s) => toRow('admin_sessions', s)),
    orders: Object.values(db.orders).map((o) => toRow('orders', o)),
    payments: Object.values(db.payments).map((x) => toRow('payments', x)),
    vouchers: Object.values(db.vouchers).map((x) => toRow('vouchers', x)),
    voucher_claims: Object.values(db.voucherClaims).map((x) => toRow('voucher_claims', x)),
    bots: Object.values(db.bots).map((x) => toRow('bots', x)),
    bot_runs: Object.values(db.botRuns).map((x) => toRow('bot_runs', x)),
    bot_actions: Object.values(db.botActions).map((x) => toRow('bot_actions', x)),
    missions: Object.values(db.missions).map((x) => toRow('missions', x)),
  };
}
// So các dòng hiện tại với bản đã ghi -> danh sách cần upsert / xóa
function diff(table, rows, scopePks) {
  const ups = [], dels = [], seen = new Set();
  for (const r of rows) {
    const pk = pkOf(table, r);
    seen.add(pk);
    const s = JSON.stringify(r);
    if (snap[table].get(pk) !== s) ups.push({ pk, row: r, s });
  }
  for (const pk of scopePks) if (!seen.has(pk)) dels.push(pk);
  return { ups, dels };
}

async function upsert(client, table, row) {
  const cols = Object.keys(row);
  const pkCols = T[table].pk.map((k) => T[table].cols[k]);
  const set = cols.filter((c) => !pkCols.includes(c)).map((c) => `${c} = EXCLUDED.${c}`).join(', ');
  await client.query(
    `INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map((_, i) => '$' + (i + 1)).join(', ')})
     ON CONFLICT (${pkCols.join(', ')}) DO ${set ? 'UPDATE SET ' + set : 'NOTHING'}`,
    cols.map((c) => row[c]),
  );
}
async function remove(client, table, pk) {
  const pkCols = T[table].pk.map((k) => T[table].cols[k]);
  await client.query(`DELETE FROM ${table} WHERE ${pkCols.map((c, i) => `${c} = $${i + 1}`).join(' AND ')}`, pk.split(SEP));
}

// Sau khi đổi số trong DB (ON UPDATE CASCADE chuyển luôn phiên/link/yêu thích), đổi khóa trong bản đã ghi
function rekey(oldPhone, newPhone) {
  const move = (table, pk, newPk) => {
    const s = snap[table].get(pk);
    if (s == null) return;
    const row = JSON.parse(s); row.phone = newPhone;
    snap[table].delete(pk); snap[table].set(newPk, JSON.stringify(row));
  };
  move('users', oldPhone, newPhone);
  for (const kind of ['sessions', 'links', 'favorites']) {
    const set = owner[kind].get(oldPhone);
    if (!set) continue;
    const next = new Set(owner[kind].get(newPhone) || []);
    for (const pk of set) {
      const newPk = kind === 'links' ? pk : newPhone + SEP + pk.split(SEP)[1];
      move(kind, pk, newPk); next.add(newPk);
    }
    owner[kind].delete(oldPhone); owner[kind].set(newPhone, next);
  }
}

// Ghi mọi thay đổi đang chờ xuống PostgreSQL. Các lần gọi chạy nối tiếp, không chồng nhau.
function flush() {
  flushing = flushing.then(doFlush, doFlush);
  return flushing;
}
async function doFlush() {
  clearTimeout(timer);
  if (mode === 'file') return writeFile();
  if (!pool || (!dirty.size && !renames.length)) return;
  // 1) Đổi số điện thoại trước (một câu UPDATE, bảng con tự đổi theo)
  while (renames.length) {
    const [o, n] = renames[0];
    try { await pool.query('UPDATE users SET phone = $2 WHERE phone = $1', [o, n]); }
    catch (e) { throw retry([], e); }
    renames.shift();
    rekey(o, n);
  }
  // 2) Gom thay đổi theo bảng
  const keys = [...dirty];
  dirty.clear();
  const plan = Object.fromEntries(Object.keys(T).map((k) => [k, { ups: [], dels: [] }]));
  const ownerUpdates = [];
  for (const key of keys) {
    if (key === 'sections') {
      for (const [table, rows] of Object.entries(sectionRows())) {
        const d = diff(table, rows, [...snap[table].keys()]);
        plan[table].ups.push(...d.ups); plan[table].dels.push(...d.dels);
      }
      continue;
    }
    const i = key.indexOf(':');
    const kind = key.slice(0, i), phone = key.slice(i + 1);
    const rows = rowsOf(kind, phone);
    const scope = kind === 'users' ? (snap.users.has(phone) ? [phone] : []) : [...(owner[kind].get(phone) || [])];
    const d = diff(kind, rows, scope);
    plan[kind].ups.push(...d.ups); plan[kind].dels.push(...d.dels);
    if (kind !== 'users') ownerUpdates.push([kind, phone, new Set(rows.map((r) => pkOf(kind, r)))]);
  }
  // Bảng cha (users) ghi trước bảng con; khi xóa thì ngược lại
  const order = ['settings', 'admin_account', 'admin_sessions', 'users', 'sessions', 'links', 'favorites', 'orders', 'payments', 'vouchers', 'voucher_claims', 'bots', 'bot_runs', 'bot_actions', 'missions'];
  const total = order.reduce((n, t) => n + plan[t].ups.length + plan[t].dels.length, 0);
  if (total) {
    let client;
    try {
      client = await pool.connect();
      await client.query('BEGIN');
      for (const t of [...order].reverse()) for (const pk of plan[t].dels) await remove(client, t, pk);
      for (const t of order) for (const u of plan[t].ups) await upsert(client, t, u.row);
      await client.query('COMMIT');
    } catch (e) {
      if (client) await client.query('ROLLBACK').catch(() => {});
      throw retry(keys, e);
    } finally {
      client?.release();
    }
    for (const t of order) {
      for (const pk of plan[t].dels) snap[t].delete(pk);
      for (const u of plan[t].ups) snap[t].set(u.pk, u.s);
    }
  }
  for (const [k, p, s] of ownerUpdates) { if (s.size) owner[k].set(p, s); else owner[k].delete(p); }
  if (lastError) { console.log('PostgreSQL: đã ghi bù dữ liệu thành công.'); lastError = null; }
}
function retry(keys, e) {
  for (const k of keys) dirty.add(k);
  if (!lastError || Date.now() - lastError > 60_000) console.error('PostgreSQL: chưa ghi được, sẽ thử lại sau 5 giây –', e.message);
  lastError = Date.now();
  clearTimeout(timer);
  timer = setTimeout(() => flush().catch(() => {}), 5000);
  return e;
}

/* ===================== Chế độ dự phòng: file JSON ===================== */
function loadFile() {
  if (!fs.existsSync(LEGACY_FILE)) return;
  let old;
  try { old = JSON.parse(fs.readFileSync(LEGACY_FILE, 'utf8')); } catch (e) { throw new Error('Không đọc được data/db.json: ' + e.message); }
  for (const k of ['users', 'links', 'favorites', 'sessions']) if (old[k] && typeof old[k] === 'object') db[k] = old[k];
  const { randomUUID } = require('crypto');
  for (const list of Object.values(db.links)) for (const l of list) l.id ||= randomUUID();
  const fill = (target, src) => { for (const k of Object.keys(target)) delete target[k]; Object.assign(target, src || {}); };
  fill(db.settings, old.settings);
  fill(db.admin, old.admin);
  if (!Array.isArray(db.admin.sessions)) db.admin.sessions = [];
  fill(db.orders, old.orders);
  fill(db.payments, old.payments);
  fill(db.vouchers, old.vouchers);
  fill(db.voucherClaims, old.voucherClaims);
  fill(db.bots, old.bots);
  fill(db.botRuns, old.botRuns);
  fill(db.botActions, old.botActions);
  fill(db.missions, old.missions);
}
function writeFile() {
  if (!dirty.size && !renames.length) return;
  dirty.clear(); renames.length = 0;
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = LEGACY_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db));
  fs.renameSync(tmp, LEGACY_FILE); // ghi qua file tạm để không hỏng dữ liệu nếu tắt giữa chừng
}

/* ===================== Khởi động / tắt ===================== */
async function init() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    mode = 'file';
    loadFile();
    console.warn('⚠ Chưa đặt DATABASE_URL: đang lưu tạm vào data/db.json. Cài PostgreSQL rồi đặt DATABASE_URL trong .env (xem docs/cai-dat.md).');
    return;
  }
  mode = 'postgres';
  pool = new Pool({ connectionString: url, max: 5, ssl: process.env.PGSSL === '1' ? { rejectUnauthorized: false } : undefined });
  pool.on('error', (e) => console.error('PostgreSQL:', e.message));
  await pool.query(SCHEMA);
  await load();
  const empty = !Object.keys(db.users).length && !Object.keys(db.settings).length && !db.admin.passwordHash;
  if (empty && fs.existsSync(LEGACY_FILE)) await migrateLegacy();
}

async function load() {
  const q = async (sql) => (await pool.query(sql)).rows;
  for (const m of Object.values(snap)) m.clear();
  for (const m of Object.values(owner)) m.clear();
  // Giữ nguyên các object section (module khác đã giữ tham chiếu), chỉ thay nội dung
  const fresh = { users: {}, sessions: {}, links: {}, favorites: {} };
  for (const r of await q('SELECT * FROM users')) {
    const u = fromRow('users', r);
    fresh.users[u.phone] = u;
    snap.users.set(u.phone, JSON.stringify(toRow('users', u)));
  }
  for (const [kind, sql] of [
    ['sessions', 'SELECT * FROM sessions ORDER BY created_at'],
    ['links', 'SELECT * FROM links ORDER BY created_at DESC'],
    ['favorites', 'SELECT * FROM favorites ORDER BY saved_at DESC'],
  ]) {
    for (const r of await q(sql)) {
      const { phone, ...item } = fromRow(kind, r);
      (fresh[kind][phone] ||= []).push(item);
      const pk = pkOf(kind, r);
      snap[kind].set(pk, JSON.stringify(toRow(kind, { ...item, phone })));
      if (!owner[kind].has(phone)) owner[kind].set(phone, new Set());
      owner[kind].get(phone).add(pk);
    }
  }
  Object.assign(db, fresh);
  const fill = (target, src) => { for (const k of Object.keys(target)) delete target[k]; Object.assign(target, src); };
  const settings = {};
  for (const r of await q('SELECT * FROM settings')) {
    settings[r.key] = r.value;
    snap.settings.set(r.key, JSON.stringify(toRow('settings', { key: r.key, value: r.value })));
  }
  fill(db.settings, settings);
  const admin = { sessions: [] };
  const [acc] = await q('SELECT * FROM admin_account');
  if (acc) {
    const { id, ...a } = fromRow('admin_account', acc);
    Object.assign(admin, a);
    snap.admin_account.set(String(id), JSON.stringify(toRow('admin_account', { id, ...a })));
  }
  for (const r of await q('SELECT * FROM admin_sessions ORDER BY created_at')) {
    const s = fromRow('admin_sessions', r);
    admin.sessions.push(s);
    snap.admin_sessions.set(s.tokenHash, JSON.stringify(toRow('admin_sessions', s)));
  }
  fill(db.admin, admin);
  const orders = {};
  for (const r of await q('SELECT * FROM orders')) {
    const o = fromRow('orders', r);
    orders[o.id] = o;
    snap.orders.set(o.id, JSON.stringify(toRow('orders', o)));
  }
  fill(db.orders, orders);
  const payments = {};
  for (const r of await q('SELECT * FROM payments')) {
    const x = fromRow('payments', r);
    payments[x.id] = x;
    snap.payments.set(x.id, JSON.stringify(toRow('payments', x)));
  }
  fill(db.payments, payments);
  const vouchers = {};
  for (const r of await q('SELECT * FROM vouchers')) {
    const x = fromRow('vouchers', r);
    vouchers[x.id] = x;
    snap.vouchers.set(x.id, JSON.stringify(toRow('vouchers', x)));
  }
  fill(db.vouchers, vouchers);
  const claims = {};
  for (const r of await q('SELECT * FROM voucher_claims')) {
    const x = fromRow('voucher_claims', r);
    claims[x.voucherId + SEP + x.userCode] = x;
    snap.voucher_claims.set(pkOf('voucher_claims', r), JSON.stringify(toRow('voucher_claims', x)));
  }
  fill(db.voucherClaims, claims);
  for (const [table, target] of [['bots', db.bots], ['bot_runs', db.botRuns], ['bot_actions', db.botActions], ['missions', db.missions]]) {
    const rows = {};
    for (const r of await q(`SELECT * FROM ${table}`)) {
      const x = fromRow(table, r);
      rows[x.id] = x;
      snap[table].set(x.id, JSON.stringify(toRow(table, x)));
    }
    fill(target, rows);
  }
}

// Chuyển dữ liệu từ data/db.json (phiên bản trước) sang PostgreSQL; file cũ đổi tên thành db.json.migrated
async function migrateLegacy() {
  let old;
  try { old = JSON.parse(fs.readFileSync(LEGACY_FILE, 'utf8')); } catch (e) { console.error('Không đọc được data/db.json cũ:', e.message); return; }
  const { randomUUID } = require('crypto');
  for (const k of ['users', 'links', 'favorites']) if (old[k] && typeof old[k] === 'object') db[k] = old[k];
  for (const [p, list] of Object.entries(old.sessions || {})) if (Array.isArray(list)) db.sessions[p] = list;
  for (const list of Object.values(db.links)) for (const l of list) l.id ||= randomUUID();
  // Bỏ dữ liệu không còn người dùng tương ứng (không ghi được vì khóa ngoại)
  for (const k of ['sessions', 'links', 'favorites']) for (const p of Object.keys(db[k])) if (!db.users[p]) delete db[k][p];
  const fill = (target, src) => { for (const k of Object.keys(target)) delete target[k]; Object.assign(target, src || {}); };
  fill(db.settings, old.settings);
  fill(db.admin, old.admin);
  if (!Array.isArray(db.admin.sessions)) db.admin.sessions = [];
  fill(db.orders, old.orders);
  fill(db.payments, old.payments);
  fill(db.vouchers, old.vouchers);
  fill(db.voucherClaims, old.voucherClaims);
  fill(db.bots, old.bots);
  fill(db.botRuns, old.botRuns);
  fill(db.botActions, old.botActions);
  fill(db.missions, old.missions);
  for (const p of Object.keys(db.users)) mark('users:' + p, 'sessions:' + p, 'links:' + p, 'favorites:' + p);
  mark('sections');
  await flush();
  fs.renameSync(LEGACY_FILE, LEGACY_FILE + '.migrated');
  console.log(`Đã chuyển dữ liệu từ data/db.json sang PostgreSQL (${Object.keys(db.users).length} người dùng, ${Object.keys(db.orders).length} đơn). File cũ đổi tên thành db.json.migrated.`);
}

// Ghi nốt thay đổi rồi đóng kết nối (khi tắt server hoặc script chạy xong)
async function close() {
  clearTimeout(timer);
  await flush();
  if (pool) { await pool.end(); pool = null; }
}
async function health() {
  if (mode === 'file') return { ok: true, storage: 'file', pending: dirty.size };
  const t = Date.now();
  await pool.query('SELECT 1');
  return { ok: true, storage: 'postgres', ms: Date.now() - t, pending: dirty.size };
}
const storage = () => mode;

/* ===================== Người dùng ===================== */
// users[phone] = { phone, email, code, createdAt, passwordHash, passwordChangedAt, lastLoginAt, disabled, note, ... }
function getUser(phone) { return db.users[phone] || null; }
function findUserByEmail(email) {
  return Object.values(db.users).find((u) => u.email && u.email === email) || null;
}
function upsertUser(phone, fields = {}) {
  if (!db.users[phone]) db.users[phone] = { phone, createdAt: Date.now() };
  Object.assign(db.users[phone], fields);
  mark('users:' + phone);
  return db.users[phone];
}

/* ===================== Phiên đăng nhập ===================== */
// sessions[phone] = [ { id, tokenHash, createdAt, lastSeen, expiresAt, device }, ... ]
function getSessions(phone) {
  const s = db.sessions[phone];
  if (!Array.isArray(s)) return (db.sessions[phone] = []);
  return s;
}
function addSession(phone, session) { getSessions(phone).push(session); mark('sessions:' + phone); }
function getSession(phone, id) { return getSessions(phone).find((s) => s.id === id) || null; }
function removeSession(phone, id) {
  const list = getSessions(phone);
  const i = list.findIndex((s) => s.id === id);
  if (i < 0) return null;
  const [removed] = list.splice(i, 1);
  mark('sessions:' + phone);
  return removed;
}
function clearSessions(phone) { db.sessions[phone] = []; mark('sessions:' + phone); }
function touchSession(phone, id) {
  const s = getSession(phone, id);
  if (s && Date.now() - s.lastSeen > 60_000) { s.lastSeen = Date.now(); mark('sessions:' + phone); }
}

/* ===================== Lịch sử link ===================== */
function addLink(phone, link) {
  const list = (db.links[phone] ||= []);
  const i = list.findIndex((l) => l.shortLink === link.shortLink);
  if (i >= 0) list.splice(i, 1);
  list.unshift(link);
  if (list.length > MAX_LINKS_PER_USER) list.length = MAX_LINKS_PER_USER;
  mark('links:' + phone);
}
function listLinks(phone, { offset = 0, limit = 50 } = {}) {
  const list = db.links[phone] || [];
  return { items: list.slice(offset, offset + limit), total: list.length };
}
function deleteLink(phone, id) {
  const list = db.links[phone] || [];
  const i = list.findIndex((l) => l.id === id);
  if (i < 0) return false;
  list.splice(i, 1);
  mark('links:' + phone);
  return true;
}
function allLinks(phone) { return db.links[phone] || []; }

/* ===================== Sản phẩm yêu thích ===================== */
function listFavorites(phone) { return db.favorites[phone] || []; }
function addFavorite(phone, product) {
  const list = (db.favorites[phone] ||= []);
  const i = list.findIndex((p) => p.id === product.id);
  if (i >= 0) list.splice(i, 1);
  list.unshift(product);
  if (list.length > MAX_FAVORITES) list.length = MAX_FAVORITES;
  mark('favorites:' + phone);
}
function removeFavorite(phone, id) {
  const list = db.favorites[phone] || [];
  const i = list.findIndex((p) => p.id === id);
  if (i < 0) return false;
  list.splice(i, 1);
  mark('favorites:' + phone);
  return true;
}

// Đổi số điện thoại: chuyển người dùng, lịch sử link, yêu thích sang số mới; xóa mọi phiên của số cũ
function renameUser(oldPhone, newPhone) {
  if (db.users[newPhone]) throw new Error('exists');
  db.users[newPhone] = { ...db.users[oldPhone], phone: newPhone, phoneChangedAt: Date.now() };
  delete db.users[oldPhone];
  for (const k of ['links', 'favorites']) {
    if (db[k][oldPhone]) { db[k][newPhone] = db[k][oldPhone]; delete db[k][oldPhone]; }
  }
  const old = getSessions(oldPhone);
  delete db.sessions[oldPhone];
  renames.push([oldPhone, newPhone]);
  mark('users:' + newPhone, 'sessions:' + newPhone, 'links:' + newPhone, 'favorites:' + newPhone);
  return old;
}

// Xóa hẳn một tài khoản (trang quản trị): người dùng, phiên, lịch sử link, yêu thích
function deleteUser(phone) {
  if (!db.users[phone]) return false;
  for (const k of ['users', 'sessions', 'links', 'favorites']) delete db[k][phone];
  mark('users:' + phone, 'sessions:' + phone, 'links:' + phone, 'favorites:' + phone);
  return true;
}
const allUsers = () => Object.values(db.users);

/* ===================== Cấu hình, quản trị, đơn hàng ===================== */
// Trả về object dùng chung; sửa trực tiếp rồi gọi save()
function section(name) {
  if (!['settings', 'admin', 'orders', 'payments', 'vouchers', 'voucherClaims', 'bots', 'botRuns', 'botActions', 'missions'].includes(name)) throw new Error('Không có phần dữ liệu ' + name);
  return db[name];
}
function counts() {
  const sum = (o) => Object.values(o).reduce((n, l) => n + (Array.isArray(l) ? l.length : 0), 0);
  return { users: Object.keys(db.users).length, links: sum(db.links), favorites: sum(db.favorites) };
}

module.exports = {
  init, close, flush, save, health, storage, section, counts, deleteUser, allUsers,
  getUser, findUserByEmail, upsertUser, getSessions, addSession, getSession, removeSession, clearSessions, touchSession,
  addLink, listLinks, deleteLink, allLinks, listFavorites, addFavorite, removeFavorite, renameUser,
};
