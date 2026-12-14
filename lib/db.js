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
function upsertUser(phone) {
  if (!db.users[phone]) db.users[phone] = { phone, createdAt: Date.now() };
  db.users[phone].lastLoginAt = Date.now();
  save();
  return db.users[phone];
}

// ===== Phiên đăng nhập: mỗi số điện thoại chỉ có 1 phiên =====
// sessions[phone] = { tokenHash, createdAt, lastSeen, device }
function setSession(phone, session) {
  const old = db.sessions[phone] || null;
  db.sessions[phone] = session;
  save();
  return old;
}
function getSession(phone) { return db.sessions[phone] || null; }
function touchSession(phone) {
  const s = db.sessions[phone];
  if (s && Date.now() - s.lastSeen > 60_000) { s.lastSeen = Date.now(); save(); }
}
function deleteSession(phone) { delete db.sessions[phone]; save(); }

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

module.exports = { upsertUser, setSession, getSession, touchSession, deleteSession, addLink, listLinks, deleteLink };
