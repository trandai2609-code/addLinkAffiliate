// Lưu trữ đơn giản bằng file JSON (đủ cho vài trăm người dùng).
// Khi lớn hơn nên chuyển sang SQLite/Postgres, giữ nguyên các hàm bên dưới.
const fs = require('fs');
const path = require('path');

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
const FILE = path.join(DATA_DIR, 'db.json');
const MAX_LINKS_PER_USER = 1000;

let db = { users: {}, sessions: {}, links: {}, favorites: {} };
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
// users[phone] = { phone, email, createdAt, passwordHash, passwordChangedAt, lastLoginAt }
function getUser(phone) { return db.users[phone] || null; }
function findUserByEmail(email) {
  return Object.values(db.users).find((u) => u.email && u.email === email) || null;
}
function upsertUser(phone, fields = {}) {
  if (!db.users[phone]) db.users[phone] = { phone, createdAt: Date.now() };
  Object.assign(db.users[phone], fields);
  save();
  return db.users[phone];
}

// ===== Phiên đăng nhập: danh sách phiên của mỗi số =====
// sessions[phone] = [ { id, tokenHash, createdAt, lastSeen, expiresAt, device }, ... ]
function getSessions(phone) {
  const s = db.sessions[phone];
  // Dữ liệu kiểu cũ (object theo loại thiết bị) không dùng được nữa
  if (!Array.isArray(s)) return (db.sessions[phone] = []);
  return s;
}
function addSession(phone, session) { getSessions(phone).push(session); save(); }
function getSession(phone, id) { return getSessions(phone).find((s) => s.id === id) || null; }
function removeSession(phone, id) {
  const list = getSessions(phone);
  const i = list.findIndex((s) => s.id === id);
  if (i < 0) return null;
  const [removed] = list.splice(i, 1);
  save();
  return removed;
}
function clearSessions(phone) { db.sessions[phone] = []; save(); }
function touchSession(phone, id) {
  const s = getSession(phone, id);
  if (s && Date.now() - s.lastSeen > 60_000) { s.lastSeen = Date.now(); save(); }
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

function allLinks(phone) { return db.links[phone] || []; }

// ===== Sản phẩm yêu thích =====
const MAX_FAVORITES = 500;
function listFavorites(phone) { return db.favorites[phone] || []; }
function addFavorite(phone, product) {
  const list = (db.favorites[phone] ||= []);
  const i = list.findIndex((p) => p.id === product.id);
  if (i >= 0) list.splice(i, 1);
  list.unshift(product);
  if (list.length > MAX_FAVORITES) list.length = MAX_FAVORITES;
  save();
}
function removeFavorite(phone, id) {
  const list = db.favorites[phone] || [];
  const i = list.findIndex((p) => p.id === id);
  if (i < 0) return false;
  list.splice(i, 1);
  save();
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
  save();
  return old;
}

// Xóa hẳn một tài khoản (trang quản trị): người dùng, phiên, lịch sử link, yêu thích
function deleteUser(phone) {
  if (!db.users[phone]) return false;
  for (const k of ['users', 'sessions', 'links', 'favorites']) delete db[k][phone];
  save();
  return true;
}
const allUsers = () => Object.values(db.users);

// ===== Cấu hình hệ thống và tài khoản quản trị =====
// settings = { shopeeAppId, shopeeSecret, ... }  admin = { passwordHash, sessions: [...] }
function section(name) {
  if (!db[name] || typeof db[name] !== 'object' || Array.isArray(db[name])) db[name] = {};
  return db[name];
}
function counts() {
  const sum = (o) => Object.values(o).reduce((n, l) => n + (Array.isArray(l) ? l.length : 0), 0);
  return { users: Object.keys(db.users).length, links: sum(db.links), favorites: sum(db.favorites) };
}

// Ghi ngay (dùng cho script chạy rồi thoát)
function flush() {
  clearTimeout(saveTimer);
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(FILE + '.tmp', JSON.stringify(db));
  fs.renameSync(FILE + '.tmp', FILE);
}

module.exports = { FILE, flush, save, section, counts, deleteUser, allUsers, getUser, findUserByEmail, upsertUser, getSessions, addSession, getSession, removeSession, clearSessions, touchSession, addLink, listLinks, deleteLink, allLinks, listFavorites, addFavorite, removeFavorite, renameUser };
