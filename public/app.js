'use strict';
/* =====================================================================
   LinkDeal – giao diện người dùng (không dùng thư viện)
   ===================================================================== */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtPrice = (n) => Math.round(n || 0).toLocaleString('vi-VN') + '₫';
const fmtMoneyShort = (n) => (n >= 1e6 ? (n / 1e6).toFixed(1).replace('.0', '').replace('.', ',') + ' tr₫' : fmtPrice(n));
const fmtSales = (n) => (n >= 1000 ? (n / 1000).toFixed(1).replace('.0', '').replace('.', ',') + 'k' : String(n || 0));
const fmtPhone = (p) => (p || '').replace(/^\+84/, '0').replace(/^(\d{4})(\d{3})(\d{3})$/, '$1 $2 $3');
const fmtTime = (t) => new Date(t).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { localStorage.setItem(k, JSON.stringify(v)); },
};

const state = {
  phone: null, me: null, view: 'discover',
  q: '', sort: 'discount', cat: '', page: 1, items: [], loading: false, discoverLoaded: false,
  favs: new Map(), linked: new Set(), stats: null,
};

/* ===================== Icon (SVG nội tuyến) ===================== */
const ICONS = {
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  heart: '<path d="M12 20.5s-7.4-4.5-9.4-9C1.2 8.2 3.2 4.5 6.9 4.5c2 0 3.5 1 5.1 2.9 1.6-1.9 3.1-2.9 5.1-2.9 3.7 0 5.7 3.7 4.3 7-2 4.5-9.4 9-9.4 9z"/>',
  compass: '<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5z"/>',
  ticket: '<path d="M3 9V6a1 1 0 0 1 1-1h16a1 1 0 0 1 1 1v3a3 3 0 0 0 0 6v3a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-3a3 3 0 0 0 0-6z"/><path d="M14 5v3M14 11v2M14 16v3"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  chart: '<path d="M4 20V11M10 20V5M16 20v-6M21 20H3"/>',
  stack: '<path d="m12 3 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/>',
  coin: '<circle cx="12" cy="12" r="9"/><path d="M14.5 9.5c-.5-1-1.5-1.5-2.5-1.5-1.5 0-2.5.8-2.5 2s1 1.7 2.5 2 2.5.8 2.5 2-1 2-2.5 2c-1 0-2-.5-2.5-1.5M12 6.5V8M12 16v1.5"/>',
  spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M5.6 18.4l2.8-2.8M15.6 8.4l2.8-2.8"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7"/>',
  phone: '<rect x="6" y="2.5" width="12" height="19" rx="2.5"/><path d="M11 18h2"/>',
  monitor: '<rect x="2.5" y="4" width="19" height="13" rx="2"/><path d="M8 21h8M12 17v4"/>',
  chev: '<path d="m6 9 6 6 6-6"/>',
  chevRight: '<path d="m9 6 6 6-6 6"/>',
  qr: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M17 20h4v-3"/>',
  card: '<rect x="2.5" y="5" width="19" height="14" rx="2.5"/><path d="M2.5 10h19M6.5 15h4"/>',
  edit: '<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
  lock: '<rect x="4" y="10.5" width="16" height="10.5" rx="2.5"/><path d="M8 10.5V7a4 4 0 0 1 8 0v3.5"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  logout: '<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3"/><path d="M10 17l5-5-5-5M15 12H3"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
  copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/>',
  share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/>',
  external: '<path d="M14 4h6v6M20 4l-9 9"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  text: '<path d="M4 6h16M4 12h16M4 18h10"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  eyeOff: '<path d="M10.6 5.1A10.4 10.4 0 0 1 12 5c6.5 0 10 7 10 7a17.6 17.6 0 0 1-3.2 4.2M6.6 6.6C3.7 8.5 2 12 2 12s3.5 7 10 7c1.9 0 3.6-.6 5-1.5"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2M2 2l20 20"/>',
};
const icon = (name) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`;
const hydrateIcons = (root = document) => $$('i[data-icon]', root).forEach((i) => { if (!i.firstChild) i.innerHTML = icon(i.dataset.icon); });

/* ===================== Gọi API ===================== */
async function api(path, { method, body } = {}) {
  method = method || (body !== undefined ? 'POST' : 'GET');
  const res = await fetch(path, {
    method,
    headers: method === 'POST' ? { 'Content-Type': 'application/json' } : {},
    body: method === 'POST' ? JSON.stringify(body ?? {}) : undefined,
    credentials: 'same-origin',
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && data.code) {
    showLogin(data.code === 'NO_SESSION' ? '' : data.error); // báo lý do khi bị đá ra / hết hạn
    throw Object.assign(new Error(data.error), { handled: true });
  }
  if (!res.ok) throw Object.assign(new Error(data.error || `Lỗi ${res.status}`), { code: data.code });
  return data;
}

function busy(btn, on, label) {
  if (!btn) return;
  btn.disabled = on;
  if (on) { btn.dataset.html = btn.innerHTML; btn.innerHTML = `<span class="spinner"></span>${label}`; }
  else if (btn.dataset.html) btn.innerHTML = btn.dataset.html;
}
function showMsg(el, text, isErr) {
  el.hidden = !text;
  el.innerHTML = text || '';
  el.className = 'msg ' + (isErr ? 'err' : 'ok');
}
let toastTimer;
function toast(text, ms = 2600) {
  const el = $('#toast');
  el.innerHTML = text;
  el.hidden = false;
  el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.hidden = true), ms);
}
async function copyText(text, okMsg = 'Đã copy') {
  try { await navigator.clipboard.writeText(text); }
  catch {
    const t = document.createElement('textarea');
    t.value = text; t.style.position = 'fixed'; t.style.opacity = '0';
    document.body.append(t); t.select(); document.execCommand('copy'); t.remove();
  }
  toast(`${icon('check').replace('<svg', '<svg width="18" height="18"')} ${okMsg}`);
}

/* ===================== Ẩn/hiện mật khẩu ===================== */
function setEye(btn, input) {
  const shown = input.type === 'text';
  btn.innerHTML = icon(shown ? 'eyeOff' : 'eye');
  btn.setAttribute('aria-label', shown ? 'Ẩn mật khẩu' : 'Hiện mật khẩu');
  btn.title = btn.getAttribute('aria-label');
  btn.setAttribute('aria-pressed', String(shown));
}
function setupPasswordToggles() {
  $$('input[type="password"]').forEach((input) => {
    const wrap = document.createElement('span');
    wrap.className = 'pw';
    input.replaceWith(wrap);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'eye';
    wrap.append(input, btn);
    setEye(btn, input);
    btn.addEventListener('mousedown', (e) => e.preventDefault());
    btn.addEventListener('click', () => { input.type = input.type === 'password' ? 'text' : 'password'; setEye(btn, input); input.focus(); });
    input.form?.addEventListener('reset', () => { input.type = 'password'; setEye(btn, input); });
  });
}
function hideAllPasswords() { $$('.pw input').forEach((i) => { i.type = 'password'; setEye(i.nextElementSibling, i); }); }

/* =====================================================================
   ĐĂNG NHẬP / ĐĂNG KÝ / QUÊN MẬT KHẨU
   ===================================================================== */
let authMode = 'login';
let resetToken = null;
const AUTH_TEXT = {
  login: ['Chào mừng trở lại 👋', 'Đăng nhập để mua sắm và nhận tiền hoàn.'],
  register: ['Tạo tài khoản miễn phí ✨', 'Chỉ mất 30 giây để bắt đầu.'],
  forgot: ['Quên mật khẩu? 🔑', 'Nhập email bạn đã khai trong tài khoản. Chúng tôi sẽ gửi tới email đó một link để đặt mật khẩu mới.'],
  reset: ['Đặt mật khẩu mới 🔒', 'Chọn mật khẩu mới cho tài khoản của bạn.'],
};
function setAuthMode(mode) {
  authMode = mode;
  const L = mode === 'login', R = mode === 'register';
  $('#loginPane').hidden = !(L || R);
  $('#forgotForm').hidden = mode !== 'forgot';
  $('#resetForm').hidden = mode !== 'reset';
  $$('.tabs [data-mode]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.mode === mode)));
  $('#confirmRow').hidden = !R;
  $('#emailRow').hidden = !R;
  $('#password').autocomplete = R ? 'new-password' : 'current-password';
  $('#password').placeholder = R ? 'Ít nhất 8 ký tự' : '';
  $('#loginBtn').textContent = R ? 'Tạo tài khoản' : 'Đăng nhập';
  $('#forgotHint').hidden = !L;
  [$('#authTitle').textContent, $('#authSub').textContent] = AUTH_TEXT[mode];
  $$('#loginMsg, #forgotMsg, #resetMsg').forEach((el) => (el.hidden = true));
}
$$('.tabs [data-mode]').forEach((b) => b.addEventListener('click', () => setAuthMode(b.dataset.mode)));
$('#forgotLink').addEventListener('click', (e) => {
  e.preventDefault();
  $('#forgotId').value = '';
  setAuthMode('forgot');
  $('#forgotId').focus();
});
$$('.backToLogin').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); setAuthMode('login'); }));

function showLogin(message) {
  state.phone = null;
  clearTimeout(expiryTimer);
  document.title = 'LinkDeal – Đăng nhập';
  $('#appView').hidden = true;
  $('#loginView').hidden = false;
  $$('dialog[open]').forEach((d) => d.close());
  if (!$('#phone').value) $('#phone').value = store.get('last_phone', '');
  setAuthMode('login');
  if (message) showMsg($('#loginMsg'), esc(message), true);
  ($('#phone').value ? $('#password') : $('#phone')).focus();
}

$('#phoneForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const reg = authMode === 'register';
  const msg = (t) => showMsg($('#loginMsg'), esc(t), true);
  if (!$('#phone').value.trim()) return msg('Vui lòng nhập số điện thoại.');
  if (!$('#password').value) return msg('Vui lòng nhập mật khẩu.');
  if (reg) {
    if ($('#password').value.length < 8) return msg('Mật khẩu phải có ít nhất 8 ký tự.');
    if ($('#password').value !== $('#password2').value) return msg('Hai mật khẩu không khớp.');
    if (!$('#email').value.trim() || !$('#email').checkValidity()) return msg('Vui lòng nhập email hợp lệ để lấy lại mật khẩu khi quên.');
  }
  const btn = $('#loginBtn');
  busy(btn, true, reg ? 'Đang tạo tài khoản…' : 'Đang đăng nhập…');
  $('#loginMsg').hidden = true;
  try {
    const r = await api(reg ? '/api/auth/register' : '/api/auth/login', {
      body: { phone: $('#phone').value, password: $('#password').value, email: reg ? $('#email').value : undefined },
    });
    store.set('last_phone', $('#phone').value.trim());
    $('#password').value = ''; $('#password2').value = '';
    hideAllPasswords();
    await showApp(r);
    if (reg) toast('🎉 Tạo tài khoản thành công! Mua qua LinkDeal để được hoàn tiền.');
    else if (r.kickedOther) toast(`Đã đủ số thiết bị tối đa, đã đăng xuất ${esc(r.kicked.join(', '))}`, 4000);
  } catch (err) {
    busy(btn, false);
    if (/chưa đăng ký/.test(err.message)) setAuthMode('register');
    else if (/đã được đăng ký/.test(err.message)) setAuthMode('login');
    msg(err.message);
    return;
  }
  busy(btn, false);
});

$('#forgotForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const el = $('#forgotMsg');
  const email = $('#forgotId').value.trim();
  if (!email) return showMsg(el, 'Vui lòng nhập email.', true);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return showMsg(el, 'Email chưa đúng, ví dụ: ban@gmail.com.', true);
  const btn = $('#forgotBtn');
  busy(btn, true, 'Đang gửi…');
  try {
    const r = await api('/api/auth/forgot', { body: { email } });
    showMsg(el, esc(r.message) + (r.devLink
      ? `<br><br><b>Chế độ thử:</b> email chưa gửi thật. <a href="${esc(r.devLink)}">Bấm vào đây để mở link đặt lại</a>.`
      : ''), false);
  } catch (err) {
    showMsg(el, esc(err.message), true);
  } finally { busy(btn, false); }
});

$('#resetForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const el = $('#resetMsg');
  if ($('#resetPw').value.length < 8) return showMsg(el, 'Mật khẩu phải có ít nhất 8 ký tự.', true);
  if ($('#resetPw').value !== $('#resetPw2').value) return showMsg(el, 'Hai mật khẩu không khớp.', true);
  const btn = $('#resetBtn');
  busy(btn, true, 'Đang lưu…');
  try {
    const r = await api('/api/auth/reset', { body: { token: resetToken, password: $('#resetPw').value } });
    resetToken = null;
    $('#resetForm').reset();
    await showApp(r);
    toast('🔒 Đã đặt mật khẩu mới. Các thiết bị khác đã được đăng xuất.', 4000);
  } catch (err) {
    showMsg(el, esc(err.message), true);
  } finally { busy(btn, false); }
});

// Hết hạn lúc 04:00: đến giờ thì kiểm tra lại phiên -> server báo hết hạn -> về màn đăng nhập
let expiryTimer;
function scheduleExpiry(expiresAt) {
  clearTimeout(expiryTimer);
  if (!expiresAt) return;
  expiryTimer = setTimeout(() => api('/api/me').catch(() => {}), Math.min(Math.max(0, expiresAt - Date.now()) + 2000, 2 ** 31 - 1));
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && state.phone) {
    api('/api/me').then(() => api('/api/stats')).then(renderStats).catch(() => {});
  }
});

/* =====================================================================
   VÀO ỨNG DỤNG
   ===================================================================== */
function greeting() {
  const h = new Date().getHours();
  return h < 11 ? 'Chào buổi sáng ☀️' : h < 14 ? 'Chào buổi trưa 🌤️' : h < 18 ? 'Chào buổi chiều 🌇' : 'Chào buổi tối 🌙';
}
async function showApp(me) {
  state.me = me;
  state.phone = me.phone;
  const short = fmtPhone(me.phone);
  $('#userPhone').textContent = short;
  $('#avatar').textContent = me.phone.slice(-2);
  $('#greet').textContent = `${greeting()}, ${short}`;
  scheduleExpiry(me.expiresAt);
  $('#loginView').hidden = true;
  $('#appView').hidden = false;
  document.title = 'LinkDeal – Mua sắm Shopee được hoàn tiền';
  await Promise.all([
    api('/api/stats').then(renderStats).catch(() => {}),
    api('/api/favorites').then((r) => { state.favs = new Map(r.items.map((p) => [p.id, p])); updateFavCount(); }).catch(() => {}),
  ]);
  route();
  // Nhắc thêm email nếu chưa có (để lấy lại mật khẩu)
  api('/api/me').then((m) => {
    state.me = { ...state.me, ...m };
    if (!m.email && !sessionStorage.getItem('email_nudged')) {
      sessionStorage.setItem('email_nudged', '1');
      setTimeout(() => toast('📧 Thêm email trong mục Tài khoản để lấy lại mật khẩu khi quên.', 5000), 1200);
    }
  }).catch(() => {});
}

/* ===================== Điều hướng ===================== */
const VIEWS = ['discover', 'favorites', 'vouchers', 'history'];
function route() {
  if (!state.phone) return;
  let v = location.hash.slice(1);
  if (!VIEWS.includes(v)) v = 'discover';
  state.view = v;
  VIEWS.forEach((x) => ($(`#view-${x}`).hidden = x !== v));
  $$('a[data-view]').forEach((a) => a.classList.toggle('active', a.dataset.view === v));
  if (v === 'discover' && !state.discoverLoaded) loadSuggestions();
  if (v === 'favorites') renderFavs();
  if (v === 'history') openHistory();
  if (v === 'vouchers') loadVouchers();
  window.scrollTo({ top: 0 });
}
window.addEventListener('hashchange', () => {
  if (/^#reset=/.test(location.hash)) return location.reload(); // dán link đặt lại khi app đang mở
  route();
});

/* ===================== Thống kê ===================== */
function countUp(el, to, fmt = String) {
  const from = Number(el.dataset.v || 0);
  el.dataset.v = to;
  if (from === to) { el.textContent = fmt(to); return; }
  const t0 = performance.now(), dur = 700;
  const step = (t) => {
    const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3);
    el.textContent = fmt(Math.round(from + (to - from) * e));
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
function renderStats(s) {
  if (!s) return;
  state.stats = s;
  state.linked = new Set(s.linkedIds);
  countUp($('[data-stat="today"]'), s.today);
  countUp($('[data-stat="week"]'), s.week);
  countUp($('[data-stat="total"]'), s.total);
  countUp($('[data-stat="cashback"]'), s.cashback || 0, fmtMoneyShort);
  const el = $('#streak');
  el.hidden = false;
  el.classList.toggle('cold', !s.activeToday);
  el.textContent = s.streak && s.activeToday ? `🔥 Chuỗi ${s.streak} ngày liên tiếp`
    : s.streak ? `🔥 ${s.streak} ngày · tạo 1 link hôm nay để giữ chuỗi`
    : '✨ Tạo link đầu tiên hôm nay để bắt đầu chuỗi';
}

/* ===================== Khám phá: danh mục, tìm kiếm ===================== */
const CATS = [
  ['Gợi ý', '✨', ''], ['Điện tử', '🎧', 'Điện tử'], ['Thời trang', '👕', 'Thời trang'], ['Làm đẹp', '💄', 'Làm đẹp'],
  ['Nhà cửa', '🏠', 'Nhà cửa'], ['Giày dép', '👟', 'Giày dép'], ['Túi ví', '👜', 'Túi ví'], ['Thể thao', '🏃', 'Thể thao'],
  ['Thực phẩm', '☕', 'Thực phẩm'], ['Đồ chơi', '🧸', 'Đồ chơi'], ['Phụ kiện', '📱', 'Phụ kiện'],
];
function renderCats() {
  $('#cats').innerHTML = CATS.map(([label, emo, q]) =>
    `<button type="button" class="chip ${state.cat === q && !state.q ? 'on' : ''}" data-cat="${esc(q)}">${emo} ${esc(label)}</button>`).join('');
}
$('#cats').addEventListener('click', (e) => {
  const b = e.target.closest('[data-cat]');
  if (!b) return;
  state.cat = b.dataset.cat;
  $('#q').value = '';
  if (!state.cat) return loadSuggestions();
  runSearch('', { cat: state.cat });
});

function getRecent() { return store.get('recent_q', []); }
function addRecent(q) { store.set('recent_q', [q, ...getRecent().filter((x) => x.toLowerCase() !== q.toLowerCase())].slice(0, 8)); renderRecent(); }
function renderRecent() {
  const list = getRecent();
  $('#recentChips').innerHTML = list.length
    ? `<span class="recent-label">Gần đây:</span>` + list.map((q) =>
      `<span class="chip" data-q="${esc(q)}">${esc(q)}<span class="x" data-del="${esc(q)}" title="Xóa">×</span></span>`).join('')
    : '';
}
$('#recentChips').addEventListener('click', (e) => {
  const del = e.target.closest('[data-del]');
  if (del) { store.set('recent_q', getRecent().filter((x) => x !== del.dataset.del)); return renderRecent(); }
  const c = e.target.closest('[data-q]');
  if (c) { $('#q').value = c.dataset.q; runSearch(c.dataset.q); }
});

$('#searchForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const q = $('#q').value.trim();
  if (!q) return loadSuggestions();
  runSearch(q);
});
$('#sort').addEventListener('change', () => {
  state.sort = $('#sort').value;
  state.q || state.cat ? runSearch(state.q, { cat: state.cat }) : loadSuggestions();
});
$('#moreBtn').addEventListener('click', () => { state.page++; search(); });
document.addEventListener('keydown', (e) => { // phím "/" để tìm nhanh
  if (e.key === '/' && state.phone && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) && !$('dialog[open]')) {
    e.preventDefault(); location.hash = '#discover'; $('#q').focus();
  }
});

function loadSuggestions() {
  state.discoverLoaded = true;
  Object.assign(state, { q: '', cat: '', page: 1, items: [] });
  renderCats();
  search();
}
function runSearch(q, { cat = '' } = {}) {
  Object.assign(state, { q, cat: q ? '' : cat, page: 1, items: [], sort: $('#sort').value });
  if (q) addRecent(q);
  renderCats();
  if (location.hash !== '#discover' && location.hash !== '') location.hash = '#discover';
  search();
}

async function search() {
  if (state.loading) return;
  state.loading = true;
  const keyword = state.q || state.cat;
  // Gợi ý mặc định: sắp theo hoàn tiền nhiều nhất
  const sort = !keyword && state.sort === 'relevance' ? 'cashback' : state.sort;
  $('#resultTitle').textContent = state.q ? `Kết quả cho “${state.q}”` : state.cat ? `${CATS.find((c) => c[2] === state.cat)?.[1] || ''} ${state.cat}` : sort === 'discount' ? '🏷️ Ưu đãi nhiều hôm nay' : sort === 'cashback' ? '💰 Hoàn tiền nhiều hôm nay' : '✨ Gợi ý hôm nay';
  $('#moreBtn').hidden = true;
  if (state.page === 1) {
    $('#status').textContent = '';
    $('#grid').innerHTML = '<div class="skeleton"></div>'.repeat(8);
  } else { $('#moreBtn').hidden = false; busy($('#moreBtn'), true, 'Đang tải…'); }
  try {
    const data = await api(`/api/search?q=${encodeURIComponent(keyword)}&page=${state.page}&sort=${sort}`);
    const start = state.items.length;
    state.items.push(...data.items);
    if (state.page === 1) $('#grid').innerHTML = '';
    if (!state.items.length) {
      $('#grid').innerHTML = emptyHTML('🔍', `Không tìm thấy sản phẩm cho “${esc(keyword)}”`, 'Thử từ khóa ngắn hơn, hoặc xem các sản phẩm hoàn tiền nhiều.', 'Xem gợi ý', 'suggest');
    } else {
      $('#grid').insertAdjacentHTML('beforeend', data.items.map((p, i) => cardHTML(p, start + i, 'r')).join(''));
    }
    $('#status').textContent = state.items.length ? `${state.items.length} sản phẩm` : '';
    $('#moreBtn').hidden = !data.hasNextPage;
  } catch (err) {
    if (!err.handled) $('#grid').innerHTML = emptyHTML('⚠️', 'Không tải được sản phẩm', esc(err.message), 'Thử lại', 'retry');
  } finally {
    state.loading = false;
    busy($('#moreBtn'), false);
  }
}

function emptyHTML(emoji, title, text, btnLabel, act) {
  return `<div class="empty"><div class="big">${emoji}</div><h3>${title}</h3><p>${text}</p>${btnLabel ? `<button type="button" class="btn primary" data-empty="${act}">${btnLabel}</button>` : ''}</div>`;
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-empty]');
  if (!b) return;
  const act = b.dataset.empty;
  if (act === 'suggest') { $('#q').value = ''; loadSuggestions(); }
  if (act === 'retry') search();
  if (act === 'discover') { location.hash = '#discover'; setTimeout(() => $('#q').focus(), 50); }
});

/* ===================== Thẻ sản phẩm ===================== */
// Giá gốc trước khi Shopee giảm, suy ra từ % giảm (làm tròn nghìn)
const origPrice = (p) => (p.discount > 0 && p.discount < 100 && p.price ? Math.round(p.price / (1 - p.discount / 100) / 1000) * 1000 : 0);
const origHTML = (p) => { const o = origPrice(p); return o > p.price ? `<s class="orig" title="Giá gốc">${fmtPrice(o)}</s>` : ''; };
function cardHTML(p, i, src) {
  const fav = state.favs.has(p.id), done = state.linked.has(p.id);
  const cb = p.cashback || 0;
  return `<article class="card" tabindex="0" data-src="${src}" data-i="${i}" data-id="${esc(p.id)}" style="animation-delay:${(i % 20) * 25}ms">
    <div class="thumb">
      <img src="${esc(p.image)}" alt="" loading="lazy" />
      <div class="tags">
        ${p.discount ? `<span class="tag">-${p.discount}%</span>` : ''}
        ${p.price && cb / p.price >= 0.04 ? '<span class="tag hot">Hoàn tiền cao</span>' : ''}
        ${done ? '<span class="tag done">✓ Đã tạo link</span>' : ''}
      </div>
      <button type="button" class="icon-btn fav ${fav ? 'on' : ''}" data-fav aria-pressed="${fav}" aria-label="${fav ? 'Bỏ yêu thích' : 'Lưu vào yêu thích'}">${icon('heart')}</button>
    </div>
    <div class="info">
      <div class="name">${esc(p.name)}</div>
      <div class="price-row"><span class="price">${fmtPrice(p.price)}</span>${origHTML(p)}</div>
      ${cb ? `<span class="pill pill-amber">💰 Hoàn ${fmtPrice(cb)}</span>
      <div class="earn">Chỉ còn ~<b>${fmtPrice(p.price - cb)}</b> sau hoàn</div>` : '<div class="earn">Chưa có hoàn tiền</div>'}
      <div class="meta"><span><span class="star">★</span> ${p.rating || '–'}</span><span>Đã bán ${fmtSales(p.sales)}</span></div>
    </div>
  </article>`;
}
const favList = () => [...state.favs.values()];
function productOf(card) { return card.dataset.src === 'f' ? favList()[card.dataset.i] : state.items[card.dataset.i]; }

function onGridClick(e) {
  const card = e.target.closest('.card');
  if (!card) return;
  const p = productOf(card);
  if (!p) return;
  const favBtn = e.target.closest('[data-fav]');
  if (favBtn) return toggleFav(p);
  openProduct(p);
}
function onGridKey(e) {
  if ((e.key === 'Enter' || e.key === ' ') && e.target.classList.contains('card')) { e.preventDefault(); openProduct(productOf(e.target)); }
}
['#grid', '#favGrid'].forEach((s) => { $(s).addEventListener('click', onGridClick); $(s).addEventListener('keydown', onGridKey); });

/* ===================== Yêu thích ===================== */
function updateFavCount() {
  const n = state.favs.size || '';
  $('#favCountTop').textContent = n;
  $('#favCountBottom').textContent = n;
}
function syncFavButtons(id) {
  const on = state.favs.has(id);
  $$(`.card[data-id="${CSS.escape(id)}"] [data-fav], [data-fav-modal="${CSS.escape(id)}"]`).forEach((b) => {
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', String(on));
    b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop');
    if (b.dataset.favModal) b.innerHTML = `${icon('heart')} ${on ? 'Đã lưu' : 'Lưu'}`;
  });
}
async function toggleFav(p) {
  const was = state.favs.has(p.id);
  // Cập nhật giao diện trước cho nhanh, lỗi thì hoàn lại
  if (was) state.favs.delete(p.id); else state.favs = new Map([[p.id, { ...p, savedAt: Date.now() }], ...state.favs]);
  updateFavCount(); syncFavButtons(p.id);
  if (state.view === 'favorites') renderFavs();
  try {
    if (was) await api(`/api/favorites/${encodeURIComponent(p.id)}`, { method: 'DELETE' });
    else await api('/api/favorites', { body: { product: p } });
    toast(was ? 'Đã bỏ khỏi Yêu thích' : '❤️ Đã lưu vào Yêu thích');
  } catch (err) {
    if (was) state.favs.set(p.id, p); else state.favs.delete(p.id);
    updateFavCount(); syncFavButtons(p.id);
    if (state.view === 'favorites') renderFavs();
    if (!err.handled) toast('Lỗi: ' + esc(err.message));
  }
}
function renderFavs() {
  const list = favList();
  $('#favGrid').innerHTML = list.length
    ? list.map((p, i) => cardHTML(p, i, 'f')).join('')
    : emptyHTML('💚', 'Chưa có sản phẩm yêu thích', 'Bấm ♥ trên sản phẩm để lưu lại và tạo link sau.', 'Khám phá sản phẩm', 'discover');
}

/* ===================== Popup sản phẩm & tạo link ===================== */
function caption(p, link) {
  return `🔥 ${p.name}\n💰 Giá chỉ ${fmtPrice(p.price)}${origPrice(p) > p.price ? ` (giá gốc ${fmtPrice(origPrice(p))}, giảm ${p.discount}%)` : ''}\n👉 Mua ngay: ${link}`;
}
function openProduct(p) {
  const cb = p.cashback || 0;
  const fav = state.favs.has(p.id);
  $('#modalBody').innerHTML = `
    <div class="p-top">
      <img src="${esc(p.image)}" alt="" />
      <div>
        <div class="p-name">${esc(p.name)}</div>
        <div class="p-price">
          <span class="price">${fmtPrice(p.price)}${p.priceMax > p.price ? ' – ' + fmtPrice(p.priceMax) : ''}</span>
          ${p.discount ? `<span class="pill pill-teal">-${p.discount}%</span>` : ''}
          ${origHTML(p)}
        </div>
        <div class="p-meta">${p.shop ? `<span>🏪 ${esc(p.shop)}</span>` : ''}<span><span class="star">★</span> ${p.rating || '–'}</span><span>Đã bán ${fmtSales(p.sales)}</span></div>
        <button type="button" class="btn ghost sm fav ${fav ? 'on' : ''}" data-fav-modal="${esc(p.id)}" style="margin-top:10px">${icon('heart')} ${fav ? 'Đã lưu' : 'Lưu'}</button>
      </div>
    </div>
    ${cb ? `<div class="earn-box"><span class="ico">💰</span><div><b>Hoàn lại ~${fmtPrice(cb)}</b><span>khi mua qua link LinkDeal · giá thực trả chỉ còn ~${fmtPrice(p.price - cb)}</span></div></div>`
      : '<div class="earn-box"><span class="ico">🛒</span><div><b>Sản phẩm chưa có hoàn tiền</b><span>Bạn vẫn có thể tạo link để mua như bình thường.</span></div></div>'}
    <ol class="how small muted">
      <li>Bấm <b>Tạo link mua hàng</b> rồi <b>Mua ngay trên Shopee</b>.</li>
      <li>Đặt hàng trong cùng lần mở link (không thoát ra tìm lại sản phẩm).</li>
      <li>Tiền hoàn được ghi nhận khi đơn giao thành công, không hoàn/hủy.</li>
    </ol>
    ${state.linked.has(p.id) ? '<p class="small muted">✓ Bạn đã tạo link cho sản phẩm này trước đây (xem trong Lịch sử).</p>' : ''}
    <div class="actions">
      <button class="btn ghost" value="cancel">Để sau</button>
      <button id="confirmBtn" type="button" class="btn primary lg">${icon('link').replace('<svg', '<svg width="18" height="18"')} Tạo link mua hàng</button>
    </div>`;
  $('#modal').showModal();
  $('#confirmBtn').focus();
  $('#confirmBtn').addEventListener('click', () => createLink(p));
  $('[data-fav-modal]').addEventListener('click', () => toggleFav(p));
}

async function createLink(p) {
  const btn = $('#confirmBtn');
  busy(btn, true, 'Đang tạo link…');
  try {
    const r = await api('/api/link', {
      body: { url: p.productLink, product: { id: p.id, name: p.name, price: p.price, discount: p.discount, cashback: p.cashback, image: p.image } },
    });
    renderStats(r.stats);
    markLinked(p.id);
    showResult(p, r.shortLink);
  } catch (err) {
    if (err.handled) return;
    busy(btn, false);
    toast('Lỗi: ' + esc(err.message));
  }
}
function markLinked(id) {
  $$(`.card[data-id="${CSS.escape(id)}"] .tags`).forEach((t) => {
    if (!t.querySelector('.done')) t.insertAdjacentHTML('beforeend', '<span class="tag done">✓ Đã tạo link</span>');
  });
}

function showResult(p, link) {
  const s = state.stats;
  const cap = caption(p, link);
  $('#modalBody').innerHTML = `
    <div class="success">
      <div class="check">${icon('check')}</div>
      <h2>Link mua hàng đã sẵn sàng!</h2>
      <p class="muted small">${p.cashback ? `Mua qua link này để được hoàn ~<b>${fmtPrice(p.cashback)}</b>` : 'Đã lưu vào lịch sử'}${s && s.streak > 1 ? ` · 🔥 chuỗi ${s.streak} ngày` : ''}</p>
      <button type="button" class="btn accent lg block" data-act="open" style="margin:14px 0 12px">${icon('external').replace('<svg', '<svg width="18" height="18"')} Mua ngay trên Shopee</button>
      <div class="linkbox">
        <input id="linkOut" readonly value="${esc(link)}" aria-label="Link mua hàng" />
        <button type="button" class="btn primary sm" data-act="copy">${icon('copy').replace('<svg', '<svg width="16" height="16"')} Copy</button>
      </div>
      <p class="small muted" style="margin:8px 0 0">Đang dùng máy tính? Copy link rồi mở trên điện thoại có app Shopee.</p>
      <div class="share-grid two">
        <button type="button" class="btn ghost" data-act="share">${icon('share')}Gửi cho bạn bè</button>
        <button type="button" class="btn ghost" data-act="caption">${icon('text')}Copy kèm nội dung</button>
      </div>
      <div class="actions">
        <button class="btn ghost" value="cancel">Xong</button>
        <button type="button" class="btn primary" data-act="next">Tìm sản phẩm khác</button>
      </div>
    </div>`;
  $('#modalBody .success').addEventListener('click', async (e) => {
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'copy') copyText(link, 'Đã copy link');
    if (act === 'caption') copyText(cap, 'Đã copy link kèm nội dung');
    if (act === 'open') window.open(link, '_blank', 'noopener');
    if (act === 'share') {
      if (navigator.share) { try { await navigator.share({ title: p.name, text: cap }); } catch { /* người dùng hủy */ } }
      else copyText(cap, 'Đã copy nội dung để chia sẻ');
    }
    if (act === 'next') { $('#modal').close(); location.hash = '#discover'; setTimeout(() => $('#q').focus(), 50); }
  });
  copyText(link, 'Đã tự động copy link'); // tiện: copy luôn
}

/* ===================== Mã khuyến mãi ===================== */
const vou = { items: [], type: '', skew: 0 }; // skew: lệch giờ giữa server và máy khách
const VOU_TYPES = { amount: 'Giảm tiền', percent: 'Giảm %', freeship: 'Freeship', coin: 'Hoàn xu' };
const vouNow = () => Date.now() + vou.skew;
async function loadVouchers() {
  if (!vou.items.length) $('#vouList').innerHTML = '<div class="skeleton" style="height:130px"></div>'.repeat(3);
  try {
    const r = await api('/api/vouchers');
    vou.items = r.items;
    vou.skew = r.now - Date.now();
    renderVouchers();
  } catch (e) {
    if (!e.handled) $('#vouList').innerHTML = emptyHTML('⚠️', 'Không tải được mã khuyến mãi', esc(e.message));
  }
}
const vouTime = (t) => new Date(t).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' });
function vouLeft(ms) {
  const m = Math.ceil(ms / 60e3);
  return m < 60 ? `Còn ${m} phút` : m < 48 * 60 ? `Còn ${Math.floor(m / 60)} giờ` : `Còn ${Math.floor(m / 1440)} ngày`;
}
function renderVouchers() {
  const now = vouNow();
  vou.items = vou.items.filter((v) => v.expiresAt > now); // hết hạn khi đang mở trang thì bỏ luôn
  const types = Object.keys(VOU_TYPES).filter((t) => vou.items.some((v) => v.type === t));
  if (!types.includes(vou.type)) vou.type = '';
  $('#vouChips').hidden = types.length < 2;
  $('#vouChips').innerHTML = [['', 'Tất cả'], ...types.map((t) => [t, VOU_TYPES[t]])]
    .map(([t, l]) => `<button type="button" class="chip${t === vou.type ? ' on' : ''}" data-vtype="${t}" aria-pressed="${t === vou.type}">${l}</button>`).join('');
  if (!vou.items.length) {
    $('#vouList').innerHTML = emptyHTML('🎟️', 'Chưa có mã khuyến mãi', 'Mã mới sẽ hiện ở đây, bạn quay lại sau nhé.', 'Khám phá sản phẩm', 'discover');
    return;
  }
  $('#vouList').innerHTML = vou.items.filter((v) => !vou.type || v.type === vou.type).map((v) => {
    const wait = v.startAt && v.startAt > now;
    const out = !v.mine && v.left === 0;
    const left = v.expiresAt - now;
    const main = { amount: `Giảm ${fmtPrice(v.value)}`, percent: `Giảm ${v.value}%`, freeship: 'Miễn phí vận chuyển', coin: `Hoàn ${v.value}% xu` }[v.type];
    const cond = [v.maxDiscount ? `Tối đa ${fmtPrice(v.maxDiscount)}` : '', v.minSpend ? `Đơn từ ${fmtPrice(v.minSpend)}` : 'Mọi đơn hàng'].filter(Boolean).join(' · ');
    return `<article class="vou${wait || out ? ' wait' : ''}">
      <div class="vou-top"><h3>${main}</h3>${v.hot ? '<span class="pill pill-amber">Nổi bật</span>' : ''}</div>
      <p class="vou-cond">${cond}</p>
      ${v.scope ? `<p class="vou-scope">${esc(v.scope)}</p>` : ''}
      ${v.note ? `<p class="muted small">${esc(v.note)}</p>` : ''}
      <p class="vou-time${!wait && left < 3 * 3600e3 ? ' soon' : ''}">${wait ? `Dùng được từ ${vouTime(v.startAt)}` : `${vouLeft(left)} · hết hạn ${vouTime(v.expiresAt - 1)}`}</p>
      ${v.maxUses ? `<p class="vou-time">${out ? 'Đã hết lượt' : `Còn ${v.left.toLocaleString('vi-VN')} / ${v.maxUses.toLocaleString('vi-VN')} lượt${v.mine ? ' · Bạn đã lấy mã này' : ''}`}</p>` : ''}
      <div class="vou-act">${!v.code ? `<button type="button" class="btn primary block" data-vclaim="${esc(v.id)}"${out || wait ? ' disabled' : ''}>${out ? 'Hết lượt' : wait ? 'Chưa đến giờ' : 'Lấy mã'}</button>` : `<code>${esc(v.code)}</code>
        <button type="button" class="btn ghost sm" data-vcopy="${esc(v.id)}">${icon('copy')} Copy mã</button>`}
        ${v.link && !wait ? `<a class="btn primary sm" data-vuse="${esc(v.id)}" href="${esc(v.link)}" target="_blank" rel="noopener noreferrer">Dùng ngay</a>` : ''}</div>
    </article>`;
  }).join('');
}
$('#vouChips').addEventListener('click', (e) => { const b = e.target.closest('[data-vtype]'); if (b) { vou.type = b.dataset.vtype; renderVouchers(); } });
// Lấy / copy / dùng mã đều tính 1 lượt cho khách này (server chỉ tính lần đầu)
async function claimVoucher(id) {
  const { item } = await api('/api/vouchers/claim', { body: { id } });
  vou.items = vou.items.map((x) => (x.id === id ? item : x));
  return item;
}
$('#vouList').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-vclaim]');
  if (b) {
    b.disabled = true;
    try {
      const v = await claimVoucher(b.dataset.vclaim);
      renderVouchers();
      copyText(v.code, `Đã lấy và copy mã ${esc(v.code)}`);
    } catch (err) { if (!err.handled) { toast(esc(err.message)); loadVouchers(); } }
    return;
  }
  const c = e.target.closest('[data-vcopy], [data-vuse]');
  if (!c) return;
  const v = vou.items.find((x) => x.id === (c.dataset.vcopy || c.dataset.vuse));
  if (!v) return;
  if (c.dataset.vcopy) copyText(v.code, `Đã copy mã ${esc(v.code)}`);
  if (!v.mine) claimVoucher(v.id).catch(() => {}); // mã không giới hạn: chỉ để đếm
});
setInterval(() => { if (state.phone && state.view === 'vouchers' && vou.items.length && !document.hidden) renderVouchers(); }, 30e3);

/* ===================== Lịch sử link ===================== */
const hist = { offset: 0, items: [], total: 0 };
async function openHistory() {
  Object.assign(hist, { offset: 0, items: [], total: 0 });
  $('#historyList').innerHTML = '<div class="skeleton" style="height:80px"></div>'.repeat(3);
  await loadHistory();
}
async function loadHistory() {
  busy($('#historyMore'), true, 'Đang tải…');
  try {
    const r = await api(`/api/links?offset=${hist.offset}&limit=40`);
    hist.items.push(...r.items);
    hist.offset += r.items.length;
    hist.total = r.total;
    renderHistory();
  } catch (e) {
    if (!e.handled) $('#historyList').innerHTML = emptyHTML('⚠️', 'Không tải được lịch sử', esc(e.message));
  } finally { busy($('#historyMore'), false); }
}
function dayLabel(t) {
  const d = new Date(t), today = new Date();
  const diff = Math.round((new Date(today.toDateString()) - new Date(d.toDateString())) / 864e5);
  return diff === 0 ? 'Hôm nay' : diff === 1 ? 'Hôm qua' : d.toLocaleDateString('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit' });
}
function renderHistory() {
  const f = $('#historyFilter').value.trim().toLowerCase();
  const list = f ? hist.items.filter((h) => `${h.name} ${h.shortLink}`.toLowerCase().includes(f)) : hist.items;
  $('#historyTotal').textContent = hist.total ? `(${hist.total})` : '';
  $('#historyMore').hidden = hist.offset >= hist.total;
  if (!hist.items.length) {
    $('#historyList').innerHTML = emptyHTML('🔗', 'Chưa có link nào', 'Tạo link đầu tiên của bạn – chỉ mất 1 chạm.', 'Khám phá sản phẩm', 'discover');
    return;
  }
  if (!list.length) { $('#historyList').innerHTML = emptyHTML('🔍', 'Không có link khớp bộ lọc', ''); return; }
  let last = '';
  $('#historyList').innerHTML = list.map((h, i) => {
    const day = dayLabel(h.createdAt);
    const sep = day !== last ? `<div class="day-sep">${day}</div>` : '';
    last = day;
    return `${sep}<div class="hrow" data-id="${esc(h.id)}" style="animation-delay:${Math.min(i, 12) * 20}ms">
      ${h.image ? `<img src="${esc(h.image)}" alt="" loading="lazy" />` : '<div class="noimg"></div>'}
      <div class="hbody">
        <div class="hname">${esc(h.name || h.productLink)}</div>
        <a class="hlink" href="${esc(h.shortLink)}" target="_blank" rel="noopener">${icon('link').replace('<svg', '<svg width="14" height="14"')}${esc(h.shortLink.replace(/^https?:\/\//, ''))}</a>
        <div class="hmeta"><span>${fmtTime(h.createdAt)}</span>${h.price ? `<span>${fmtPrice(h.price)}</span>` : ''}${h.cashback ? `<span class="cb">💰 Hoàn ~${fmtPrice(h.cashback)}</span>` : ''}</div>
      </div>
      <div class="hact">
        <button type="button" class="btn ghost sm" data-act="copy">${icon('copy').replace('<svg', '<svg width="15" height="15"')} Copy</button>
        <button type="button" class="btn ghost sm" data-act="caption">${icon('text').replace('<svg', '<svg width="15" height="15"')} Nội dung</button>
        <button type="button" class="btn ghost sm danger" data-act="del" aria-label="Xóa">${icon('trash').replace('<svg', '<svg width="15" height="15"')}</button>
      </div>
    </div>`;
  }).join('');
}
$('#historyFilter').addEventListener('input', renderHistory);
$('#historyMore').addEventListener('click', loadHistory);
$('#historyList').addEventListener('click', async (e) => {
  const btn = e.target.closest('[data-act]');
  if (!btn) return;
  const h = hist.items.find((x) => x.id === btn.closest('.hrow').dataset.id);
  if (!h) return;
  if (btn.dataset.act === 'copy') return copyText(h.shortLink, 'Đã copy link');
  if (btn.dataset.act === 'caption') return copyText(caption(h, h.shortLink), 'Đã copy link kèm nội dung');
  if (!confirm('Xóa link này khỏi lịch sử?')) return;
  try {
    await api(`/api/links/${encodeURIComponent(h.id)}`, { method: 'DELETE' });
    hist.items = hist.items.filter((x) => x !== h);
    hist.offset--; hist.total--;
    renderHistory();
    api('/api/stats').then(renderStats).catch(() => {});
    toast('Đã xóa link');
  } catch (err) { if (!err.handled) toast('Lỗi: ' + esc(err.message)); }
});

/* =====================================================================
   TÀI KHOẢN
   ===================================================================== */
async function openAccount() {
  const me = await api('/api/me').catch(() => null);
  if (!me) return;
  state.me = { ...state.me, ...me };
  renderAccHead(me);
  renderPayRow(me.bankInfo);
  $('#accountInfo').textContent = `Phiên hết hạn lúc ${me.resetLabel} sáng ${new Date(me.expiresAt).toLocaleDateString('vi-VN')}`;
  $('#pwDone').hidden = true;
  setPwMode(me.hasPassword);
  $('#accountModal').showModal();
  loadDevices();
}
$('#userBtn').addEventListener('click', openAccount);
$('#userBtnBottom').addEventListener('click', openAccount);
$('#accountModal').addEventListener('close', hideAllPasswords);

// Popup đổi mật khẩu (mở từ link trong hộp Tài khoản)
$('#openPwLink').addEventListener('click', (e) => {
  e.preventDefault();
  $('#pwForm').reset();
  $('#pwMsg').hidden = true;
  setPwMode(!!state.me?.hasPassword);
  $('#pwModal').showModal();
  ($('#oldPwRow').hidden ? $('#newPw') : $('#oldPw')).focus();
});
const closePw = () => $('#pwModal').close();
$('#pwClose').addEventListener('click', closePw);
$('#pwCancel').addEventListener('click', closePw);
$('#pwModal').addEventListener('close', hideAllPasswords);

async function loadDevices() {
  $('#deviceList').innerHTML = '<p class="muted small">Đang tải…</p>';
  try {
    const r = await api('/api/devices');
    $('#deviceCount').textContent = `(${r.items.length}/${r.max})`;
    $('#deviceList').innerHTML = r.items.map((d) => `
      <div class="device">
        <span class="dico">${icon(d.type === 'mobile' ? 'phone' : 'monitor')}</span>
        <div><div>${esc(d.name)} ${d.current ? '<span class="pill pill-teal">Thiết bị này</span>' : ''}</div>
          <div class="t">Đăng nhập ${new Date(d.createdAt).toLocaleString('vi-VN')}</div></div>
        ${d.current ? '' : `<button type="button" class="btn ghost sm danger" data-logout="${esc(d.id)}">Đăng xuất</button>`}
      </div>`).join('');
  } catch (e) {
    if (!e.handled) $('#deviceList').innerHTML = `<p class="err small">Lỗi: ${esc(e.message)}</p>`;
  }
}
$('#deviceList').addEventListener('click', async (e) => {
  const btn = e.target.closest('[data-logout]');
  if (!btn || !confirm('Đăng xuất thiết bị này?')) return;
  try {
    await api('/api/devices/logout', { body: { id: btn.dataset.logout } });
    toast('Đã đăng xuất thiết bị');
    loadDevices();
  } catch (err) { if (!err.handled) toast('Lỗi: ' + esc(err.message)); }
});

/* ----- Chỉnh sửa thông tin (số điện thoại + email) ----- */
const digitsOf = (p) => (p || '').replace(/\D/g, '').replace(/^84/, '0');
function renderAccHead(me) {
  $('#accAvatar').textContent = me.phone.slice(-2);
  $('#accPhone').textContent = fmtPhone(me.phone);
  const el = $('#accEmail');
  el.classList.toggle('missing', !me.email);
  el.innerHTML = me.email ? `${icon('mail').replace('<svg', '<svg width="14" height="14" style="vertical-align:-2px"')} ${esc(me.email)}`
    : '⚠️ Chưa có email – bấm "Chỉnh sửa thông tin" để thêm, dùng khi quên mật khẩu.';
}
$('#editProfileBtn').addEventListener('click', () => {
  $('#profileForm').reset();
  $('#profPhone').value = fmtPhone(state.me.phone);
  $('#profEmail').value = state.me.email || '';
  $('#profPhoneNote').hidden = true;
  $('#profileMsg').hidden = true;
  $('#profileModal').showModal();
  (state.me.email ? $('#profPhone') : $('#profEmail')).focus();
});
$('#profPhone').addEventListener('input', () => {
  $('#profPhoneNote').hidden = digitsOf($('#profPhone').value) === digitsOf(state.me.phone);
});
const closeProfile = () => $('#profileModal').close();
$('#profileClose').addEventListener('click', closeProfile);
$('#profileCancel').addEventListener('click', closeProfile);

$('#profileForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const el = $('#profileMsg');
  if (!/^(0|\+?84)[35789]\d{8}$/.test($('#profPhone').value.replace(/[\s.\-()]/g, ''))) return showMsg(el, 'Số điện thoại không hợp lệ.', true);
  if (!$('#profEmail').value.trim() || !$('#profEmail').checkValidity()) return showMsg(el, 'Vui lòng nhập email hợp lệ để lấy lại mật khẩu khi quên.', true);
  const changing = digitsOf($('#profPhone').value) !== digitsOf(state.me.phone);
  if (changing && !confirm(`Đổi số đăng nhập sang ${$('#profPhone').value.trim()}?\nCác thiết bị khác sẽ bị đăng xuất.`)) return;
  const btn = $('#profileBtn');
  busy(btn, true, 'Đang lưu…');
  try {
    const r = await api('/api/account/profile', { body: { phone: $('#profPhone').value, email: $('#profEmail').value } });
    busy(btn, false);
    Object.assign(state.me, { phone: r.phone, email: r.email });
    if (r.phoneChanged) {
      state.phone = r.phone;
      store.set('last_phone', fmtPhone(r.phone).replace(/\s/g, ''));
      $('#userPhone').textContent = fmtPhone(r.phone);
      $('#avatar').textContent = r.phone.slice(-2);
      $('#greet').textContent = `${greeting()}, ${fmtPhone(r.phone)}`;
      loadDevices();
    }
    renderAccHead(state.me);
    closeProfile();
    showMsg($('#pwDone'), r.phoneChanged
      ? `✅ Đã đổi số đăng nhập sang ${esc(fmtPhone(r.phone))}.` + (r.loggedOutOthers ? ` Đã đăng xuất ${r.loggedOutOthers} thiết bị khác.` : '')
      : '✅ Đã lưu thông tin.', false);
  } catch (err) {
    busy(btn, false);
    if (!err.handled) showMsg(el, esc(err.message), true);
  }
});

/* ----- Thông tin thanh toán (nhận tiền hoàn) ----- */
// Danh mục phương thức lấy từ server (/api/me → payMethods); dự phòng khi chưa có
const PAY_FALLBACK = [
  { key: 'bank', label: 'Ngân hàng', sub: 'Chuyển khoản vào tài khoản ngân hàng', icon: 'card', form: 'bank', supported: true },
  { key: 'momo', label: 'Ví MoMo', sub: 'Nhận qua số điện thoại MoMo', icon: 'phone', form: 'wallet', supported: true },
];
const payCatalog = () => (Array.isArray(state.me?.payMethods) && state.me.payMethods.length ? state.me.payMethods : PAY_FALLBACK);
const payDef = (k) => payCatalog().find((m) => m.key === k) || { key: k, label: k, icon: 'card', form: 'wallet', supported: false };
const isBankForm = (k) => payDef(k).form === 'bank';
const payOkNames = () => { const n = payCatalog().filter((m) => m.supported).map((m) => `<b>${esc(m.label)}</b>`); return n.length > 1 ? n.slice(0, -1).join(', ') + ' hoặc ' + n[n.length - 1] : n.join(''); };
function renderPayChooser() {
  const all = payCatalog();
  const card = (m) => m.supported
    ? `<button type="button" class="choose-card" data-choose="${esc(m.key)}"><span class="choose-ico ${esc(m.key)}">${icon(m.icon)}</span><span class="choose-txt"><b>${esc(m.label)}</b><small>${esc(m.sub || '')}</small></span><i>${icon('chevRight')}</i></button>`
    : `<button type="button" class="choose-card soon-card" data-choose="${esc(m.key)}" aria-disabled="true"><span class="choose-ico ${esc(m.key)}">${icon(m.icon)}</span><span class="choose-txt"><b>${esc(m.label)}</b><small>${esc(m.sub || '')}</small></span><em class="soon-badge">Chưa hỗ trợ</em></button>`;
  $('#payChooseOk').innerHTML = all.filter((m) => m.supported).map(card).join('');
  const soon = all.filter((m) => !m.supported);
  $('#payChooseSoon').innerHTML = soon.map(card).join('');
  $('#paySoonGroup').hidden = !soon.length;
}
const maskAcc = (a) => (a.length > 4 ? '•••• ' + a.slice(-4) : a);
function renderPayRow(x) {
  const sub = $('#payInfoSub');
  sub.classList.toggle('missing', !x);
  sub.textContent = x ? `${x.bank || payDef(x.method).label} · ${maskAcc(x.account)} · ${x.holder}` : 'Chưa có – bấm để bổ sung tài khoản nhận tiền hoàn';
}
let payMethod = 'bank';
// Chỉ nhận tiền qua MỘT phương thức; phương thức chưa hỗ trợ: thẻ chọn bị khóa.
function setPayMethod(m) {
  payMethod = m;
  const saved = state.me?.bankInfo;
  const same = saved && saved.method === m;
  // Ô phương thức đã chọn
  $('#payPickedIco').className = 'choose-ico ' + m;
  $('#payPickedIco').innerHTML = icon(payDef(m).icon);
  $('#payPickedName').textContent = payDef(m).label;
  // Đổi sang phương thức khác: ô số tài khoản để trống; về lại phương thức đã lưu: điền lại số cũ
  $('#payAccount').value = same ? saved.account : '';
  const bankForm = isBankForm(m);
  $('#payBank').value = same && bankForm ? saved.bank : '';
  $('#payBankRow').hidden = !bankForm;
  $('#payAccLabel').textContent = bankForm ? 'Số tài khoản' : `Số điện thoại ${payDef(m).label}`;
  $('#payAccount').placeholder = bankForm ? '0123456789' : '0912 345 678';
  $('#payAccount').inputMode = bankForm ? 'numeric' : 'tel';
  $('#payMsg').hidden = true;
  const note = $('#paySwitchNote');
  note.hidden = !saved || same;
  const was = esc(payDef(saved?.method).label), now = esc(payDef(m).label);
  if (!note.hidden) note.innerHTML = `Bạn đang nhận tiền qua <b>${was}</b>. Lưu ${now} sẽ <b>thay thế</b> ${was}.`;
}
// Bước chọn phương thức: lần đầu bắt buộc; bấm "Đổi" để quay lại bước này
function showPayChooser(back) {
  const saved = state.me?.bankInfo;
  renderPayChooser();
  $$('#payChoose [data-choose]').forEach((b) => {
    const cur = b.dataset.choose === (back ? payMethod : saved?.method);
    b.classList.toggle('current', !!cur);
    b.querySelector('.cur-tag')?.remove();
    if (cur) b.querySelector('.choose-txt b').insertAdjacentHTML('beforeend', ' <em class="cur-tag">Đang chọn</em>');
  });
  $('#payChooseBack').hidden = !back;
  $('#paySoonMsg').hidden = true;
  $('#payChoose').hidden = false;
  $('#payMain').hidden = true;
}
function showPayForm() {
  $('#payChoose').hidden = true;
  $('#payMain').hidden = false;
}
$('#payChange').addEventListener('click', () => showPayChooser(true));
$('#payChooseBack').addEventListener('click', () => { showPayForm(); $('#payAccount').focus(); });
$('#payInfoRow').addEventListener('click', (e) => {
  e.preventDefault();
  const x = state.me.bankInfo;
  $('#payForm').reset();
  $('#bankList').innerHTML = (state.me.banks || []).map((b) => `<option value="${esc(b)}"></option>`).join('');
  setPayMethod(x ? x.method : (payCatalog().find((m) => m.supported) || PAY_FALLBACK[0]).key);
  if (x) $('#payHolder').value = x.holder;
  $('#payMsg').hidden = true;
  if (x) showPayForm(); else showPayChooser(false); // lần đầu: chọn phương thức trước
  $('#payModal').showModal();
  if (x) $('#payAccount').focus();
});
$('#payChoose').addEventListener('click', (e) => {
  const b = e.target.closest('[data-choose]');
  if (!b) return;
  // Phương thức chưa hỗ trợ: cảnh báo, không chọn
  if (!payDef(b.dataset.choose).supported) {
    const name = esc(payDef(b.dataset.choose).label);
    showMsg($('#paySoonMsg'), `⚠️ <b>${name}</b> chưa được hỗ trợ. Hiện LinkDeal chỉ chuyển tiền hoàn qua ${payOkNames()}.`, true);
    $('#paySoonMsg').className = 'msg warn small';
    $('#paySoonMsg').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    return;
  }
  $('#paySoonMsg').hidden = true;
  const keepHolder = $('#payHolder').value;
  setPayMethod(b.dataset.choose);
  $('#payHolder').value = keepHolder;
  showPayForm();
  (isBankForm(payMethod) ? $('#payBank') : $('#payAccount')).focus();
});
// Tên chủ tài khoản: in hoa, bỏ dấu ngay khi gõ
$('#payHolder').addEventListener('input', (e) => {
  const i = e.target, pos = i.selectionStart;
  i.value = i.value.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'D').toUpperCase();
  i.setSelectionRange(pos, pos);
});
const closePay = () => $('#payModal').close();
$('#payClose').addEventListener('click', closePay);
$('#payCancel').addEventListener('click', closePay);
$('#payPwModal').addEventListener('close', hideAllPasswords);
const closePayPw = () => $('#payPwModal').close();
$('#payPwClose').addEventListener('click', closePayPw);
$('#payPwCancel').addEventListener('click', () => { closePayPw(); $('#payAccount').focus(); });
let payPending = null; // thông tin chờ xác nhận mật khẩu
async function savePayInfo(body) {
  const r = await api('/api/account/payinfo', { body });
  state.me.bankInfo = r.bankInfo;
  renderPayRow(r.bankInfo);
  closePayPw();
  closePay();
  showMsg($('#pwDone'), r.changed ? '✅ Đã lưu thông tin thanh toán.' : 'Thông tin thanh toán không thay đổi.', false);
}
$('#payForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const el = $('#payMsg');
  const body = { method: payMethod, bank: $('#payBank').value, account: $('#payAccount').value, holder: $('#payHolder').value };
  const bankForm = isBankForm(payMethod);
  if (!bankForm) body.bank = '';
  if (bankForm && body.bank.trim().length < 2) return showMsg(el, 'Chọn hoặc nhập tên ngân hàng.', true);
  if (bankForm && !/^\d{6,19}$/.test(body.account.replace(/[\s.-]/g, ''))) return showMsg(el, 'Số tài khoản gồm 6–19 chữ số.', true);
  if (!bankForm && !/^(0|\+?84)[35789]\d{8}$/.test(body.account.replace(/[\s.\-()]/g, ''))) return showMsg(el, `Số điện thoại ${esc(payDef(payMethod).label)} không hợp lệ.`, true);
  if (body.holder.trim().length < 2) return showMsg(el, 'Nhập tên chủ tài khoản.', true);
  el.hidden = true;
  // Không đổi gì: đóng luôn, không hỏi mật khẩu
  const x = state.me.bankInfo, norm = (v) => v.replace(/[\s.-]/g, '');
  if (x && x.method === payMethod && norm(x.account) === norm(body.account) && x.holder === body.holder.trim().toUpperCase()
    && (!bankForm || x.bank === body.bank.trim())) {
    closePay();
    return showMsg($('#pwDone'), 'Thông tin thanh toán không thay đổi.', false);
  }
  // Tài khoản cũ chưa có mật khẩu: lưu thẳng (không có gì để xác nhận)
  if (!state.me.hasPassword) {
    const btn = $('#payBtn');
    busy(btn, true, 'Đang lưu…');
    try { await savePayInfo(body); } catch (err) { if (!err.handled) showMsg(el, esc(err.message), true); }
    return busy(btn, false);
  }
  payPending = body;
  $('#payReview').innerHTML = `<div><span>Nhận tiền qua</span><b>${esc(payDef(payMethod).label)}</b></div><div><span>${bankForm ? esc(body.bank.trim()) : 'Số ví'}</span><b>${esc(body.account.trim())}</b></div><div><span>Chủ tài khoản</span><b>${esc(body.holder.trim().toUpperCase())}</b></div>`;
  $('#payPwForm').reset();
  $('#payPwMsg').hidden = true;
  $('#payPwModal').showModal();
  $('#payPw').focus();
});
$('#payPwForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const el = $('#payPwMsg'), pw = $('#payPw').value;
  if (!pw) return showMsg(el, 'Nhập mật khẩu để xác nhận.', true);
  const btn = $('#payPwBtn');
  busy(btn, true, 'Đang lưu…');
  try {
    await savePayInfo({ ...payPending, password: pw });
    busy(btn, false);
  } catch (err) {
    busy(btn, false);
    if (err.handled) return;
    showMsg(el, esc(err.message), true);
    if (err.code === 'need_password') { $('#payPw').select(); return; }
    // Lỗi dữ liệu (số tài khoản…): quay về form để sửa
    closePayPw();
    showMsg($('#payMsg'), esc(err.message), true);
  }
});

// Tài khoản cũ chưa có mật khẩu: "Đặt mật khẩu", không hỏi mật khẩu hiện tại
function setPwMode(hasPassword) {
  $('#pwTitle').textContent = hasPassword ? 'Đổi mật khẩu' : 'Đặt mật khẩu';
  $('#openPwLabel').textContent = hasPassword ? 'Đổi mật khẩu' : 'Đặt mật khẩu (tài khoản chưa có mật khẩu)';
  $('#oldPwRow').hidden = !hasPassword;
  $('#oldPw').required = hasPassword;
  $('#pwBtn').textContent = hasPassword ? 'Đổi mật khẩu' : 'Đặt mật khẩu';
}
$('#pwForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const el = $('#pwMsg');
  if ($('#newPw').value.length < 8) return showMsg(el, 'Mật khẩu mới phải có ít nhất 8 ký tự.', true);
  if ($('#newPw').value !== $('#newPw2').value) return showMsg(el, 'Hai mật khẩu mới không khớp.', true);
  const btn = $('#pwBtn');
  busy(btn, true, 'Đang lưu…');
  try {
    const r = await api('/api/auth/change-password', { body: { oldPassword: $('#oldPw').value, newPassword: $('#newPw').value } });
    busy(btn, false);
    state.me.hasPassword = true;
    setPwMode(true);
    $('#pwModal').close();
    showMsg($('#pwDone'), '🔒 Đã lưu mật khẩu mới.' + (r.loggedOutOthers ? ' Các thiết bị khác đã bị đăng xuất.' : ''), false);
    loadDevices();
  } catch (err) {
    busy(btn, false);
    if (!err.handled) showMsg(el, esc(err.message), true);
  }
});

$('#logoutBtn').addEventListener('click', async () => {
  if (!confirm(`Đăng xuất khỏi ${fmtPhone(state.phone)}?`)) return;
  await api('/api/auth/logout', { method: 'POST' }).catch(() => {});
  Object.assign(state, { items: [], q: '', cat: '', discoverLoaded: false, favs: new Map(), linked: new Set() });
  $('#grid').innerHTML = ''; $('#q').value = '';
  showLogin('');
});

/* =====================================================================
   KHỞI ĐỘNG
   ===================================================================== */
(async () => {
  hydrateIcons();
  setupPasswordToggles();
  renderCats();
  renderRecent();
  fetch('/api/status').then((r) => r.json()).then(({ mode, maxDevices, resetLabel, announcement, allowRegister }) => {
    // Thông báo chung từ trang quản trị; người dùng ẩn rồi thì chỉ hiện lại khi nội dung đổi
    if (announcement) {
      $('#announceText').textContent = announcement;
      $('#authAnnounce').textContent = '📣 ' + announcement;
      $('#authAnnounce').hidden = false;
      $('#announce').hidden = localStorage.getItem('announce_hidden') === announcement;
      $('#announceClose').onclick = () => { $('#announce').hidden = true; localStorage.setItem('announce_hidden', announcement); };
    }
    // Tạm ngừng đăng ký mới: ẩn tab Đăng ký
    if (allowRegister === false) $('[data-mode="register"]').hidden = true;
    const el = $('#mode');
    el.textContent = mode === 'mock' ? 'DEMO' : '';
    el.className = 'mode ' + mode;
    $('#rulesHint').textContent = `Mỗi tài khoản đăng nhập tối đa ${maxDevices} thiết bị cùng lúc; thiết bị thứ ${maxDevices + 1} sẽ đăng xuất thiết bị đăng nhập lâu nhất. Phiên tự hết hạn lúc ${resetLabel} sáng mỗi ngày.`;
  }).catch(() => {});

  // Mở từ link "đặt lại mật khẩu" trong email
  const m = location.hash.match(/^#reset=([\w-]+)/);
  if (m) {
    resetToken = m[1];
    history.replaceState(null, '', location.pathname); // xóa mã khỏi thanh địa chỉ
    showLogin('');
    try {
      await api('/api/auth/reset-check', { body: { token: resetToken } });
      setAuthMode('reset');
      $('#resetPw').focus();
    } catch (err) {
      setAuthMode('forgot');
      showMsg($('#forgotMsg'), esc(err.message), true);
    }
    return;
  }

  try { await showApp(await api('/api/me')); }
  catch (e) { if (!e.handled) showLogin(''); }
})();
