// Lưu trữ đơn giản bằng file JSON (đủ cho vài trăm người dùng).
// Khi lớn hơn nên chuyển sang SQLite/Postgres, giữ nguyên các hàm bên dưới.
const fs = require('fs');
const path = require('path');

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
const FILE = path.join(DATA_DIR, 'db.json');
const MAX_LINKS_PER_USER = 1000;

let db = { users: {}, sessions: {}, links: {} };
if (fs.existsSync(FILE)) {
  try { db = { ...db, ...JSON.parse(fs.readFileSync(FILE, 'utf8')) }; }
  catch (e) { console.error('Không đọc được db.json, bắt đầu dữ liệu trống:', e.message); }
}

let saveTimer = null;
function save() {
  // Gộp nhiều lần ghi gần nhau thành một, ghi qua file tạm để không hỏng dữ liệu
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmp = FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(db));
    fs.renameSync(tmp, FILE);
  }, 200);
}

// ===== Người dùng =====
// users[phone] = { phone, createdAt, passwordHash, passwordChangedAt, lastLoginAt }
function getUser(phone) { return db.users[phone] || null; }
function upsertUser(phone, fields = {}) {
  if (!db.users[phone]) db.users[phone] = { phone, createdAt: Date.now() };
  Object.assign(db.users[phone], fields);
  save();
  return db.users[phone];
}

// ===== Phiên đăng nhập: mỗi số có tối đa 1 phiên cho mỗi loại thiết bị =====
// sessions[phone] = { mobile: { tokenHash, createdAt, lastSeen, expiresAt, device }, desktop: {...} }
function slot(phone) {
  const s = db.sessions[phone];
  // Dữ liệu kiểu cũ (1 phiên/số) không dùng được nữa
  if (!s || s.tokenHash) return (db.sessions[phone] = {});
  return s;
}
function setSession(phone, type, session) {
  const s = slot(phone);
  const old = s[type] || null;
  s[type] = session;
  save();
  return old;
}
function getSession(phone, type) { return db.sessions[phone]?.[type] || null; }
function touchSession(phone, type) {
  const s = getSession(phone, type);
  if (s && Date.now() - s.lastSeen > 60_000) { s.lastSeen = Date.now(); save(); }
}
function deleteSession(phone, type) {
  const s = db.sessions[phone];
  if (s) { delete s[type]; save(); }
}

// ===== Lịch sử link =====
function addLink(phone, link) {
  const list = (db.links[phone] ||= []);
  const i = list.findIndex((l) => l.shortLink === link.shortLink);
  if (i >= 0) list.splice(i, 1);
  list.unshift(link);
  if (list.length > MAX_LINKS_PER_USER) list.length = MAX_LINKS_PER_USER;
  save();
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
  save();
  return true;
}

// Ghi ngay (dùng cho script chạy rồi thoát)
function flush() {
  clearTimeout(saveTimer);
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(FILE + '.tmp', JSON.stringify(db));
  fs.renameSync(FILE + '.tmp', FILE);
}

module.exports = { FILE, flush, getUser, upsertUser, setSession, getSession, touchSession, deleteSession, addLink, listLinks, deleteLink };
