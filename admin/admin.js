// Trang quản trị LinkDeal: Doanh thu · Khách hàng · Cài đặt
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = (n) => Math.round(Number(n) || 0).toLocaleString('vi-VN') + '₫';
const int = (n) => Math.round(Number(n) || 0).toLocaleString('vi-VN');
const short = (n) => { // 1.250.000 -> 1,3tr
  n = Number(n) || 0;
  if (Math.abs(n) >= 1e9) return (n / 1e9).toLocaleString('vi-VN', { maximumFractionDigits: 1 }) + 'tỷ';
  if (Math.abs(n) >= 1e6) return (n / 1e6).toLocaleString('vi-VN', { maximumFractionDigits: 1 }) + 'tr';
  if (Math.abs(n) >= 1e3) return Math.round(n / 1e3).toLocaleString('vi-VN') + 'k';
  return String(Math.round(n));
};
// +84912345678 -> 0912 345 678
const phoneVN = (p) => String(p || '').replace(/^\+84(\d{3})(\d{3})(\d{3})$/, '0$1 $2 $3');
const dateVN = (t) => (t ? new Date(t).toLocaleDateString('vi-VN') : '–');
const timeVN = (t) => (t ? new Date(t).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' }) : '–');
// Mật khẩu tạm ngẫu nhiên 10 ký tự (bỏ các ký tự dễ nhầm: 0/O, 1/l/I)
function tempPassword() {
  const A = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from(crypto.getRandomValues(new Uint32Array(10)), (n) => A[n % A.length]).join('');
}

function ago(t) {
  if (!t) return 'Chưa bao giờ';
  const s = (Date.now() - t) / 1000;
  if (s < 60) return 'Vừa xong';
  if (s < 3600) return Math.floor(s / 60) + ' phút trước';
  if (s < 86400) return Math.floor(s / 3600) + ' giờ trước';
  if (s < 30 * 86400) return Math.floor(s / 86400) + ' ngày trước';
  return dateVN(t);
}
const initials = (p) => phoneVN(p).replace(/\D/g, '').slice(-2);

/* ===================== Biểu tượng ===================== */
const ICONS = {
  chart: '<path d="M3 3v18h18"/><path d="M7 16v-5M12 16V8M17 16v-8"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  external: '<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6M15 3h6v6M10 14 21 3"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
  refresh: '<path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/>',
  copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
  eye: '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>',
  flask: '<path d="M9 3h6M10 3v6L4.5 18.5A2 2 0 0 0 6.2 21h11.6a2 2 0 0 0 1.7-2.5L14 9V3"/><path d="M7 15h10"/>',
  plug: '<path d="M12 22v-5M9 8V2M15 8V2M18 8v4a6 6 0 0 1-12 0V8z"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  receipt: '<path d="M4 2v20l3-2 3 2 3-2 3 2 3-2 1 .7V2l-3 2-3-2-3 2-3-2-3 2z"/><path d="M8 8h8M8 12h8M8 16h5"/>',
  wallet: '<path d="M20 7H5a2 2 0 0 1 0-4h13v4"/><path d="M3 5v14a2 2 0 0 0 2 2h15V7"/><circle cx="16" cy="14" r="1.5"/>',
  ticket: '<path d="M3 9V6a1 1 0 0 1 1-1h16a1 1 0 0 1 1 1v3a3 3 0 0 0 0 6v3a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-3a3 3 0 0 0 0-6z"/><path d="M14 5v3M14 11v2M14 16v3"/>',
  target: '<path d="M9 11l3 3 8-8"/><path d="M20 12v6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h9"/>',
  play: '<path d="M7 4v16l13-8Z"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
  bot: '<rect x="4" y="8" width="16" height="12" rx="3"/><path d="M12 8V4M9 13v2M15 13v2M2 13v3M22 13v3"/><circle cx="12" cy="3" r="1"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  send: '<path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/>',
  back: '<path d="M19 12H5M12 19l-7-7 7-7"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  phone: '<rect x="6" y="2" width="12" height="20" rx="2.5"/><path d="M11 18h2"/>',
  monitor: '<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/>',
};
const icon = (n) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n] || ''}</svg>`;
const hydrate = (root = document) => $$('i[data-i]', root).forEach((el) => { if (!el.firstChild) el.innerHTML = icon(el.dataset.i); });
hydrate();

/* ===================== Gọi API, thông báo, hộp hỏi ===================== */
async function api(path, body) {
  const res = await fetch('/api/admin/' + path, body === undefined ? {} : {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && data.code === 'admin_auth') { showGate(true); toast(data.error, true); throw Object.assign(new Error(data.error), { handled: true }); }
  if (!res.ok) throw new Error(data.error || 'Có lỗi xảy ra.');
  return data;
}
function toast(text, err = false) {
  const el = document.createElement('div');
  el.className = 'toast' + (err ? ' err' : '');
  el.textContent = text;
  $('#toasts').append(el);
  setTimeout(() => el.remove(), err ? 6000 : 3500);
}
const fail = (err) => { if (!err.handled) toast(err.message, true); };
function say(el, text, ok = false) { el.textContent = text; el.classList.toggle('ok', ok); }
async function busy(btn, fn) { btn.disabled = true; try { return await fn(); } finally { btn.disabled = false; } }

// Hộp xác nhận (và nhập 1 giá trị). Trả về false nếu hủy, true hoặc giá trị đã nhập nếu đồng ý.
function ask({ title, text = '', ok = 'Đồng ý', cancel = 'Hủy', danger = false, input = null, validate = null }) {
  const dlg = $('#ask');
  $('#askCancel').textContent = cancel;
  $('#askTitle').textContent = title;
  $('#askText').textContent = text;
  $('#askOk').textContent = ok;
  $('#askOk').className = 'btn ' + (danger ? 'danger' : 'primary');
  $('#askInputRow').hidden = !input;
  $('#askMsg').textContent = '';
  if (input) { $('#askLabel').textContent = input.label; $('#askInput').value = input.value || ''; $('#askInput').type = input.type || 'text'; }
  dlg.showModal();
  if (input) $('#askInput').focus(); else $('#askCancel').focus();
  return new Promise((resolve) => {
    const done = (v) => { dlg.close(); cleanup(); resolve(v); };
    const onSubmit = (e) => {
      e.preventDefault();
      if (input) {
        const v = $('#askInput').value.trim();
        const err = validate?.(v);
        if (err) return void ($('#askMsg').textContent = err);
        done(v);
      } else done(true);
    };
    const onCancel = () => done(false);
    const onClose = () => { cleanup(); resolve(false); };
    const cleanup = () => { $('#askForm').removeEventListener('submit', onSubmit); $('#askCancel').removeEventListener('click', onCancel); dlg.removeEventListener('cancel', onClose); };
    $('#askForm').addEventListener('submit', onSubmit);
    $('#askCancel').addEventListener('click', onCancel);
    dlg.addEventListener('cancel', onClose);
  });
}

// Hiện/ẩn mật khẩu
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-eye]');
  if (!b) return;
  const input = document.getElementById(b.dataset.eye) || document.querySelector(`[name="${b.dataset.eye}"]`);
  input.type = input.type === 'password' ? 'text' : 'password';
});
// Menu thả xuống
document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-menu]');
  $$('.menu').forEach((m) => { if (!t || m.id !== t.dataset.menu) m.hidden = true; });
  if (t) $('#' + t.dataset.menu).hidden = !$('#' + t.dataset.menu).hidden;
});

/* ===================== Đăng nhập / thiết lập ===================== */
let setupMode = false;
let gateTicket = null; // đã đúng mật khẩu, đang chờ mã xác thực 2 bước
function gateStep2(on) {
  gateTicket = on || null;
  $('#gatePwRow').hidden = !!on;
  $('#gateCodeRow').hidden = !on;
  $('#gateBackRow').hidden = !on;
  $('#gateHomeRow').hidden = !!on;
  $('#gateTitle').textContent = on ? 'Xác thực 2 bước' : 'Đăng nhập quản trị';
  $('#gateSub').textContent = on ? 'Mở app xác thực (Google Authenticator…) trên điện thoại, nhập mã 6 số của LinkDeal.' : 'Trang riêng dành cho chủ web.';
  $('#gateBtn').textContent = on ? 'Xác nhận' : 'Đăng nhập';
  $('#gateCode').value = '';
  say($('#gateMsg'), '');
  (on ? $('#gateCode') : $('#gatePw')).focus();
}
$('#gateBack').addEventListener('click', (e) => { e.preventDefault(); $('#gatePw').value = ''; gateStep2(false); });
function showGate(configured) {
  setupMode = !configured;
  gateTicket = null;
  $('#gatePwRow').hidden = false; $('#gateCodeRow').hidden = true; $('#gateBackRow').hidden = true; $('#gateHomeRow').hidden = false;
  $('#app').hidden = true;
  $('#gate').hidden = false;
  $('#gateTitle').textContent = setupMode ? 'Thiết lập quản trị' : 'Đăng nhập quản trị';
  $('#gateSub').textContent = setupMode
    ? 'Lần đầu sử dụng: nhập mã thiết lập (ADMIN_SETUP_CODE trong .env, hoặc mã in trong cửa sổ chạy server) và đặt mật khẩu quản trị.'
    : 'Trang riêng dành cho chủ web.';
  $('#codeRow').hidden = !setupMode;
  $('#gatePw2Row').hidden = !setupMode;
  $('#gatePw').autocomplete = setupMode ? 'new-password' : 'current-password';
  $('#gateBtn').textContent = setupMode ? 'Tạo mật khẩu & vào trang quản trị' : 'Đăng nhập';
  say($('#gateMsg'), '');
  (setupMode ? $('#setupCode') : $('#gatePw')).focus();
}
$('#gateForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const msg = $('#gateMsg');
  if (gateTicket) {
    const code = $('#gateCode').value.trim();
    if (!code) return say(msg, 'Nhập mã 6 số trong app xác thực.');
    return busy($('#gateBtn'), async () => {
      try {
        const r = await api('login/2fa', { ticket: gateTicket, code });
        $('#gateForm').reset(); gateTicket = null;
        await openApp();
        if (r.usedRecovery) toast(`Đã dùng 1 mã dự phòng, còn ${r.recoveryLeft} mã. Vào Cài đặt → Bảo mật để tạo bộ mã mới nếu sắp hết.`, r.recoveryLeft < 3);
      } catch (err) {
        if (/nhập lại mật khẩu/i.test(err.message)) { gateStep2(false); }
        say(msg, err.message);
      }
    });
  }
  const password = $('#gatePw').value;
  if (setupMode && password !== $('#gatePw2').value) return say(msg, 'Hai mật khẩu chưa khớp.');
  busy($('#gateBtn'), async () => {
    try {
      const r = await api(setupMode ? 'setup' : 'login', setupMode ? { code: $('#setupCode').value, password } : { password });
      if (r.need2fa) return gateStep2(r.ticket);
      $('#gateForm').reset();
      await openApp();
    } catch (err) { say(msg, err.message); }
  });
});
$('#logoutBtn').addEventListener('click', async () => {
  await api('logout', {}).catch(() => {});
  showGate(true);
});

/* ===================== Phân trang (50 dòng/trang, server cắt trang) ===================== */
// Trang hiện tại của từng bảng; đổi bộ lọc / tìm kiếm thì về trang 1
const pg = { orders: 1, customers: 1, refunds: 1, ledger: 1, vouchers: 1, botRuns: 1 };
function pagerHtml(key, r, unit = 'dòng') {
  if (!r || r.total <= r.limit) return r && r.total ? `<div class="pager"><span class="pager-info">${int(r.total)} ${unit}</span></div>` : '';
  const { page, pages, limit, total } = r;
  const from = (page - 1) * limit + 1, to = Math.min(total, page * limit);
  // Số trang: 1 … (trang-1) trang (trang+1) … cuối
  const nums = [...new Set([1, page - 1, page, page + 1, pages])].filter((n) => n >= 1 && n <= pages).sort((a, b) => a - b);
  const btns = [];
  nums.forEach((n, i) => {
    if (i && n - nums[i - 1] > 1) btns.push('<span class="pager-gap">…</span>');
    btns.push(`<button type="button" data-page="${n}" data-pager="${key}"${n === page ? ' aria-current="page"' : ''}>${n}</button>`);
  });
  return `<nav class="pager" aria-label="Phân trang">
    <span class="pager-info">${int(from)}–${int(to)} / ${int(total)} ${unit}</span>
    <span class="pager-btns">
      <button type="button" data-page="${page - 1}" data-pager="${key}" ${page <= 1 ? 'disabled' : ''} aria-label="Trang trước">‹ Trước</button>
      ${btns.join('')}
      <button type="button" data-page="${page + 1}" data-pager="${key}" ${page >= pages ? 'disabled' : ''} aria-label="Trang sau">Sau ›</button>
    </span></nav>`;
}
const PAGER_LOAD = { orders: () => loadOrders(), customers: () => loadCustomers(), refunds: () => loadRefunds(), ledger: () => loadRefunds(), vouchers: () => loadVouchers(), botRuns: () => loadBotRuns() };
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-pager]');
  if (!b || b.disabled) return;
  const key = b.dataset.pager;
  pg[key] = Math.max(1, Number(b.dataset.page) || 1);
  const box = b.closest('.card') || b.closest('section');
  PAGER_LOAD[key]().then(() => { if (box && box.getBoundingClientRect().top < 0) box.scrollIntoView({ block: 'start' }); });
});
// Lấy hết các trang (để xuất CSV)
const fetchAll = (path) => api(path + (path.includes('?') ? '&' : '?') + 'limit=all');

/* ===================== Điều hướng ===================== */
let current = null; // cấu hình đang lưu
const loaded = {};
// Vị trí cuộn của từng trang: quay lại danh sách thì về đúng chỗ đang xem
const scrollPos = {};
let lastView = null, inAppNav = false;
function route() {
  if ($('#app').hidden) return;
  const [view, sub] = (location.hash.slice(1) || 'revenue').split('/');
  const v = ['revenue', 'customers', 'customer', 'refunds', 'vouchers', 'missions', 'bots', 'settings'].includes(view) ? view : 'revenue';
  if (lastView) scrollPos[lastView] = window.scrollY;
  const prev = lastView;
  lastView = v;
  $$('.view').forEach((el) => { el.hidden = el.dataset.view !== v; });
  const nav = v === 'customer' ? 'customers' : v;
  $$('[data-nav]').forEach((a) => { if (a.dataset.nav === nav) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  document.title = { revenue: 'Doanh thu', customers: 'Khách hàng', customer: 'Chi tiết khách', refunds: 'Quản lý hoàn trả', vouchers: 'Mã khuyến mãi', missions: 'Nhiệm vụ', bots: 'BOT', settings: 'Cài đặt' }[v] + ' – LinkDeal Quản trị';
  if (v === 'customer') {
    if (prev && prev !== 'customer') inAppNav = true;
    loadCustomerPage('+' + String(sub || '').replace(/\D/g, ''));
    return window.scrollTo(0, 0);
  }
  if (v !== 'missions' || !sub) requestAnimationFrame(() => window.scrollTo(0, scrollPos[v] || 0));
  if (v === 'settings') {
    const s = ['general', 'shopee', 'cashback', 'mail', 'backup', 'security'].includes(sub) ? sub : 'general';
    if (s === 'backup') loadBackups();
    $$('.settings-body > .card').forEach((f) => { f.hidden = f.dataset.sub !== s; });
    $$('.subnav a').forEach((a) => a.setAttribute('aria-current', String(a.dataset.sub === s)));
  }
  if (v !== 'bots' || sub !== 'claude') mcpToken = '';
  if (v === 'missions') { loadMissions(sub || ''); if (sub) window.scrollTo(0, 0); return; }
  if (v === 'bots') { showBotTab(sub); loaded.bots = false; } // BOT có thể vừa tự làm việc
  if (v === 'vouchers') loaded.vouchers = false; // luôn tải lại: mã hết hạn bị xóa theo thời gian
  if (!loaded[v]) { loaded[v] = true; ({ revenue: loadRevenue, customers: loadCustomers, refunds: loadRefunds, vouchers: loadVouchers, bots: loadBots, settings: loadSettings })[v](); }
}
window.addEventListener('hashchange', route);

async function openApp() {
  $('#gate').hidden = true;
  $('#app').hidden = false;
  for (const k in loaded) delete loaded[k];
  await loadSettings(); // cần cho thanh trạng thái và ví dụ hoàn tiền
  loaded.settings = true;
  route();
  api('refunds?filter=owed').then((r) => setRefundBadge(r.stats.readyCustomers)).catch(() => {});
  api('bots/ops').then((r) => setBotBadge(r.pending.length)).catch(() => {});
}

/* ===================== DOANH THU ===================== */
let range = '30';
function rangeBounds(r) {
  // Mốc theo giờ VN (UTC+7)
  const vnMidnight = (y, m, d) => Date.UTC(y, m, d) - 7 * 3600e3;
  const vn = new Date(Date.now() + 7 * 3600e3);
  const y = vn.getUTCFullYear(), m = vn.getUTCMonth(), d = vn.getUTCDate();
  if (r === '7') return { from: vnMidnight(y, m, d - 6), to: 0, label: '7 ngày gần nhất' };
  if (r === '30') return { from: vnMidnight(y, m, d - 29), to: 0, label: '30 ngày gần nhất' };
  if (r === 'month') return { from: vnMidnight(y, m, 1), to: 0, label: `Tháng ${m + 1}/${y}` };
  if (r === 'prev') { const pm = new Date(Date.UTC(y, m - 1, 1)); return { from: vnMidnight(y, m - 1, 1), to: vnMidnight(y, m, 1), label: `Tháng ${pm.getUTCMonth() + 1}/${pm.getUTCFullYear()}` }; }
  return { from: 0, to: 0, label: 'Toàn bộ thời gian' };
}
const qs = (o) => Object.entries(o).filter(([, v]) => v !== '' && v != null && v !== 0).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');

$('#rangeSeg').addEventListener('click', (e) => {
  const b = e.target.closest('[data-range]');
  if (!b) return;
  range = b.dataset.range;
  pg.orders = 1;
  $$('#rangeSeg button').forEach((x) => x.setAttribute('aria-checked', String(x === b)));
  loadRevenue();
});

let revenue = null;
async function loadRevenue() {
  const { from, to, label } = rangeBounds(range);
  $('#rangeLabel').textContent = label;
  if (!revenue) $('#kpis').innerHTML = '<div class="skeleton"></div>'.repeat(4);
  try {
    revenue = await api('revenue?' + qs({ from, to }));
    $('#demoWrap').hidden = !revenue.demo && !revenue.totals.orders;
    renderKpis(revenue);
    renderChart(revenue.series);
    renderPayouts(revenue.payouts);
    renderTop(revenue.top, revenue.totals.commission);
    renderSync(revenue.sync);
    loadOrders();
  } catch (err) { fail(err); }
}

function renderKpis({ totals: t }) {
  const s = t.byStatus;
  const margin = t.commission ? Math.round((t.profit / t.commission) * 100) : 0;
  $('#kpis').innerHTML = `
    <div class="kpi hero"><span>Tổng hoa hồng</span><b>${money(t.commission)}</b><small>Từ ${int(t.orders)} đơn hợp lệ</small></div>
    <div class="kpi"><span><i class="sw s1"></i>Lợi nhuận giữ lại</span><b>${money(t.profit)}</b><small>${margin}% hoa hồng</small></div>
    <div class="kpi"><span><i class="sw s2"></i>Hoàn cho khách</span><b>${money(t.cashback)}</b><small>Theo tỉ lệ lúc nhập đơn</small></div>
    <div class="kpi"><span>Doanh số đơn hàng</span><b>${money(t.gmv)}</b><small>Giá trị đơn khách đã mua</small></div>
    <div class="kpi"><span>Đơn hoàn thành</span><b>${int(s.completed.orders)}</b>
      <small>${int(s.pending.orders)} chờ duyệt · ${int(s.cancelled.orders)} đã hủy</small></div>`;
}

/* ---------- Biểu đồ cột chồng: lợi nhuận (dưới) + hoàn cho khách (trên) ---------- */
function niceMax(v) {
  if (v <= 0) return 1000;
  const p = 10 ** Math.floor(Math.log10(v));
  return [1, 2, 2.5, 5, 10].map((k) => k * p).find((x) => x >= v);
}
function renderChart(series) {
  const box = $('#chart');
  const hasData = series.some((d) => d.commission > 0);
  if (!hasData) {
    box.innerHTML = '<div class="empty-chart"><div><b>Chưa có đơn trong khoảng này</b><br>Nhập báo cáo đơn hàng từ Shopee Affiliate để xem doanh thu.</div></div>';
    $('#chartTable').innerHTML = '';
    return;
  }
  const W = box.clientWidth || 800, H = box.clientHeight || 260;
  const pad = { l: 48, r: 8, t: 10, b: 26 };
  const iw = W - pad.l - pad.r, ih = H - pad.t - pad.b;
  const max = niceMax(Math.max(...series.map((d) => d.commission)));
  const n = series.length;
  const step = iw / n;
  const bw = Math.max(2, Math.min(28, step * 0.62));
  const y = (v) => pad.t + ih - (v / max) * ih;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((k) => k * max);
  const labelEvery = Math.ceil(n / Math.max(2, Math.floor(iw / 64)));
  const r = Math.min(4, bw / 2);
  let svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Biểu đồ hoa hồng theo ngày"><g class="grid">`;
  for (const t of ticks) svg += `<line x1="${pad.l}" x2="${W - pad.r}" y1="${y(t)}" y2="${y(t)}" class="${t === 0 ? 'base' : ''}"/><text x="${pad.l - 8}" y="${y(t) + 4}" text-anchor="end">${short(t)}</text>`;
  svg += '</g>';
  series.forEach((d, i) => {
    const cx = pad.l + step * i + step / 2, x = cx - bw / 2;
    const profit = d.commission - d.cashback;
    const hP = (profit / max) * ih, hC = (d.cashback / max) * ih;
    const gap = hP > 0 && hC > 0 ? 2 : 0; // khe 2px giữa 2 phần
    const base = pad.t + ih;
    if (hP > 0) {
      // phần dưới: bo góc trên chỉ khi không có phần trên
      svg += hC > 0 ? `<rect class="b1" x="${x}" y="${base - hP}" width="${bw}" height="${hP}"/>` : roundTop('b1', x, base - hP, bw, hP, r);
    }
    if (hC > 0) svg += roundTop('b2', x, base - hP - gap - hC, bw, Math.max(1, hC), r);
    if (i % labelEvery === 0) svg += `<text x="${cx}" y="${H - 8}" text-anchor="middle">${d.date.slice(8, 10)}/${d.date.slice(5, 7)}</text>`;
    svg += `<rect class="hit" data-i="${i}" x="${pad.l + step * i}" y="${pad.t}" width="${step}" height="${ih}"/>`;
  });
  box.innerHTML = svg + '</svg>';
  // Bảng dữ liệu (cho người không xem được màu / muốn số chính xác)
  $('#chartTable').innerHTML = `<table><thead><tr><th>Ngày</th><th class="r">Đơn</th><th class="r">Hoa hồng</th><th class="r">Lợi nhuận</th><th class="r">Hoàn cho khách</th></tr></thead><tbody>${
    series.filter((d) => d.orders).reverse().map((d) => `<tr><td>${d.date.split('-').reverse().join('/')}</td><td class="r">${int(d.orders)}</td><td class="r">${money(d.commission)}</td><td class="r">${money(d.commission - d.cashback)}</td><td class="r">${money(d.cashback)}</td></tr>`).join('')
  }</tbody></table>`;
  box._series = series;
}
function roundTop(cls, x, y, w, h, r) {
  r = Math.min(r, h);
  return `<path class="${cls}" d="M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z"/>`;
}
const tip = $('#tip');
$('#chart').addEventListener('pointermove', (e) => {
  const hit = e.target.closest('.hit');
  $$('#chart .hit.on').forEach((h) => h !== hit && h.classList.remove('on'));
  if (!hit) return void (tip.hidden = true);
  hit.classList.add('on');
  const d = $('#chart')._series[hit.dataset.i];
  tip.innerHTML = `<b>${d.date.split('-').reverse().join('/')}</b>
    <div class="r"><span><i class="sw s1"></i>Lợi nhuận</span><em>${money(d.commission - d.cashback)}</em></div>
    <div class="r"><span><i class="sw s2"></i>Hoàn cho khách</span><em>${money(d.cashback)}</em></div><hr>
    <div class="r"><span>Hoa hồng</span><em>${money(d.commission)}</em></div>
    <div class="r"><span>Số đơn</span><em>${int(d.orders)}</em></div>`;
  tip.hidden = false;
  const tw = tip.offsetWidth, th = tip.offsetHeight;
  let x = e.clientX + 14, yy = e.clientY - th - 10;
  if (x + tw > innerWidth - 8) x = e.clientX - tw - 14;
  if (yy < 8) yy = e.clientY + 16;
  tip.style.left = x + 'px'; tip.style.top = yy + 'px';
});
window.addEventListener('scroll', () => { tip.hidden = true; }, { passive: true });
$('#chart').addEventListener('pointerleave', () => { tip.hidden = true; $$('#chart .hit.on').forEach((h) => h.classList.remove('on')); });
$('#tableToggle').addEventListener('click', (e) => {
  const on = e.currentTarget.getAttribute('aria-pressed') !== 'true';
  e.currentTarget.setAttribute('aria-pressed', String(on));
  e.currentTarget.textContent = on ? 'Xem biểu đồ' : 'Xem dạng bảng';
  $('#chart').hidden = on; $('#chartTable').hidden = !on;
});
let resizeT;
window.addEventListener('resize', () => { clearTimeout(resizeT); resizeT = setTimeout(() => revenue && !$('[data-view=revenue]').hidden && renderChart(revenue.series), 150); });

function renderPayouts(p) {
  $('#payoutSub').textContent = `Tiền hoàn của đơn đã hoàn thành, chưa chuyển cho khách. Đủ ${money(p.min)} mới trả.`;
  if (!p.items.length) {
    $('#payouts').innerHTML = `<div class="empty"><div class="ico"><i data-i="wallet"></i></div><b>Không có khách nào còn phải trả</b><p>Khi đơn của khách chuyển sang "Hoàn thành", số tiền hoàn sẽ hiện ở đây.</p></div>`;
    return hydrate($('#payouts'));
  }
  $('#payouts').innerHTML = `<ul class="list">${p.items.slice(0, 8).map((x) => `
    <li>
      <div class="grow"><div class="t1">${phoneVN(x.phone)}</div><div class="t2">${int(x.orders)} đơn chờ trả từ ${dateVN(x.since)}${x.partial ? ' · đã chuyển ' + money(x.paid) : ''}</div></div>
      <span class="amount">${money(x.amount)}</span>
      ${x.ready ? `<button class="btn primary sm pay-btn" type="button" data-pay="${esc(x.phone)}" data-amount="${x.amount}">Thanh toán</button>`
        : `<span class="wait-min" title="Đủ ${money(p.min)} mới trả">Chưa đủ mức</span>`}</li>`).join('')}</ul>
    <div class="more">Tổng còn phải trả: <b>${money(p.total)}</b> · <a href="#refunds">Mở Quản lý hoàn trả${p.items.length > 8 ? ` (thêm ${p.items.length - 8} khách)` : ''} →</a></div>`;
}
$('#payouts').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-pay]');
  if (!b) return;
  const x = revenue.payouts.items.find((i) => i.phone === b.dataset.pay);
  openPay({ phone: x.phone, owed: x.amount, paid: x.paid || 0, note: '', bankInfo: x.bankInfo, email: x.email });
});

function renderTop(top, totalCommission) {
  if (!top.length) {
    $('#topCustomers').innerHTML = `<div class="empty"><div class="ico"><i data-i="users"></i></div><b>Chưa có dữ liệu</b><p>Đơn có Sub ID khớp tài khoản khách sẽ được tính ở đây.</p></div>`;
    return hydrate($('#topCustomers'));
  }
  const max = top[0].commission || 1;
  $('#topCustomers').innerHTML = `<ul class="list">${top.map((c, i) => `
    <li class="click" data-open="${esc(c.phone)}"><span class="rank">${i + 1}</span>
      <div class="grow"><div class="t1">${phoneVN(c.phone)}</div><div class="t2">${int(c.orders)} đơn · doanh số ${money(c.gmv)}</div>
        <div class="bar-mini"><i data-w="${Math.max(3, (c.commission / max) * 100).toFixed(1)}"></i></div></div>
      <span class="amount">${money(c.commission)}</span></li>`).join('')}</ul>
    <div class="more">${totalCommission ? Math.round((top.reduce((s, c) => s + c.commission, 0) / totalCommission) * 100) : 0}% tổng hoa hồng đến từ ${top.length} khách này</div>`;
  document.querySelectorAll('#topCustomers .bar-mini i').forEach((el) => { el.style.width = el.dataset.w + '%'; }); // CSP chặn style="" viết trong HTML, đặt độ dài bằng JS
}
$('#topCustomers').addEventListener('click', (e) => { const li = e.target.closest('[data-open]'); if (li) openCustomer(li.dataset.open); });

const PAYOUT_PILL = { paid: ' <span class="pill info plain">Đã trả khách</span>', partial: ' <span class="pill info plain">Đã trả khách một phần</span>' };
const STATUS_PILL = { pending: '<span class="pill warn">Chờ duyệt</span>', completed: '<span class="pill ok">Hoàn thành</span>', cancelled: '<span class="pill bad">Đã hủy</span>' };
let orderT;
['input', 'change'].forEach((ev) => { $('#orderQ').addEventListener(ev, () => { clearTimeout(orderT); orderT = setTimeout(() => { pg.orders = 1; loadOrders(); }, 250); }); });
$('#orderStatus').addEventListener('change', () => { pg.orders = 1; loadOrders(); });
async function loadOrders() {
  const { from, to } = rangeBounds(range);
  try {
    const r = await api('orders?' + qs({ from, to, status: $('#orderStatus').value, q: $('#orderQ').value.trim(), page: pg.orders }));
    pg.orders = r.page;
    $('#ordersSub').textContent = `${int(r.total)} dòng · mỗi dòng là một sản phẩm trong đơn.`;
    if (!r.items.length) {
      const filtered = $('#orderStatus').value || $('#orderQ').value.trim();
      $('#orders').innerHTML = filtered
        ? '<div class="empty"><b>Không có đơn phù hợp bộ lọc</b></div>'
        : `<div class="empty"><div class="ico"><i data-i="receipt"></i></div><b>Chưa có đơn hàng</b>
           <p>Vào <b>affiliate.shopee.vn → Báo cáo → Báo cáo đơn hàng</b>, chọn khoảng thời gian, tải file CSV rồi bấm "Nhập báo cáo Shopee".
           Nhập lại file mới bất cứ lúc nào để cập nhật trạng thái đơn.</p>
           <label class="btn primary" for="csvFile"><i data-i="upload"></i>Nhập báo cáo Shopee</label></div>`;
      return hydrate($('#orders'));
    }
    $('#orders').innerHTML = `<div class="table-wrap"><table><thead><tr>
      <th>Thời gian</th><th>Đơn / sản phẩm</th><th>Khách</th><th class="r">Giá trị</th><th class="r">Hoa hồng</th><th class="r">Hoàn cho khách</th><th>Trạng thái</th></tr></thead><tbody>
      ${r.items.map((o) => `<tr>
        <td><div class="t1">${dateVN(o.purchaseTime)}</div><div class="t2">${new Date(o.purchaseTime).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}</div></td>
        <td><div class="t1 clip" title="${esc(o.name)}">${esc(o.name || '(không tên)')}</div><div class="t2">#${esc(o.orderId)}${o.source === 'demo' ? ' · mẫu' : ''}</div></td>
        <td>${o.phone ? `<a href="#" data-open="${esc(o.phone)}">${phoneVN(o.phone)}</a>` : `<span class="t2" title="Sub ID không khớp tài khoản nào">${esc(o.subId || 'Không có Sub ID')}</span>`}</td>
        <td class="r">${money(o.orderValue)}</td><td class="r">${money(o.commission)}</td>
        <td class="r">${o.status === 'cancelled' ? '–' : money(o.cashback)}</td>
        <td>${STATUS_PILL[o.status] || ''}${PAYOUT_PILL[o.payout] || ''}</td></tr>`).join('')}
      </tbody></table></div>${pagerHtml('orders', r)}`;
  } catch (err) { fail(err); }
}
$('#orders').addEventListener('click', (e) => { const a = e.target.closest('[data-open]'); if (a) { e.preventDefault(); openCustomer(a.dataset.open); } });

// Nhập file CSV
$('#csvFile').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  if (file.size > 7_000_000) return toast('File quá lớn (tối đa ~7MB). Hãy tải báo cáo theo từng tháng.', true);
  try {
    const csv = await file.text();
    const r = await api('orders/import', { csv });
    await ask({
      title: '✓ Đã nhập báo cáo',
      text: `${int(r.orders)} dòng đơn (${int(r.added)} mới, ${int(r.updated)} cập nhật). ${int(r.matched)} dòng khớp khách hàng qua Sub ID${r.unmatched ? `, ${int(r.unmatched)} dòng không khớp (đơn từ link không tạo qua LinkDeal)` : ''}.${r.skipped ? ` Bỏ qua ${r.skipped} dòng thiếu mã đơn.` : ''}`,
      ok: 'Xong',
    });
    loaded.customers = false;
    loadRevenue();
  } catch (err) { fail(err); }
});
$('#demoAdd').addEventListener('click', async () => {
  try { const r = await api('orders/demo', {}); toast(`Đã tạo ${r.added} đơn mẫu`); loaded.customers = false; loadRevenue(); } catch (err) { fail(err); }
});
$('#demoClear').addEventListener('click', async () => {
  if (!(await ask({ title: 'Xóa đơn mẫu?', text: 'Chỉ xóa các đơn tạo bằng "Dữ liệu mẫu", không ảnh hưởng đơn nhập từ Shopee.', ok: 'Xóa', danger: true }))) return;
  try { const r = await api('orders/clear-demo', {}); toast(`Đã xóa ${r.removed} đơn mẫu`); loaded.customers = false; loadRevenue(); } catch (err) { fail(err); }
});

/* ===================== KHÁCH HÀNG ===================== */
let customers = [];
let custT;
const custReload = () => { pg.customers = 1; return loadCustomers(); };
$('#custQ').addEventListener('input', () => { clearTimeout(custT); custT = setTimeout(custReload, 250); });
$('#custFilter').addEventListener('change', custReload);
$('#custSort').addEventListener('change', custReload);
async function loadCustomers() {
  try {
    const r = await api('customers?' + qs({ q: $('#custQ').value.trim(), filter: $('#custFilter').value, sort: $('#custSort').value, page: pg.customers }));
    pg.customers = r.page;
    customers = r.items;
    const s = r.stats;
    $('#custStats').innerHTML = `
      <div class="kpi"><span>Tổng khách hàng</span><b>${int(s.all)}</b></div>
      <div class="kpi"><span>Mới trong 7 ngày</span><b>${int(s.new7)}</b></div>
      <div class="kpi"><span>Hoạt động 7 ngày</span><b>${int(s.active7)}</b></div>
      <div class="kpi"><span>Đang bị khóa</span><b>${int(s.disabled)}</b></div>
      <div class="kpi"><span>Đang online</span><b>${int(s.online || 0)}</b></div>`;
    if (!customers.length) {
      $('#custTable').innerHTML = `<div class="empty"><div class="ico"><i data-i="users"></i></div><b>${s.all ? 'Không có khách phù hợp' : 'Chưa có khách hàng'}</b><p>${s.all ? 'Thử từ khóa hoặc bộ lọc khác.' : 'Khách đăng ký ở trang mua sắm sẽ hiện ở đây.'}</p></div>`;
      return hydrate($('#custTable'));
    }
    $('#custTable').innerHTML = `<div class="table-wrap"><table><thead><tr>
      <th>Khách hàng</th><th>Tham gia</th><th>Đăng nhập gần nhất</th><th class="r">Link</th><th class="r">Đơn</th><th class="r">Hoa hồng</th><th class="r">Còn phải trả</th><th>Trạng thái</th></tr></thead><tbody>
      ${customers.map((c) => `<tr class="click" data-open="${esc(c.phone)}" tabindex="0">
        <td><div class="who"><span class="av">${initials(c.phone)}</span><div><div class="t1">${phoneVN(c.phone)}</div><div class="t2">${esc(c.email || 'Chưa có email')}</div></div></div></td>
        <td>${dateVN(c.createdAt)}</td><td><div>${ago(c.lastLoginAt)}</div>${c.lastIp ? `<div class="t2 clip" title="${esc(c.lastDevice)}">${esc(c.lastIp)}${c.lastLoc ? ' · ' + esc(c.lastLoc) : ''}</div>` : ''}</td>
        <td class="r">${int(c.links)}</td><td class="r">${int(c.orders)}</td><td class="r">${money(c.commission)}</td>
        <td class="r">${c.owed ? `<b>${money(c.owed)}</b>` : '–'}</td>
        <td>${c.disabled ? '<span class="pill bad">Đã khóa</span>' : c.devices ? `<span class="pill ok">Online · ${c.devices}</span>` : '<span class="pill">Offline</span>'}</td></tr>`).join('')}
      </tbody></table></div>${pagerHtml('customers', r, 'khách')}`;
  } catch (err) { fail(err); }
}
$('#custTable').addEventListener('click', (e) => { const tr = e.target.closest('[data-open]'); if (tr) openCustomer(tr.dataset.open); });
$('#custTable').addEventListener('keydown', (e) => { if (e.key === 'Enter') { const tr = e.target.closest('[data-open]'); if (tr) openCustomer(tr.dataset.open); } });

$('#exportCsv').addEventListener('click', async () => {
  let all;
  try { all = (await fetchAll('customers?' + qs({ q: $('#custQ').value.trim(), filter: $('#custFilter').value, sort: $('#custSort').value }))).items; } catch (err) { return fail(err); }
  const head = ['So dien thoai', 'Email', 'Ma Sub ID', 'Ngay tham gia', 'Dang nhap gan nhat', 'So link', 'So don', 'Hoa hong', 'Da hoan', 'Can tra hoan', 'Trang thai', 'Ghi chu'];
  const rows = all.map((c) => [phoneVN(c.phone).replace(/\s/g, ''), c.email, c.code, dateVN(c.createdAt), c.lastLoginAt ? timeVN(c.lastLoginAt) : '', c.links, c.orders, c.commission, c.paid, c.owed, c.disabled ? 'Da khoa' : 'Hoat dong', c.note]);
  const csv = '﻿' + [head, ...rows].map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  a.download = `khach-hang-linkdeal-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  toast(`Đã xuất ${all.length} khách hàng`);
});

// ----- Trang chi tiết khách (#customer/84xxxxxxxxx) -----
let detail = null, custTab = 'orders';
function openCustomer(phone, tab) {
  custTab = tab || 'orders';
  const h = '#customer/' + String(phone).replace(/\D/g, '');
  if (location.hash === h) loadCustomerPage(phone); else location.hash = h;
}
async function loadCustomerPage(phone) {
  if (detail?.customer?.phone !== phone) {
    $('#custPage').innerHTML = `<header class="page-head cust-head">${backBtn()}</header><div class="card pad-16"><div class="skeleton"></div><div class="skeleton"></div></div>`;
    hydrate($('#custPage'));
  }
  try {
    const d = await api('customer?' + qs({ phone }));
    if (location.hash.split('/')[1] !== phone.replace(/\D/g, '')) return; // đã chuyển trang khác
    detail = d;
    renderDrawer(custTab);
  } catch (err) {
    if (err.handled) return;
    $('#custPage').innerHTML = `<header class="page-head cust-head">${backBtn()}</header><div class="card"><div class="empty"><p>${esc(err.message)}</p></div></div>`;
    hydrate($('#custPage'));
  }
}
const backBtn = () => '<button class="btn ghost back-btn" type="button" data-back><i data-i="back"></i>Quay lại</button>';
// Quay lại trang trước (danh sách khách, doanh thu, hoàn trả…); mở thẳng link thì về danh sách khách
function goBack() {
  if (inAppNav && history.length > 1) history.back();
  else location.hash = '#customers';
}
// Thông tin nhận tiền hoàn do khách tự khai (ngân hàng / ví)
function bankBlock(b, { copy = true } = {}) {
  if (!b) return '';
  const name = b.method === 'bank' ? b.bank : b.methodLabel;
  const cp = (v, l) => (copy ? ` <button class="copy-btn" type="button" data-copy="${esc(v)}" title="Chép ${l}"><i data-i="copy"></i></button>` : '');
  return `<div class="bank"><div class="bank-name">${esc(name)}</div>
    <div class="bank-acc"><span class="mono">${esc(b.account)}</span>${cp(b.account, 'số tài khoản')}</div>
    <div class="bank-holder">${esc(b.holder)}${cp(b.holder, 'tên')}</div></div>`;
}
document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-copy]');
  if (!b) return;
  e.preventDefault();
  const v = b.dataset.copy;
  let done = false;
  try { await navigator.clipboard.writeText(v); done = true; } catch {
    // Dự phòng khi trình duyệt chặn Clipboard API (http thường, quyền bị tắt)
    const t = document.createElement('textarea');
    t.value = v; t.setAttribute('readonly', ''); t.className = 'copy-tmp';
    (b.closest('dialog') || document.body).append(t);
    t.select();
    try { done = document.execCommand('copy'); } catch {}
    t.remove();
  }
  toast(done ? '✓ Đã chép ' + v : 'Không chép được, hãy bôi đen để chép.');
});
// Các lần chuyển tiền hoàn cho khách
function paymentList(list) {
  if (!list.length) return '<div class="empty"><p>Chưa có lần chuyển tiền hoàn nào.</p></div>';
  return `<ul class="list">${list.map((x) => `<li${x.voidedAt ? ' class="voided-li"' : ''}><div class="grow"><div class="t1">${money(x.amount)} · ${esc(x.methodLabel)}</div>
    <div class="t2">Chuyển ngày ${dateVN(x.paidAt)}${x.orderId ? ' · Mã lệnh ' + esc(x.orderId) : ''}${x.ref ? ' · ' + esc(x.ref) : ''}${x.note ? ' · ' + esc(x.note) : ''}</div>
    ${x.voidedAt ? `<div class="t2">Đã hủy ${dateVN(x.voidedAt)}${x.voidReason ? ': ' + esc(x.voidReason) : ''}</div>` : ''}</div>
    ${x.voidedAt ? '<span class="pill bad plain">Đã hủy</span>' : '<span class="pill ok plain">Hợp lệ</span>'}</li>`).join('')}</ul>
    <div class="more"><a href="#refunds">Quản lý ở mục Quản lý hoàn trả →</a></div>`;
}
// Lịch sử truy cập: 10 lần gần nhất (thời điểm, loại, IP, thiết bị, vị trí)
function accessList(list) {
  if (!list.length) return '<div class="empty"><p>Chưa có lịch sử truy cập. Lịch sử được ghi từ lần đăng nhập tiếp theo của khách.</p></div>';
  return `<ul class="list access">${list.map((a) => `<li>
      <span class="dev-ico"><i data-i="${/iPhone|Android|iPad/.test(a.device) ? 'phone' : 'monitor'}"></i></span>
      <div class="grow"><div class="t1">${esc(a.device || 'Thiết bị lạ')} <span class="pill plain${a.type === 'visit' ? ' warn' : ''}">${esc(a.typeLabel)}</span></div>
        <div class="t2"><span class="mono">${esc(a.ip || '?')}</span> · ${a.loc ? esc(a.loc) : '<span class="muted">Không rõ vị trí</span>'}</div>
        <div class="t2 ua clip" title="${esc(a.ua)}">${esc(a.ua)}</div></div>
      <div class="when"><div>${timeVN(a.at)}</div><div class="t2">${ago(a.at)}</div></div></li>`).join('')}</ul>
    <div class="more">Lưu tối đa 10 lần truy cập gần nhất · vị trí ước tính theo IP</div>`;
}
function renderDrawer(tab = 'orders') {
  const { customer: c, devices, links, linksTotal, orders: ods, access = [], payments: pays = [] } = detail;
  custTab = tab;
  document.title = 'Khách ' + phoneVN(c.phone) + ' – LinkDeal Quản trị';
  $('#custPage').innerHTML = `
    <header class="page-head cust-head">
      ${backBtn()}
      <div class="cust-title"><span class="av">${initials(c.phone)}</span>
        <div><h1 id="dTitle">${phoneVN(c.phone)}</h1><div>${c.disabled ? '<span class="pill bad">Đã khóa</span>' : c.devices ? `<span class="pill ok">Đang đăng nhập ${c.devices} thiết bị</span>` : '<span class="pill">Offline</span>'}</div></div></div>
    </header>
    <div class="cust-grid">
    <div class="card d-body cust-side">
      <div class="mini-stats">
        <div><span>Hoa hồng</span><b>${money(c.commission)}</b></div>
        <div><span>Đã chuyển</span><b>${money(c.paid)}</b></div>
        <div><span>Còn phải trả</span><b>${money(c.owed)}</b></div>
      </div>
      <section class="d-sec"><h4>Thông tin</h4>
        <dl class="info">
          <div><dt>Email</dt><dd>${esc(c.email || 'Chưa có')}</dd></div>
          <div><dt>Mã Sub ID</dt><dd>${esc(c.code || 'Chưa tạo link')}</dd></div>
          <div><dt>Ngày tham gia</dt><dd>${timeVN(c.createdAt)}</dd></div>
          <div><dt>Đăng nhập gần nhất</dt><dd>${c.lastLoginAt ? timeVN(c.lastLoginAt) : 'Chưa bao giờ'}</dd></div>
          <div><dt>Link đã tạo · yêu thích</dt><dd>${int(c.links)} · ${int(c.favorites)}</dd></div>
          <div><dt>Thiết bị</dt><dd>${devices.length ? devices.map((d) => esc(d.name)).join(', ') : 'Không có'}</dd></div>
        </dl>
      </section>
      <section class="d-sec"><h4>Tài khoản nhận tiền hoàn</h4>
        ${c.bankInfo ? `${bankBlock(c.bankInfo)}<div class="t2 bank-upd">Khách cập nhật ${timeVN(c.bankInfo.updatedAt)}</div>`
          : '<div class="bank-empty">Khách chưa khai thông tin nhận tiền. Khách tự bổ sung ở <b>Tài khoản → Thông tin thanh toán</b>; hoặc ghi tạm vào Ghi chú nội bộ.</div>'}
      </section>
      <section class="d-sec"><h4>Ghi chú nội bộ</h4>
        <div class="note-row"><textarea id="noteText" maxlength="500" placeholder="Chỉ quản trị viên thấy. Ví dụ: số tài khoản nhận hoàn, lưu ý…">${esc(c.note)}</textarea>
        <button class="btn ghost sm" type="button" data-act="note">Lưu</button></div>
      </section>
      <section class="d-sec"><h4>Thao tác</h4>
        <div class="d-actions">
          ${c.owed ? `<button class="btn primary sm" type="button" data-act="pay">Thanh toán (còn ${money(c.owed)})</button>` : ''}
          <button class="btn ghost sm" type="button" data-act="logout" ${c.devices ? '' : 'disabled'}>Đăng xuất mọi thiết bị</button>
          <button class="btn ghost sm" type="button" data-act="password">Đặt mật khẩu tạm</button>
          <button class="btn ${c.disabled ? 'ghost' : 'danger-ghost'} sm" type="button" data-act="${c.disabled ? 'unlock' : 'lock'}">${c.disabled ? 'Mở khóa tài khoản' : 'Khóa tài khoản'}</button>
          <button class="btn danger-ghost sm" type="button" data-act="delete">Xóa tài khoản</button>
        </div>
      </section>
    </div>
    <div class="card d-body cust-main">
      <section class="d-sec">
        <div class="tabs" role="tablist">
          <button type="button" role="tab" data-tab="orders" aria-selected="${tab === 'orders'}">Đơn hàng (${ods.length})</button>
          <button type="button" role="tab" data-tab="links" aria-selected="${tab === 'links'}">Link đã tạo (${int(linksTotal)})</button>
          <button type="button" role="tab" data-tab="payments" aria-selected="${tab === 'payments'}">Đã chuyển (${pays.filter((x) => !x.voidedAt).length})</button>
          <button type="button" role="tab" data-tab="access" aria-selected="${tab === 'access'}">Truy cập (${access.length})</button>
        </div>
        ${tab === 'access' ? accessList(access) : tab === 'payments' ? paymentList(pays) : tab === 'orders'
          ? (ods.length ? `<ul class="list">${ods.map((o) => `<li><div class="grow"><div class="t1 clip">${esc(o.name || '#' + o.orderId)}</div><div class="t2">${dateVN(o.purchaseTime)} · #${esc(o.orderId)} · hoa hồng ${money(o.commission)}</div></div>
              <div class="ta-r"><div class="amount">${o.status === 'cancelled' ? '–' : money(o.cashback)}</div>${STATUS_PILL[o.status]}${PAYOUT_PILL[o.payout] || ''}</div></li>`).join('')}</ul>`
            : '<div class="empty"><p>Chưa có đơn nào từ khách này.</p></div>')
          : (links.length ? `<ul class="list">${links.map((l) => `<li><div class="grow"><div class="t1 clip">${esc(l.name || l.productLink)}</div><div class="t2">${timeVN(l.createdAt)} · ${l.price ? money(l.price) : ''} · <a href="${esc(l.shortLink)}" target="_blank" rel="noopener noreferrer">${esc(l.shortLink)}</a></div></div>
              <span class="amount">${l.cashback ? 'Hoàn ~' + money(l.cashback) : ''}</span></li>`).join('')}</ul>${linksTotal > links.length ? `<div class="more">Hiện 50/${int(linksTotal)} link mới nhất</div>` : ''}`
            : '<div class="empty"><p>Khách chưa tạo link nào.</p></div>')}
      </section>
    </div>
    </div>`;
  hydrate($('#custPage'));
}
$('#custPage').addEventListener('click', async (e) => {
  if (e.target.closest('[data-back]')) return goBack();
  const t = e.target.closest('[data-tab]');
  if (t) return renderDrawer(t.dataset.tab);
  const b = e.target.closest('[data-act]');
  if (!b) return;
  const c = detail.customer, who = phoneVN(c.phone), act = b.dataset.act;
  const body = { phone: c.phone, action: act };
  if (act === 'note') body.note = $('#noteText').value;
  if (act === 'pay') {
    return openPay({ phone: c.phone, owed: c.owed, paid: c.paid, note: c.note, bankInfo: c.bankInfo, email: c.email });
  }
  if (act === 'lock' && !(await ask({ title: `Khóa tài khoản ${who}?`, text: 'Khách bị đăng xuất khỏi mọi thiết bị và không đăng nhập được cho đến khi mở khóa. Lịch sử và tiền hoàn được giữ nguyên.', ok: 'Khóa tài khoản', danger: true }))) return;
  if (act === 'logout' && !(await ask({ title: 'Đăng xuất mọi thiết bị?', text: `${who} sẽ phải đăng nhập lại trên tất cả thiết bị.`, ok: 'Đăng xuất' }))) return;
  if (act === 'password') {
    const pw = await ask({ title: 'Đặt mật khẩu tạm', text: `Đặt mật khẩu mới cho ${who}, rồi gửi cho khách qua kênh riêng. Khách nên đổi lại sau khi đăng nhập. Mọi thiết bị của khách sẽ bị đăng xuất.`, ok: 'Đặt mật khẩu', input: { label: 'Mật khẩu tạm (ít nhất 8 ký tự)', value: tempPassword() }, validate: (v) => (v.length < 8 ? 'Mật khẩu phải có ít nhất 8 ký tự.' : '') });
    if (!pw) return;
    body.password = pw;
  }
  if (act === 'delete') {
    const v = await ask({ title: `Xóa vĩnh viễn ${who}?`, text: 'Xóa tài khoản, lịch sử link và danh sách yêu thích. KHÔNG thể hoàn tác. Đơn hàng đã nhập vẫn được giữ để đối soát.', ok: 'Xóa vĩnh viễn', danger: true, input: { label: 'Gõ XOA để xác nhận' }, validate: (x) => (x.toUpperCase() !== 'XOA' ? 'Gõ đúng chữ XOA để xác nhận.' : '') });
    if (!v) return;
  }
  busy(b, async () => {
    try {
      const r = await api('customer', body);
      const msg = { note: 'Đã lưu ghi chú', lock: `Đã khóa tài khoản${r.loggedOut ? `, đăng xuất ${r.loggedOut} thiết bị` : ''}`, unlock: 'Đã mở khóa tài khoản', logout: `Đã đăng xuất ${r.loggedOut || 0} thiết bị`, password: `Đã đặt mật khẩu tạm: ${body.password}`, delete: `Đã xóa tài khoản ${who}` }[act];
      toast('✓ ' + msg);
      loaded.customers = false;
      if (act === 'delete') { detail = null; loaded.customers = false; return goBack(); }
      detail.customer = r.customer;
      if (act === 'logout' || act === 'lock' || act === 'password') detail.devices = [];
      renderDrawer();
      // danh sách khách tải lại khi quay về (loaded.customers = false ở trên)
    } catch (err) { fail(err); }
  });
});

/* ===================== QUẢN LÝ HOÀN TRẢ ===================== */
// Danh mục phương thức chung với trang khách (server gửi kèm trong /refunds)
let refundData = null, ledger = null, refundTab = 'owed', refundFilter = 'ready', METHODS = [{ key: 'bank', label: 'Ngân hàng', supported: true }, { key: 'momo', label: 'Ví MoMo', supported: true }];
// Nút Thanh toán: bấm được khi khách đủ điều kiện chi trả (đạt mức tối thiểu), còn lại mờ đi
function setRefundBadge(n) { const b = $('#refundBadge'); b.hidden = !n; b.textContent = n > 99 ? '99+' : n; }

async function loadRefunds() {
  $('#refundTable').innerHTML = '<div class="pad-16"><div class="skeleton"></div></div>';
  try {
    const q = encodeURIComponent($('#refundQ').value.trim());
    if (refundTab === 'ledger') {
      const [r, l] = await Promise.all([refundData ? null : api('refunds?filter=owed'), api(`payments?q=${q}&page=${pg.ledger}`)]);
      pg.ledger = l.page;
      if (r) refundData = r;
      ledger = l;
    } else {
      refundData = await api(`refunds?q=${q}&filter=${refundFilter}&page=${pg.refunds}`);
      pg.refunds = refundData.page;
    }
    if (Array.isArray(refundData.methods)) METHODS = refundData.methods;
    renderRefundStats(refundData.stats);
    refundTab === 'ledger' ? renderLedger() : renderRefundList();
  } catch (err) { fail(err); }
}
// Bộ lọc: mỗi nhóm một câu giải thích để không phải đoán
const REFUND_FILTERS = [
  { key: 'ready', label: 'Cần trả ngay', count: (s) => s.readyCustomers, help: (s) => `Khách đã đủ mức tối thiểu ${money(s.min)}. Bấm "Thanh toán" để chuyển tiền.` },
  { key: 'below', label: 'Chưa đủ mức', count: (s) => s.belowCustomers, help: (s) => `Khách có tiền hoàn nhưng chưa tới ${money(s.min)}. Chưa cần trả, tiền tiếp tục cộng dồn với các đơn sau.` },
  { key: 'paid', label: 'Đã trả đủ', count: (s) => s.paidCustomers, help: () => 'Khách đã nhận hết tiền hoàn. Không còn gì phải trả.' },
  { key: 'owed', label: 'Tất cả còn nợ', count: (s) => s.owedCustomers, help: () => 'Mọi khách còn tiền hoàn chưa trả: cả đủ mức lẫn chưa đủ mức.' },
];
function renderRefundStats(s) {
  setRefundBadge(s.readyCustomers);
  $('#refundSub').textContent = `Tiền hoàn của khách được tính khi đơn Shopee chuyển "Hoàn thành", cộng dồn đến khi đủ ${money(s.min)} mới trả. Cách trả: bấm Thanh toán → quét mã QR để chuyển → bấm Ghi nhận.`;
  $('#refundStats').innerHTML = `
    <div class="kpi hero"><span>Cần trả ngay</span><b>${money(s.ready)}</b><small>${s.readyCustomers ? `${int(s.readyCustomers)} khách đã đủ mức ${money(s.min)}` : 'Chưa có khách nào đủ mức'}</small></div>
    <div class="kpi"><span>Chưa đủ mức trả</span><b>${money(s.below)}</b><small>${int(s.belowCustomers)} khách · cộng dồn, chưa cần trả</small></div>
    <div class="kpi"><span>Chờ Shopee duyệt</span><b>${money(s.pending)}</b><small>Đơn chưa hoàn thành, chưa tính nợ</small></div>
    <div class="kpi"><span>Đã chuyển tháng này</span><b>${money(s.paidMonth)}</b><small>Tổng đã chuyển ${money(s.paidTotal)}</small></div>`;
  $('#refundFilter').innerHTML = REFUND_FILTERS.map((f) => `<button type="button" role="radio" data-filter="${f.key}" aria-checked="${f.key === refundFilter}">${f.label} <em class="seg-n">${int(f.count(s) || 0)}</em></button>`).join('');
  $('#refundFilterHelp').textContent = REFUND_FILTERS.find((f) => f.key === refundFilter).help(s);
}
// Cột "Việc cần làm": nút Thanh toán khi đủ mức, còn lại nói rõ vì sao chưa trả
function refundAction(c, min) {
  if (!c.owed) return c.credit ? `<span class="pill over">Trả dư ${money(c.credit)}</span>` : '<span class="pill ok">Đã trả đủ</span>';
  if (c.ready) return `<button class="btn primary sm pay-btn" type="button" data-payto="${esc(c.phone)}">Thanh toán</button>${c.paid ? '<div class="t2">trả tiếp phần còn lại</div>' : ''}`;
  return `<span class="wait-min">Chưa đủ mức</span><div class="t2">thiếu ${money(min - c.owed)} nữa</div>`;
}
function renderRefundList() {
  const items = refundData.items;
  if (!items.length) {
    const f = refundFilter, q = $('#refundQ').value.trim();
    const [t, d] = q ? ['Không tìm thấy khách phù hợp', 'Thử từ khóa khác hoặc chọn nhóm khác.']
      : { ready: ['Không có khách nào cần trả ngay', 'Chưa ai đủ mức tối thiểu. Xem nhóm "Chưa đủ mức" để biết ai sắp đủ.'],
        below: ['Không có khách nào ở mức dưới tối thiểu', 'Khách có tiền hoàn nhỏ hơn mức tối thiểu sẽ hiện ở đây.'],
        paid: ['Chưa có khách nào được trả đủ', 'Sau khi bạn ghi nhận trả đủ, khách sẽ chuyển sang nhóm này.'],
        owed: ['Không còn khoản nào phải trả', 'Khi đơn của khách chuyển sang "Hoàn thành", tiền hoàn sẽ hiện ở đây.'] }[f];
    $('#refundTable').innerHTML = `<div class="empty"><div class="ico"><i data-i="wallet"></i></div><b>${t}</b><p>${d}</p></div>`;
    return hydrate($('#refundTable'));
  }
  $('#refundTable').innerHTML = `<div class="table-wrap"><table class="refund-table cards-sm"><thead><tr>
    <th>Khách hàng</th><th>Tài khoản nhận tiền</th><th class="r">Còn phải trả</th><th class="r">Việc cần làm</th></tr></thead><tbody>
    ${items.map((c) => `<tr>
      <td><div class="t1">${c.exists ? `<a href="#" data-cust="${esc(c.phone)}">${phoneVN(c.phone)}</a>` : phoneVN(c.phone) + ' <span class="pill plain">Đã xóa TK</span>'}</div>
        <div class="t2">${c.owed && c.since ? 'Chờ trả từ ' + dateVN(c.since) : c.lastPaidAt ? 'Chuyển lần cuối ' + dateVN(c.lastPaidAt) : esc(c.email || '')}</div></td>
      <td>${c.bankInfo ? bankBlock(c.bankInfo) : c.note ? `<div class="bank-note" title="${esc(c.note)}">${esc(c.note)}</div><div class="t2">ghi chú nội bộ</div>` : '<span class="pill warn plain">Khách chưa khai tài khoản</span>'}</td>
      <td class="r">${c.owed ? `<b class="due">${money(c.owed)}</b>` : '<span class="t2">0₫</span>'}
        <div class="t2">Tổng hoàn ${money(c.earned)}${c.paid ? ` · <a href="#" data-history="${esc(c.phone)}" title="Xem các lần đã chuyển">đã chuyển ${money(c.paid)}</a>` : ''}</div></td>
      <td class="r">${refundAction(c, refundData.stats.min)}</td></tr>`).join('')}
    </tbody></table></div>${pagerHtml('refunds', refundData, 'khách')}`;
}
function renderLedger() {
  const items = ledger.items;
  if (!items.length) {
    $('#refundTable').innerHTML = `<div class="empty"><div class="ico"><i data-i="receipt"></i></div><b>Chưa chuyển tiền hoàn lần nào</b><p>Mỗi lần bạn ghi nhận đã chuyển tiền cho khách sẽ được lưu ở đây.</p></div>`;
    return hydrate($('#refundTable'));
  }
  $('#refundTable').innerHTML = `<div class="table-wrap"><table class="refund-table"><thead><tr>
    <th>Ngày chuyển</th><th>Khách hàng</th><th class="r">Số tiền</th><th>Hình thức</th><th class="r"></th></tr></thead><tbody>
    ${items.map((x) => `<tr class="${x.voidedAt ? 'voided' : ''}">
      <td class="nowrap">${dateVN(x.paidAt)}${x.source === 'demo' ? ' <span class="pill plain">Mẫu</span>' : ''}</td>
      <td><a href="#" data-cust="${esc(x.phone)}">${phoneVN(x.phone)}</a>${x.note ? `<div class="t2 clip" title="${esc(x.note)}">${esc(x.note)}</div>` : ''}</td>
      <td class="r"><b>${money(x.amount)}</b></td>
      <td>${esc(x.methodLabel)}${x.orderId ? `<div class="t2 oid">${esc(x.orderId)}</div>` : ''}${x.ref ? `<div class="t2">${esc(x.ref)}</div>` : ''}</td>
      <td class="r">${x.voidedAt ? `<span class="pill bad plain" title="${esc(x.voidReason || '')}">Đã hủy</span>` : `<button class="btn ghost sm" type="button" data-void="${esc(x.id)}" data-amount="${x.amount}" data-phone="${esc(x.phone)}" title="Dùng khi ghi nhầm: bỏ lần chuyển này khỏi sổ, số còn phải trả của khách tăng lại">Hủy ghi nhận</button>`}</td></tr>`).join('')}
    </tbody></table></div>${pagerHtml('ledger', ledger, 'lần chuyển')}`;
}

$('#refundTabs').addEventListener('click', (e) => {
  const b = e.target.closest('[data-rtab]');
  if (!b) return;
  refundTab = b.dataset.rtab;
  $$('#refundTabs [data-rtab]').forEach((x) => x.setAttribute('aria-selected', String(x === b)));
  $('#refundFilterRow').hidden = refundTab === 'ledger';
  $('#refundQ').placeholder = refundTab === 'ledger' ? 'Tìm số điện thoại, mã giao dịch, ghi chú…' : 'Tìm số điện thoại, số tài khoản, tên…';
  loadRefunds();
});
let refundT;
$('#refundQ').addEventListener('input', () => { clearTimeout(refundT); refundT = setTimeout(() => { pg.refunds = pg.ledger = 1; loadRefunds(); }, 250); });
$('#refundFilter').addEventListener('click', (e) => {
  const b = e.target.closest('[data-filter]');
  if (!b || b.dataset.filter === refundFilter) return;
  refundFilter = b.dataset.filter;
  pg.refunds = 1;
  loadRefunds();
});
$('#refundTable').addEventListener('click', async (e) => {
  const cust = e.target.closest('[data-cust]');
  if (cust) { e.preventDefault(); return openCustomer(cust.dataset.cust); }
  const pay = e.target.closest('[data-payto]');
  if (pay) { const c = refundData.items.find((x) => x.phone === pay.dataset.payto); return openPay(c); }
  const h = e.target.closest('[data-history]');
  if (h) {
    e.preventDefault();
    refundTab = 'ledger'; pg.ledger = 1; $('#refundQ').value = phoneVN(h.dataset.history).replace(/\s/g, '');
    $$('#refundTabs [data-rtab]').forEach((x) => x.setAttribute('aria-selected', String(x.dataset.rtab === 'ledger')));
    $('#refundFilterRow').hidden = true;
    return loadRefunds();
  }
  const v = e.target.closest('[data-void]');
  if (v) {
    const reason = await ask({ title: 'Hủy ghi nhận lần chuyển này?', text: `Chỉ dùng khi bạn ghi nhầm. Lần chuyển ${money(v.dataset.amount)} cho ${phoneVN(v.dataset.phone)} sẽ không được tính nữa và số còn phải trả của khách tăng lại ${money(v.dataset.amount)}. Dòng này vẫn nằm trong lịch sử với nhãn "Đã hủy". Việc này không lấy lại được tiền đã chuyển thật.`, ok: 'Hủy ghi nhận', cancel: 'Giữ lại', danger: true, input: { label: 'Lý do (không bắt buộc)', value: 'Ghi nhầm' } });
    if (reason === false) return;
    try { await api('payout/void', { id: v.dataset.void, reason }); toast('Đã hủy ghi nhận lần chuyển'); afterPayment(); } catch (err) { fail(err); }
  }
});
$('#refundCsv').addEventListener('click', async () => {
  let head, rows, name, all;
  const q = encodeURIComponent($('#refundQ').value.trim());
  try { all = (await fetchAll(refundTab === 'ledger' ? `payments?q=${q}` : `refunds?q=${q}&filter=${refundFilter}`)).items; } catch (err) { return fail(err); }
  if (refundTab === 'ledger') {
    head = ['Ngày chuyển', 'Mã lệnh', 'Số điện thoại', 'Số tiền', 'Hình thức', 'Mã giao dịch', 'Ghi chú', 'Ghi nhận lúc', 'Trạng thái'];
    rows = all.map((x) => [dateVN(x.paidAt), x.orderId || '', phoneVN(x.phone).replace(/\s/g, ''), x.amount, x.methodLabel, x.ref, x.note, timeVN(x.createdAt), x.voidedAt ? 'Đã hủy ghi nhận' : 'Hợp lệ']);
    name = 'lich-su-da-chuyen';
  } else {
    head = ['Số điện thoại', 'Email', 'Hình thức', 'Ngân hàng', 'Số tài khoản', 'Chủ tài khoản', 'Ghi chú nội bộ', 'Tổng tiền hoàn', 'Đã chuyển', 'Còn phải trả', 'Việc cần làm', 'Chờ trả từ'];
    const todo = (c) => (!c.owed ? (c.credit ? 'Trả dư ' + c.credit : 'Đã trả đủ') : c.ready ? 'Cần trả ngay' : 'Chưa đủ mức');
    rows = all.map((c) => [phoneVN(c.phone).replace(/\s/g, ''), c.email, c.bankInfo?.methodLabel || '', c.bankInfo?.bank || '', c.bankInfo?.account ? '\t' + c.bankInfo.account : '', c.bankInfo?.holder || '', c.note, c.earned, c.paid, c.owed, todo(c), c.owed && c.since ? dateVN(c.since) : '']);
    name = 'hoan-tra';
  }
  const csv = '﻿' + [head, ...rows].map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  a.download = `${name}-linkdeal-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  toast(`Đã xuất ${rows.length} dòng`);
});

// ----- Hộp ghi nhận chuyển tiền (trả đủ / một phần / ghi bù lần đã chuyển) -----
let payFor = null;
const parseMoney = (v) => Number(String(v).replace(/[^\d]/g, '')) || 0;
const todayStr = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
function openPay(c) {
  // c: { phone, owed, paid, note? }
  payFor = c;
  c.orderId = '';
  api('payout/new-id', {}).then((r) => {
    if (payFor !== c) return;
    c.orderId = r.orderId;
    $$('.pay-oid').forEach((el) => { el.textContent = r.orderId; });
    updatePayAfter();
  }).catch((err) => { if (!err.handled) $('#payMsg').textContent = 'Không cấp được mã lệnh: ' + err.message; });
  const earned = (c.paid || 0) + (c.owed || 0);
  $('#payWho').textContent = 'Khách ' + phoneVN(c.phone) + (!c.bankInfo && c.note ? ' · ' + c.note.split('\n')[0].slice(0, 80) : '');
  $('#payNoAcc').hidden = !!(c.bankInfo || c.note);
  // Thông tin cần thanh toán: mã VietQR (số tài khoản + số tiền) + chi tiết chuyển khoản
  $('#payTo').innerHTML = c.bankInfo ? `<div class="pay-box">
      <div class="pay-qr" id="payQr"><div class="qr-img" id="payQrImg"><span class="qr-wait">Đang tạo mã…</span></div><small id="payQrScan">${c.bankInfo.method === 'momo' ? 'Quét bằng app MoMo' : 'Quét bằng app ngân hàng'}</small></div>
      <div class="pay-info">
        <div class="pay-info-h">${c.bankInfo.method === 'momo' ? 'Chuyển vào ví MoMo' : 'Chuyển vào tài khoản'}</div>
        ${bankBlock(c.bankInfo)}
        <div class="pay-amt"><span>Số tiền cần chuyển</span><b id="payQrAmt"></b></div>
        <div class="pay-content" id="payQrInfoRow" hidden><span>Nội dung</span><b id="payQrInfo"></b></div>
        <div class="pay-content"><span>Mã lệnh</span><b class="pay-oid">…</b></div>
      </div>
    </div>
    <p class="qr-note" id="payQrNote"></p>` : '';
  $('#payTo').hidden = !c.bankInfo;
  hydrate($('#payTo'));
  $('#paySum').innerHTML = `<div><span>Tổng tiền hoàn</span><b>${money(earned)}</b></div><div><span>Đã chuyển trước đây</span><b>${money(c.paid)}</b></div><div class="due"><span>Còn phải trả</span><b>${money(c.owed)}</b></div>`;
  const opts = [[c.owed, 'Trả đủ ' + money(c.owed)]];
  if (c.owed >= 20000) opts.push([Math.round(c.owed / 2 / 1000) * 1000, '50%']);
  $('#payQuick').innerHTML = opts.map(([v, l]) => `<button type="button" data-v="${v}">${l}</button>`).join('');
  $('#payAmount').value = int(c.owed);
  $('#payDate').value = todayStr(); $('#payDate').max = todayStr();
  $('#payMethod').innerHTML = METHODS.map((m) => `<option value="${m.key}"${m.supported ? '' : ' disabled'}>${esc(m.label)}${m.supported ? '' : ' (chưa hỗ trợ)'}</option>`).join('');
  // Mặc định: phương thức khách đã khai (nếu đang hỗ trợ)
  if (c.bankInfo && METHODS.some((m) => m.key === c.bankInfo.method && m.supported)) $('#payMethod').value = c.bankInfo.method;
  $('#payRef').value = ''; $('#payNote').value = ''; $('#payMsg').textContent = '';
  // Bước 2 tự lấy thông tin ở trên (số tiền, hôm nay, phương thức khách đã khai); chỉ mở phần sửa khi cần
  const known = !!(c.bankInfo && METHODS.some((m) => m.key === c.bankInfo.method && m.supported));
  setPayMore(!known);
  // Email báo khách: theo Cài đặt → Email; khách chưa có email thì không gửi được
  const notifyOn = current?.notifyPayout !== false;
  $('#payNotifyRow').hidden = !notifyOn;
  $('#payNotify').checked = notifyOn && !!c.email;
  $('#payNotify').disabled = !c.email;
  $('#payNotifyText').innerHTML = c.email
    ? `Gửi email báo cho khách <span class="muted">(${esc(c.email)})</span>${current?.status?.mail === 'resend' ? '' : ' <span class="muted">· chế độ thử, chưa gửi thật</span>'}`
    : 'Khách chưa có email nên không gửi được thư báo';
  updatePayAfter();
  $('#payDlg').showModal();
  $('#payAmount').select();
}
// Mã QR theo số tiền đang nhập (vẽ lại sau khi ngừng gõ)
let qrTimer = 0, qrSeq = 0;
function refreshPayQr() {
  if (!payFor?.bankInfo || !$('#payQrImg')) return;
  const v = parseMoney($('#payAmount').value);
  $('#payQrAmt').textContent = v ? money(v) : '—';
  clearTimeout(qrTimer);
  const seq = ++qrSeq;
  const box = $('#payQr'), img = $('#payQrImg'), note = $('#payQrNote');
  if (!v || v < 1000 || v > payFor.owed) {
    box.classList.add('dim');
    img.innerHTML = `<span class="qr-wait">${v > payFor.owed ? 'Số tiền vượt số còn phải trả' : 'Nhập số tiền để tạo mã'}</span>`;
    return;
  }
  if (!payFor.orderId) { img.innerHTML = '<span class="qr-wait">Đang tạo mã…</span>'; return; } // chờ mã lệnh
  qrTimer = setTimeout(async () => {
    try {
      const r = await api(`payqr?phone=${encodeURIComponent(payFor.phone)}&amount=${v}&orderId=${payFor.orderId}`);
      if (seq !== qrSeq) return; // đã có yêu cầu mới hơn
      box.hidden = !r.ok;
      box.classList.remove('dim');
      if (!r.ok) { note.className = 'qr-note warn'; note.textContent = r.reason; $('#payQrInfoRow').hidden = true; return; }
      img.innerHTML = r.svg;
      if (r.scan) $('#payQrScan').textContent = r.scan;
      $('#payQrInfo').textContent = r.info;
      $('#payQrInfoRow').hidden = !r.info;
      note.className = 'qr-note';
      note.innerHTML = r.kind === 'momo'
        ? `Mã MoMo chứa số ví ${esc(r.account)} · <b>${money(r.amount)}</b>. Mở app MoMo → Quét mã. Nếu MoMo không điền sẵn số tiền, nhập <b>${money(r.amount)}</b>. Kiểm tra tên người nhận là <b>${esc(r.holder)}</b> rồi mới xác nhận chuyển.`
        : `Mã chứa ${esc(r.bank)} · ${esc(r.account)} · <b>${money(r.amount)}</b>. Sau khi quét, kiểm tra tên người nhận là <b>${esc(r.holder)}</b> rồi mới xác nhận chuyển.`;
    } catch (err) {
      if (seq !== qrSeq || err.handled) return;
      box.classList.add('dim'); img.innerHTML = '<span class="qr-wait">Không tạo được mã</span>';
      note.className = 'qr-note warn'; note.textContent = err.message;
    }
  }, 250);
}
// Dòng tóm tắt bước 2: "19.600₫ · Ví MoMo 0987654321 · hôm nay"
function setPayMore(open) {
  $('#payMore').hidden = !open;
  $('#payEdit').setAttribute('aria-expanded', String(open));
  $('#payEdit').textContent = open ? 'Thu gọn' : 'Sửa ngày / hình thức / mã GD';
}
function updatePayRec() {
  if (!payFor) return;
  const v = parseMoney($('#payAmount').value);
  const m = METHODS.find((x) => x.key === $('#payMethod').value);
  const bi = payFor.bankInfo;
  const acc = bi && bi.method === $('#payMethod').value ? ' ' + (bi.method === 'bank' ? `${bi.bank} ${bi.account}` : bi.account) : '';
  const d = $('#payDate').value;
  const day = !d ? 'chưa chọn ngày' : d === todayStr() ? 'hôm nay' : 'ngày ' + d.split('-').reverse().join('/');
  const ref = $('#payRef').value.trim();
  $('#payRecText').innerHTML = `Ghi nhận <b>${v ? money(v) : '—'}</b> · ${esc((m?.label || '') + acc)} · ${day} · mã lệnh <b class="pay-oid">${esc(payFor.orderId || '…')}</b>${ref ? ` · mã GD <b>${esc(ref)}</b>` : ''}`;
}
$('#payEdit').addEventListener('click', () => { setPayMore($('#payMore').hidden); if (!$('#payMore').hidden) $('#payRef').focus(); });
['#payDate', '#payMethod', '#payRef'].forEach((s) => { $(s).addEventListener('input', updatePayRec); $(s).addEventListener('change', updatePayRec); });
function updatePayAfter() {
  refreshPayQr();
  updatePayRec();
  const v = parseMoney($('#payAmount').value), owed = payFor.owed;
  $$('#payQuick button').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.v) === v)));
  $('#payOk').textContent = v && v < owed ? 'Đã chuyển · Ghi nhận trả một phần' : 'Đã chuyển · Ghi nhận trả đủ';
  $('#payAfter').innerHTML = !v ? '' : v > owed ? `<b class="neg">Lớn hơn số còn phải trả (${money(owed)}).</b>`
    : v === owed ? 'Sau khi ghi nhận: khách đã nhận <b>đủ</b> tiền hoàn, chuyển sang nhóm "Đã trả đủ".'
    : `Sau khi ghi nhận: khách còn chờ <b>${money(owed - v)}</b>${owed - v < (refundData?.stats.min || 0) ? ', dưới mức tối thiểu nên sẽ trả cùng các đơn sau' : ''}.`;
}
$('#payAmount').addEventListener('input', (e) => {
  const v = parseMoney(e.target.value);
  e.target.value = v ? int(v) : '';
  updatePayAfter();
});
$('#payQuick').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { $('#payAmount').value = int(b.dataset.v); updatePayAfter(); } });
$('#payCancel').addEventListener('click', () => $('#payDlg').close());
$('#payForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const amount = parseMoney($('#payAmount').value);
  if (!amount) return void ($('#payMsg').textContent = 'Nhập số tiền đã chuyển.');
  if (amount > payFor.owed) return void ($('#payMsg').textContent = `Số tiền lớn hơn số còn phải trả (${money(payFor.owed)}).`);
  const d = $('#payDate').value;
  if (!d) { setPayMore(true); return void ($('#payMsg').textContent = 'Chọn ngày đã chuyển.'); }
  if (d > todayStr()) { setPayMore(true); return void ($('#payMsg').textContent = 'Ngày chuyển không được ở tương lai.'); }
  const paidAt = d === todayStr() ? Date.now() : new Date(d + 'T12:00:00').getTime();
  if (!payFor.orderId) return void ($('#payMsg').textContent = 'Đang cấp mã lệnh, thử lại sau giây lát.');
  $('#payOk').disabled = true;
  try {
    const r = await api('payout', { orderId: payFor.orderId, phone: payFor.phone, amount, paidAt, method: $('#payMethod').value, ref: $('#payRef').value, note: $('#payNote').value, notify: $('#payNotify').checked });
    $('#payDlg').close();
    const mailNote = { sent: ' · đã gửi email báo khách', mock: ' · email chế độ thử (chưa gửi thật)' }[r.notified] || '';
    toast((r.full ? `✓ Đã ghi nhận trả đủ ${money(amount)} cho ${phoneVN(payFor.phone)}` : `✓ Đã ghi nhận ${money(amount)}, còn phải trả ${money(r.owed)}`) + mailNote);
    if (r.notified === 'failed') toast(`Không gửi được email báo khách (${r.email}): ${r.mailError || 'lỗi gửi mail'}. Lần chuyển tiền vẫn đã được ghi nhận.`, true);
    afterPayment(payFor.phone);
  } catch (err) { $('#payMsg').textContent = err.message; }
  finally { $('#payOk').disabled = false; }
});
// Làm mới các màn liên quan sau khi ghi nhận / hủy chi trả
function afterPayment(phone) {
  loaded.revenue = loaded.customers = loaded.refunds = false;
  refundData = null;
  const v = (location.hash.slice(1) || 'revenue').split('/')[0];
  if (v === 'refunds') { loaded.refunds = true; loadRefunds(); }
  if (v === 'revenue') { loaded.revenue = true; loadRevenue(); }
  if (v === 'customers') { loaded.customers = true; loadCustomers(); }
  if (v === 'customer' && detail && (!phone || detail.customer.phone === phone)) { custTab = 'payments'; loadCustomerPage(detail.customer.phone); }
}

/* ===================== MÃ KHUYẾN MÃI ===================== */
let vouchers = [], vouEditing = null, vouTimer, vouSeq = 0;
const VOU_STATE = { active: ['ok', 'Đang dùng được'], soon: ['warn', 'Sắp hết hạn'], upcoming: ['info', 'Chưa bắt đầu'], full: ['bad', 'Hết lượt'], hidden: ['', 'Đang ẩn'] };
// Ngày hôm nay theo giờ Việt Nam, dù máy đặt múi giờ nào
const todayVN = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
const dayText = (d) => (d === todayVN() ? 'Hôm nay' : d.split('-').reverse().join('/'));
const timeVN7 = (t) => new Date(t).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' });
function vouLeft(ms) {
  if (ms <= 0) return 'Đã hết hạn';
  const m = Math.ceil(ms / 60e3);
  return 'Còn ' + (m < 60 ? `${m} phút` : m < 48 * 60 ? `${Math.floor(m / 60)} giờ` : `${Math.floor(m / 1440)} ngày`);
}
function vouDeal(v) {
  const main = { amount: `Giảm ${money(v.value)}`, percent: `Giảm ${v.value}%`, freeship: 'Miễn phí vận chuyển', coin: `Hoàn ${v.value}% xu` }[v.type];
  return main + (v.maxDiscount ? `, tối đa ${money(v.maxDiscount)}` : '');
}
async function loadVouchers() {
  const seq = ++vouSeq;
  try {
    const r = await api('vouchers?' + qs({ q: $('#vouQ').value.trim(), filter: $('#vouFilter').value, page: pg.vouchers }));
    if (seq !== vouSeq) return; // đã có lần tải mới hơn
    pg.vouchers = r.page;
    vouchers = r.items;
    const s = r.stats;
    $('#vouStats').innerHTML = `
      <div class="kpi"><span>Đang dùng được</span><b>${int(s.active)}</b></div>
      <div class="kpi"><span>Hết hạn trong 3 giờ</span><b>${int(s.soon)}</b></div>
      <div class="kpi"><span>Chưa bắt đầu</span><b>${int(s.upcoming)}</b></div>
      <div class="kpi"><span>Đã hết lượt</span><b>${int(s.full)}</b></div>
      <div class="kpi"><span>Đang ẩn</span><b>${int(s.hidden)}</b></div>`;
    if (!vouchers.length) {
      $('#vouTable').innerHTML = `<div class="empty"><div class="ico"><i data-i="ticket"></i></div><b>${s.all ? 'Không có mã phù hợp' : 'Chưa có mã khuyến mãi'}</b><p>${s.all ? 'Thử từ khóa hoặc bộ lọc khác.' : 'Bấm "Thêm mã" để nhập mã giảm giá Shopee cho khách.'}</p></div>`;
      return hydrate($('#vouTable'));
    }
    $('#vouTable').innerHTML = `<div class="table-wrap"><table><thead><tr>
      <th>Mã</th><th>Ưu đãi</th><th>Áp dụng cho</th><th>Lượt dùng</th><th>Ngày áp dụng</th><th>Trạng thái</th><th></th></tr></thead><tbody>
      ${vouchers.map((v) => `<tr data-id="${esc(v.id)}">
        <td><div class="t1 vou-code">${v.hot ? '<span title="Nổi bật">★</span> ' : ''}${esc(v.code)}</div>${v.link ? `<a class="t2" href="${esc(v.link)}" target="_blank" rel="noopener noreferrer">Mở link</a>` : ''}</td>
        <td><div>${esc(vouDeal(v))}</div><div class="t2">${v.minSpend ? 'Đơn từ ' + money(v.minSpend) : 'Không yêu cầu đơn tối thiểu'}</div></td>
        <td><div>${esc(v.scope || '–')}</div>${v.note ? `<div class="t2 clip" title="${esc(v.note)}">${esc(v.note)}</div>` : ''}</td>
        <td><div class="nowrap">${int(v.used)}${v.maxUses ? ' / ' + int(v.maxUses) : ''}</div><div class="t2">${v.maxUses ? `Còn ${int(Math.max(0, v.maxUses - v.used))}` : 'Không giới hạn'}</div></td>
        <td><div class="nowrap">${v.day ? dayText(v.day) : 'Đến ' + timeVN7(v.expiresAt)}</div><div class="t2">${v.startAt > Date.now() ? 'Chưa bắt đầu' : vouLeft(v.expiresAt - Date.now())}</div></td>
        <td><span class="pill ${VOU_STATE[v.state][0]}">${VOU_STATE[v.state][1]}</span></td>
        <td><div class="row-actions"><button class="btn ghost sm" type="button" data-vou="edit">Sửa</button><button class="btn ghost sm" type="button" data-vou="hide">${v.hidden ? 'Hiện' : 'Ẩn'}</button><button class="btn danger-ghost sm" type="button" data-vou="del">Xóa</button></div></td></tr>`).join('')}
      </tbody></table></div>${pagerHtml('vouchers', r, 'mã')}`;
  } catch (err) { fail(err); }
}
const vouReload = () => { pg.vouchers = 1; loadVouchers(); };
$('#vouQ').addEventListener('input', () => { clearTimeout(vouTimer); vouTimer = setTimeout(vouReload, 250); });
$('#vouFilter').addEventListener('change', vouReload);
// Đang mở trang này thì tự làm mới mỗi phút để mã hết hạn biến mất
setInterval(() => { if (lastView === 'vouchers' && !$('#app').hidden && !document.hidden && !$('#vouDlg').open) loadVouchers(); }, 60e3);

function vouTypeUi() {
  const t = $('#vouType').value;
  $('#vouValueRow').hidden = t === 'freeship';
  $('#vouMaxRow').hidden = t === 'amount';
  $('#vouValueLabel').textContent = { amount: 'Số tiền giảm (₫)', percent: 'Giảm (%)', coin: 'Hoàn xu (%)' }[t] || '';
  $('#vouValue').placeholder = t === 'amount' ? '50.000' : '10';
}
$('#vouType').addEventListener('change', () => { $('#vouValue').value = ''; vouTypeUi(); });
['vouValue', 'vouMax', 'vouMin', 'vouUses'].forEach((id) => $('#' + id).addEventListener('input', (e) => {
  const d = e.target.value.replace(/\D/g, '');
  e.target.value = d ? int(d) : '';
}));
function openVoucher(v) {
  vouEditing = v?.id || null;
  $('#vouTitle').textContent = v ? `Sửa mã ${v.code}` : 'Thêm mã khuyến mãi';
  $('#vouCode').value = v?.code || '';
  $('#vouType').value = v?.type || 'amount';
  const num = (n) => (n ? int(n) : '');
  $('#vouValue').value = num(v?.value);
  $('#vouMax').value = num(v?.maxDiscount);
  $('#vouMin').value = num(v?.minSpend);
  $('#vouUses').value = num(v?.maxUses);
  $('#vouDay').min = todayVN();
  $('#vouDay').value = v ? v.day : todayVN();
  $('#vouDayHint').textContent = (v && !v.day ? `Mã này đang có hạn đến ${timeVN7(v.expiresAt)}; để trống ngày thì giữ nguyên. ` : '')
    + 'Mã dùng được từ 0h đến hết 24h ngày này (giờ Việt Nam), sau đó tự xóa hẳn. Chọn ngày sau để đặt trước.';
  $('#vouScope').value = v?.scope || '';
  $('#vouLink').value = v?.link || '';
  $('#vouNote').value = v?.note || '';
  $('#vouHot').checked = !!v?.hot;
  $('#vouHidden').checked = !!v?.hidden;
  say($('#vouMsg'), '');
  vouTypeUi();
  $('#vouDlg').showModal();
  $('#vouCode').focus();
}
$('#vouAdd').addEventListener('click', () => openVoucher(null));
$('#vouCancel').addEventListener('click', () => $('#vouDlg').close());
$('#vouForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const type = $('#vouType').value;
  busy($('#vouOk'), async () => {
    try {
      const { voucher } = await api('vouchers', {
        id: vouEditing || undefined, code: $('#vouCode').value, type,
        value: type === 'freeship' ? '' : $('#vouValue').value, maxDiscount: type === 'amount' ? '' : $('#vouMax').value, minSpend: $('#vouMin').value, maxUses: $('#vouUses').value,
        day: $('#vouDay').value,
        scope: $('#vouScope').value, link: $('#vouLink').value, note: $('#vouNote').value,
        hot: $('#vouHot').checked, hidden: $('#vouHidden').checked,
      });
      $('#vouDlg').close();
      toast(`✓ Đã lưu mã ${voucher.code}`);
      loadVouchers();
    } catch (err) { if (err.handled) $('#vouDlg').close(); else say($('#vouMsg'), err.message); }
  });
});
$('#vouTable').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-vou]');
  if (!b) return;
  const v = vouchers.find((x) => x.id === b.closest('tr').dataset.id);
  if (!v) return;
  if (b.dataset.vou === 'edit') return openVoucher(v);
  if (b.dataset.vou === 'del' && !(await ask({ title: `Xóa mã ${v.code}?`, text: 'Mã bị xóa hẳn khỏi cơ sở dữ liệu và biến mất khỏi trang khách. Chỉ muốn tạm ngưng thì dùng nút Ẩn.', ok: 'Xóa mã', danger: true }))) return;
  busy(b, async () => {
    try {
      if (b.dataset.vou === 'del') { await api('vouchers/delete', { id: v.id }); toast(`Đã xóa mã ${v.code}`); }
      else { await api('vouchers/hidden', { id: v.id, hidden: !v.hidden }); toast(v.hidden ? `Mã ${v.code} đã hiện với khách` : `Đã ẩn mã ${v.code}`); }
    } catch (err) { fail(err); }
    loadVouchers();
  });
});

/* ===================== BOT ===================== */
let botData = null, botRun = null;
const BOT_HINT = {
  report: ['AI đọc số liệu tổng 7 và 30 ngày qua rồi viết báo cáo ngắn. Không cần nhập gì.'],
  vouchers: ['Dán bài đăng hoặc tin nhắn có mã giảm giá. AI tách từng mã, bạn chọn mã muốn lưu.', 'Văn bản có mã', 'Ví dụ: Mã SALE50K giảm 50k cho đơn từ 250k, chỉ áp dụng hôm nay…'],
  announce: ['AI viết một thông báo ngắn. Bạn xem lại rồi bấm đăng lên đầu trang mua sắm.', 'Ý chính cần thông báo', 'Ví dụ: Tết này hoàn tiền chậm hơn 3 ngày, mong khách thông cảm'],
  support: ['Dán câu hỏi của khách, AI soạn câu trả lời theo quy định hoàn tiền của web. Bạn đọc lại rồi tự gửi.', 'Câu hỏi của khách', 'Ví dụ: Em mua hôm qua sao chưa thấy tiền hoàn?'],
  ask: ['Yêu cầu bất kỳ: viết bài đăng Facebook, gợi ý chương trình khuyến mãi, dịch…', 'Yêu cầu', 'Ví dụ: Viết 3 bài Facebook giới thiệu LinkDeal'],
};
const setOptions = (el, list, value) => { el.innerHTML = list.map(([v, t]) => `<option value="${esc(v)}">${esc(t)}</option>`).join(''); if (value != null) el.value = value; };

async function loadBots() {
  try { [botData, apData, mcpData] = await Promise.all([api('bots'), api('bots/ops'), api('mcp')]); renderBots(); renderOps(); renderMcp(); await loadBotRuns(); } catch (err) { fail(err); }
}
function renderBots() {
  const { bots, stats, providers, tasks } = botData;
  $('#botStats').innerHTML = `
    <div class="kpi"><span>AI đang bật</span><b>${int(stats.enabled)}</b></div>
    <div class="kpi"><span>Việc hôm nay</span><b>${int(stats.today)}</b></div>
    <div class="kpi"><span>Lỗi hôm nay</span><b>${int(stats.failed)}</b></div>
    <div class="kpi"><span>Token hôm nay</span><b>${int(stats.tokens)}</b></div>`;
  const free = providers.filter((p) => !bots.some((b) => b.provider === p.id));
  $('#botTable').innerHTML = bots.map((b) => `<article class="card ai-card${b.enabled ? '' : ' off'}" data-id="${esc(b.id)}">
      <header><span class="ai-logo p-${esc(b.provider)}">${esc(b.providerLabel[0])}</span><div class="grow"><b>${esc(b.name)}</b><small>${esc(b.providerLabel)}</small></div>
        <input type="checkbox" class="toggle" data-bot="toggle" aria-label="Bật ${esc(b.name)}"${b.enabled ? ' checked' : ''} /></header>
      <dl><div><dt>Model</dt><dd>${esc(b.model)}</dd></div><div><dt>API key</dt><dd>${esc(b.keyHint)}</dd></div></dl>
      <footer><button class="btn ghost sm" type="button" data-bot="test">Kiểm tra</button><button class="btn ghost sm" type="button" data-bot="edit">Sửa</button><button class="btn danger-ghost sm" type="button" data-bot="del">Xóa</button></footer>
    </article>`).join('') + free.map((p) => `<button class="ai-card ai-add" type="button" data-addbot="${esc(p.id)}"><span class="ai-logo p-${esc(p.id)}">${esc(p.label[0])}</span><b>${esc(p.label)}</b><small>${esc(p.company)}</small><span class="ai-plus"><i data-i="plus"></i>Kết nối</span></button>`).join('');
  hydrate($('#botTable'));
  const on = bots.filter((b) => b.enabled).map((b) => [b.id, `${b.name} (${b.model})`]);
  const pick = $('#botPick').value;
  setOptions($('#botPick'), [['', 'Tự chọn'], ...on], on.some(([v]) => v === pick) ? pick : '');
  if (!$('#botTask').options.length) setOptions($('#botTask'), tasks.map((t) => [t.id, t.label]));
  $('#botRunBtn').disabled = !on.length;
  botTaskUi();
  if (!botRun) $('#botOut').innerHTML = `<p class="sub">${on.length ? 'Kết quả hiện ở đây sau khi bạn giao việc.' : 'Thêm ít nhất một AI để bắt đầu giao việc.'}</p>`;
}
function botTaskUi() {
  const [hint, label, ph] = BOT_HINT[$('#botTask').value] || [''];
  $('#botTaskHint').textContent = hint;
  $('#botInputRow').hidden = !label;
  $('#botInputLabel').textContent = label || '';
  $('#botInput').placeholder = ph || '';
}
$('#botTask').addEventListener('change', () => { say($('#botRunMsg'), ''); botTaskUi(); });

async function loadBotRuns() {
  try {
    const r = await api('bots/runs?' + qs({ page: pg.botRuns }));
    pg.botRuns = r.page;
    $('#botClear').hidden = !r.total;
    $('#botRuns').innerHTML = r.items.length ? `<div class="table-wrap"><table><thead><tr><th>Lúc</th><th>Việc</th><th>AI</th><th>Token</th><th>Kết quả</th><th></th></tr></thead><tbody>
      ${r.items.map((x) => `<tr data-id="${esc(x.id)}">
        <td><span class="nowrap">${timeVN7(x.at)}</span></td>
        <td><div>${esc(x.taskLabel)}${x.auto ? ' <span class="pill info">Tự động</span>' : ''}</div>${x.input ? `<div class="t2 clip">${esc(x.input)}</div>` : ''}</td>
        <td><div>${esc(x.botName)}</div><div class="t2">${esc(x.model)}</div></td>
        <td><div class="nowrap">${int((x.tokensIn || 0) + (x.tokensOut || 0))}</div><div class="t2">${((x.ms || 0) / 1000).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} giây</div></td>
        <td><span class="pill ${x.ok ? 'ok' : 'bad'}">${x.ok ? 'Xong' : 'Lỗi'}</span></td>
        <td><div class="row-actions"><button class="btn ghost sm" type="button" data-botrun>Xem</button></div></td></tr>`).join('')}
      </tbody></table></div>${pagerHtml('botRuns', r, 'lần')}` : '<div class="empty"><b>Chưa có lần chạy nào</b></div>';
  } catch (err) { fail(err); }
}

function showBotRun(r) {
  botRun = r;
  $('#botOutMeta').textContent = `${r.taskLabel} · ${r.botName} · ${timeVN7(r.at)}`;
  const out = $('#botOut');
  if (!r.ok) { out.innerHTML = `<p class="msg bot-text">${esc(r.output)}</p>`; return; }
  const note = r.skipped?.length ? `<p class="hint-line">Đã chuyển AI vì: ${esc(r.skipped.join(' · '))}</p>` : '';
  if (r.task === 'vouchers' && r.drafts) {
    out.innerHTML = r.drafts.length ? `<p class="sub">Tìm thấy ${r.drafts.length} mã. Kiểm tra lại rồi bấm lưu.</p><ul class="bot-drafts">
      ${r.drafts.map((v, i) => `<li><label class="check-row"><input type="checkbox" data-draft="${i}" checked /><span><b class="vou-code">${esc(v.code)}</b> ${esc(vouDeal(v))}
        <small>${v.minSpend ? 'Đơn từ ' + money(v.minSpend) : 'Không yêu cầu đơn tối thiểu'} · ${esc(dayText(v.day))}${v.scope ? ' · ' + esc(v.scope) : ''}${v.note ? ' · ' + esc(v.note) : ''}</small><small class="bot-err" data-err="${i}"></small></span></label></li>`).join('')}</ul>
      <div class="actions"><button class="btn primary" type="button" data-botact="vouchers">Lưu các mã đã chọn</button></div>${note}`
      : `<p class="sub">Không tìm thấy mã khuyến mãi nào trong văn bản.</p>${note}`;
    return;
  }
  const act = r.task === 'announce' ? '<button class="btn primary" type="button" data-botact="announce">Đăng lên trang mua sắm</button>' : '';
  out.innerHTML = `<div class="bot-text">${esc(r.output)}</div><div class="actions"><button class="btn ghost" type="button" data-botact="copy"><i data-i="copy"></i>Copy</button>${act}</div>${note}`;
  hydrate(out);
}
$('#botRunForm').addEventListener('submit', (e) => {
  e.preventDefault();
  say($('#botRunMsg'), '');
  busy($('#botRunBtn'), async () => {
    $('#botOutMeta').textContent = '';
    $('#botOut').innerHTML = '<p class="sub">AI đang làm, có thể mất tới 2 phút…</p>';
    botRun = null;
    try {
      const { run } = await api('bots/run', { task: $('#botTask').value, botId: $('#botPick').value, input: $('#botInput').value });
      showBotRun(run);
      loadBots();
    } catch (err) {
      $('#botOut').innerHTML = '<p class="sub">Chưa có kết quả.</p>';
      if (!err.handled) say($('#botRunMsg'), err.message);
    }
  });
});
$('#botOut').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-botact]');
  if (!b || !botRun) return;
  const r = botRun;
  if (b.dataset.botact === 'copy') {
    try { await navigator.clipboard.writeText(r.output); toast('Đã copy'); } catch { toast('Trình duyệt không cho copy. Bôi đen rồi copy tay.', true); }
  }
  if (b.dataset.botact === 'announce') {
    const text = r.output.replace(/\s+/g, ' ').trim();
    if (text.length > 300) return toast('Thông báo dài hơn 300 ký tự. Giao lại cho AI viết ngắn hơn.', true);
    if (!(await ask({ title: 'Đăng thông báo này?', text: `"${text}" – hiện với mọi khách ở đầu trang mua sắm, thay cho thông báo đang có. Tắt ở Cài đặt → Cài đặt chung.`, ok: 'Đăng' }))) return;
    busy(b, async () => { try { await api('settings', { announcement: text }); loaded.settings = false; toast('✓ Đã đăng thông báo'); } catch (err) { fail(err); } });
  }
  if (b.dataset.botact === 'vouchers') {
    const picks = $$('[data-draft]', $('#botOut')).filter((c) => c.checked && !c.disabled);
    if (!picks.length) return toast('Chọn ít nhất một mã.', true);
    busy(b, async () => {
      let n = 0;
      for (const c of picks) {
        const err = $(`[data-err="${c.dataset.draft}"]`, $('#botOut'));
        try { await api('vouchers', r.drafts[c.dataset.draft]); c.disabled = true; err.textContent = '✓ Đã lưu'; err.classList.add('ok'); n++; }
        catch (x) { if (x.handled) return; err.textContent = x.message; err.classList.remove('ok'); }
      }
      if (n) toast(`✓ Đã lưu ${n} mã khuyến mãi`);
      if (n < picks.length) toast(`${picks.length - n} mã chưa lưu được, xem lý do ở từng mã.`, true);
    });
  }
});
$('#botRuns').addEventListener('click', (e) => {
  const b = e.target.closest('[data-botrun]');
  if (b) busy(b, async () => { try { showBotRun((await api('bots/run?' + qs({ id: b.closest('tr').dataset.id }))).run); location.hash = '#bots/tasks'; await new Promise((r) => setTimeout(r, 50)); $('#botOut').closest('.card').scrollIntoView({ block: 'center' }); } catch (err) { fail(err); } });
});
$('#botClear').addEventListener('click', async () => {
  if (!(await ask({ title: 'Xóa toàn bộ nhật ký?', text: 'Xóa hẳn mọi kết quả AI đã lưu, kể cả báo cáo tự động. Không khôi phục được.', ok: 'Xóa nhật ký', danger: true }))) return;
  try { await api('bots/runs/clear', {}); loadBots(); } catch (err) { fail(err); }
});

/* ----- Tự điều hành ----- */
/* ----- Claude MCP ----- */
let mcpData = null, mcpToken = ''; // mã mới tạo chỉ giữ trong trang tới khi rời đi, không lấy lại được từ máy chủ
const MCP_LEVEL = [['read', 'Chỉ xem'], ['propose', 'Xem và đề xuất']];
function renderMcp() {
  const d = mcpData, state = !d.connected ? ['', 'Chưa có mã'] : d.lastAt ? ['ok', 'Đã kết nối'] : ['warn', 'Chờ Claude kết nối'];
  const line = (label, v) => `<div class="mcp-line"><code>${esc(v)}</code><button class="btn ghost sm" type="button" data-mcp-copy="${esc(v)}" aria-label="Copy ${label}"><i data-i="copy"></i>Copy</button></div>`;
  $('#mcpBox').innerHTML = `<div class="ap-col"><div class="card">
      <div class="card-title"><div><h2>Kết nối Claude</h2>${d.connected ? `<p class="sub">Mã ••••${esc(d.hint)}, ${d.lastAt ? `Claude dùng ${esc(ago(d.lastAt).toLowerCase())}` : `tạo ${esc(ago(d.createdAt).toLowerCase())}`}</p>` : ''}</div><span class="pill ${state[0]}">${state[1]}</span></div>
      <ol class="mcp-steps">
        <li><b>Tạo mã kết nối</b>${mcpToken ? `<p>Copy ngay. Rời trang là không xem lại được, và đừng gửi mã này cho ai.</p>${line('mã kết nối', mcpToken)}` : `<p>${d.connected ? 'Tạo mã mới thì mã cũ hết hiệu lực.' : 'Mã riêng cho Claude, thu hồi được bất cứ lúc nào.'}</p><button class="btn ${d.connected ? 'ghost' : 'primary'} sm" type="button" data-mcp="token">${d.connected ? 'Tạo mã mới' : 'Tạo mã kết nối'}</button>`}</li>
        <li><b>Chạy lệnh này trong PowerShell, dán mã khi được hỏi</b>${line('lệnh', d.command)}</li>
        <li><b>Thoát hẳn Claude rồi mở lại</b><p>Hỏi thử: “Tình hình LinkDeal hôm nay thế nào?”</p></li>
      </ol>
      ${d.connected ? '<div class="actions"><button class="btn danger-ghost" type="button" data-mcp="revoke">Ngắt kết nối</button></div>' : ''}
    </div></div>
    <div class="ap-col"><div class="card">
      <div class="card-title"><h2>Quyền của Claude</h2></div>
      <label class="field"><span>Mức quyền</span><select id="mcpLevel"></select><small>Việc Claude đề xuất vẫn theo quyền và hạn mức ở <a href="#bots">Điều hành</a>.</small></label>
      <ul class="mcp-tools">${d.tools.map((t) => { const on = !t.write || d.level === 'propose'; return `<li class="${on ? 'on' : ''}"><i data-i="${on ? 'check' : 'x'}"></i>${esc(t.title)}</li>`; }).join('')}</ul>
      <div class="ap-never"><b><i data-i="shield"></i>Claude không bao giờ được làm</b><ul><li>Chuyển tiền, ghi nhận thanh toán</li><li>Xem tên, số điện thoại, email của khách</li><li>Xem hay đổi mật khẩu, API key</li><li>Tự duyệt đề xuất, xóa dữ liệu</li></ul></div>
    </div></div>`;
  setOptions($('#mcpLevel'), MCP_LEVEL, d.level);
  hydrate($('#mcpBox'));
}
$('#mcpBox').addEventListener('change', async (e) => {
  if (e.target.id !== 'mcpLevel') return;
  try { mcpData = await api('mcp', { level: e.target.value }); toast('✓ Đã đổi quyền của Claude'); } catch (err) { fail(err); }
  renderMcp();
});
$('#mcpBox').addEventListener('click', async (e) => {
  const c = e.target.closest('[data-mcp-copy]');
  if (c) { try { await navigator.clipboard.writeText(c.dataset.mcpCopy); toast('Đã copy'); } catch { toast('Trình duyệt không cho copy. Bôi đen rồi copy tay.', true); } return; }
  const b = e.target.closest('[data-mcp]');
  if (!b) return;
  const act = b.dataset.mcp;
  if (act === 'token' && mcpData.connected && !(await ask({ title: 'Tạo mã kết nối mới?', text: 'Mã cũ hết hiệu lực ngay. Bạn cần chạy lại lệnh kết nối với mã mới.', ok: 'Tạo mã mới' }))) return;
  if (act === 'revoke' && !(await ask({ title: 'Ngắt kết nối Claude?', text: 'Claude không xem được số liệu nữa. Muốn dùng lại thì tạo mã mới.', ok: 'Ngắt kết nối', danger: true }))) return;
  busy(b, async () => {
    try { const { token = '', ...d } = await api('mcp/' + act, {}); mcpToken = token; mcpData = d; renderMcp(); toast(act === 'token' ? '✓ Đã tạo mã kết nối' : 'Đã ngắt kết nối Claude'); } catch (err) { fail(err); }
  });
});

let apData = null;
const AP_CHIPS = ['Tình hình app hôm nay thế nào?', 'Sao lưu dữ liệu ngay', 'Ẩn các mã khuyến mãi đã hết lượt', 'Viết và đăng thông báo chào khách mới'];
const AP_POLICY = [['off', 'Tắt'], ['ask', 'Hỏi trước'], ['auto', 'Tự làm']];
const AP_STATUS = { done: ['ok', 'Đã làm'], failed: ['bad', 'Lỗi'], rejected: ['', 'Đã từ chối'], expired: ['', 'Quá hạn duyệt'], undone: ['warn', 'Đã hoàn tác'], pending: ['info', 'Chờ duyệt'] };
$('#apChips').innerHTML = AP_CHIPS.map((t) => `<button type="button">${esc(t)}</button>`).join('');
function setBotBadge(n) { $$('[data-bot-badge]').forEach((b) => { b.hidden = !n; b.textContent = n > 99 ? '99+' : n; }); }
function showBotTab(sub) {
  const t = ['ops', 'tasks', 'ai', 'claude', 'log'].includes(sub) ? sub : 'ops';
  $$('[data-bpane]').forEach((el) => { el.hidden = el.dataset.bpane !== t; });
  $$('[data-btab]').forEach((a) => { if (a.dataset.btab === t) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
}
const apActs = () => `<div class="row-actions"><button class="btn ghost sm" type="button" data-ap="reject">Từ chối</button><button class="btn primary sm" type="button" data-ap="approve"><i data-i="check"></i>Duyệt</button></div>`;
const apItem = (x) => `<li data-id="${esc(x.id)}"><div class="grow"><b>${esc(x.title)}</b>${x.reason ? `<p>${esc(x.reason)}</p>` : ''}<small>${esc(x.label)} · ${x.source === 'command' ? 'Theo lệnh của bạn' : esc(x.botName || 'BOT')} · ${esc(ago(x.at))}</small></div>${apActs()}</li>`;
function renderOps() {
  const d = apData, noAi = !botData.bots.some((b) => b.enabled);
  setBotBadge(d.pending.length);
  $('#apHero').classList.toggle('on', d.on);
  $('#apOn').checked = d.on;
  $('#apOn').disabled = noAi && !d.on;
  $('#apPatrol').disabled = noAi || d.busy;
  $('#apPill').className = 'pill ' + (noAi ? 'warn' : d.on ? 'ok' : '');
  $('#apPill').textContent = noAi ? 'Chưa có AI' : d.on ? 'Đang chạy' : 'Đang tắt';
  $('#apText').textContent = noAi ? 'Kết nối ít nhất một AI để BOT bắt đầu làm việc.' : d.last ? d.last.text : d.on ? 'BOT sẽ kiểm tra app lần đầu trong khoảng một phút nữa.' : 'Bật để BOT định kỳ kiểm tra app và làm những việc bạn cho phép. Khi tắt, mọi việc đều chờ bạn duyệt.';
  $('#apText').classList.toggle('err', !!d.last && !d.last.ok && !noAi);
  $('#apWhen').textContent = [d.last && !noAi && `${d.last.botName} kiểm tra ${ago(d.last.at).toLowerCase()}`, d.on && !noAi && `Lần tới khoảng ${timeVN7(d.nextAt)}`, d.on && `Hôm nay tự làm ${d.autoToday}/${d.maxDay} việc`].filter(Boolean).join(' · ');
  $('#apPendCard').hidden = !d.pending.length;
  $('#apPendCount').textContent = `${d.pending.length} việc`;
  $('#apPending').innerHTML = `<ul class="ap-list">${d.pending.map(apItem).join('')}</ul>`;
  $('#apRecent').innerHTML = d.recent.length ? `<ul class="ap-time">${d.recent.map((x) => { const [k, t] = AP_STATUS[x.status] || ['', x.status]; return `<li data-id="${esc(x.id)}" class="${k}"><div class="grow"><b>${esc(x.title)}</b>${x.result ? `<p>${esc(x.result)}</p>` : ''}<small>${esc(t)}${x.mode === 'auto' ? ' tự động' : ''} · ${esc(ago(x.doneAt))}</small></div>${x.canUndo ? '<button class="btn ghost sm" type="button" data-ap="undo">Hoàn tác</button>' : ''}</li>`; }).join('')}</ul>` : '<p class="sub">BOT chưa làm việc nào.</p>';
  const word = { ok: 'Tốt', warn: 'Cần xem', bad: 'Lỗi' };
  $('#apChecks').innerHTML = d.checks.map((c) => `<li class="${esc(c.level)}"><a href="${esc(c.link)}"><span class="ap-dot"></span><span class="grow"><b>${esc(c.title)}</b><small>${esc(c.detail)}</small></span><em>${word[c.level]}</em></a></li>`).join('');
  $('#apPolicies').innerHTML = d.policies.map((p) => `<div class="ap-policy"><div><b>${esc(p.label)}</b><small>${esc(p.hint)}</small></div><div class="seg" role="radiogroup" aria-label="${esc(p.label)}" data-policy="${esc(p.id)}">${AP_POLICY.map(([v, t]) => `<button type="button" role="radio" aria-checked="${p.value === v}" data-v="${v}">${t}</button>`).join('')}</div></div>`).join('');
  $('#apNever').innerHTML = d.never.map((t) => `<li>${esc(t)}</li>`).join('');
  if (!$('#apCfg').contains(document.activeElement)) {
    setOptions($('#apEvery'), d.everyOptions.map((h) => [h, h === 24 ? '1 ngày' : `${h} giờ`]), d.every);
    $('#apMax').value = d.maxDay;
    setOptions($('#apBot'), [['', 'Tự chọn'], ...botData.bots.filter((b) => b.enabled).map((b) => [b.id, `${b.name} (${b.model})`])], d.botId);
  }
  hydrate($('[data-bpane="ops"]'));
}
async function apSet(patch) { apData = await api('bots/ops', patch); renderOps(); }
const reloadOps = async () => { apData = await api('bots/ops'); renderOps(); };
// Đang mở mục Điều hành thì tự cập nhật mỗi 30 giây
setInterval(() => { if (apData && !document.hidden && !$('#app').hidden && lastView === 'bots' && !$('[data-bpane="ops"]').hidden && !$('[data-bpane="ops"]').querySelector('button:disabled')) reloadOps().catch(() => {}); }, 30_000);

$('#apOn').addEventListener('change', async (e) => {
  const on = e.target.checked, autos = apData.policies.filter((p) => p.value === 'auto').map((p) => p.label.toLowerCase());
  if (on && !(await ask({ title: 'Bật tự điều hành?', text: `BOT sẽ kiểm tra app mỗi ${apData.every} giờ, mỗi lần là một lần gọi AI có tính phí. ${autos.length ? `Được tự làm: ${autos.join(', ')}.` : 'Chưa có việc nào được tự làm.'} Việc khác chờ bạn duyệt.`, ok: 'Bật' }))) { e.target.checked = false; return; }
  try { await apSet({ on }); toast(on ? '✓ BOT bắt đầu tự điều hành' : 'Đã tắt tự điều hành'); } catch (err) { e.target.checked = !on; fail(err); }
});
$('#apPatrol').addEventListener('click', async (e) => {
  $('#apText').textContent = 'BOT đang kiểm tra app, có thể mất tới 2 phút…';
  $('#apHero').classList.add('busy');
  await busy(e.currentTarget, async () => { try { apData = await api('bots/ops/patrol', {}); } catch (err) { fail(err); } });
  $('#apHero').classList.remove('busy');
  renderOps();
  loadBots();
});
$('#apPolicies').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-v]');
  if (!b || b.getAttribute('aria-checked') === 'true') return;
  const id = b.closest('[data-policy]').dataset.policy;
  if (b.dataset.v === 'auto' && id === 'announce' && !(await ask({ title: 'Cho BOT tự đăng thông báo?', text: 'Nội dung do AI viết sẽ hiện với mọi khách mà bạn chưa đọc trước. Có thể hoàn tác ở mục "BOT đã làm gì".', ok: 'Cho phép' }))) return;
  try { await apSet({ policy: { [id]: b.dataset.v } }); } catch (err) { fail(err); }
});
$('#apCfg').addEventListener('submit', (e) => {
  e.preventDefault();
  busy($('#apCfgBtn'), async () => { try { await apSet({ every: $('#apEvery').value, maxDay: $('#apMax').value, botId: $('#apBot').value }); toast('✓ Đã lưu'); } catch (err) { fail(err); } });
});
$('#apChips').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { $('#apCmdText').value = b.textContent; $('#apCmdText').focus(); } });
$('#apCmdText').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); if (!$('#apCmdBtn').disabled) $('#apCmd').requestSubmit(); } });
$('#apCmd').addEventListener('submit', (e) => {
  e.preventDefault();
  const text = $('#apCmdText').value.trim();
  say($('#apCmdMsg'), '');
  if (!text) return say($('#apCmdMsg'), 'Nhập điều bạn muốn BOT làm.');
  busy($('#apCmdBtn'), async () => {
    const mine = `<div class="ap-msg me">${esc(text)}</div>`;
    $('#apReply').innerHTML = mine + '<div class="ap-msg wait"><span></span><span></span><span></span></div>';
    try {
      const r = await api('bots/ops/command', { text });
      $('#apCmdText').value = '';
      const line = (x) => { const [k, t] = AP_STATUS[x.status]; return `<li><span class="pill ${k}">${t}</span> ${esc(x.title)}${x.status === 'failed' ? `: ${esc(x.result)}` : ''}</li>`; };
      $('#apReply').innerHTML = mine + `<div class="ap-msg${r.ok ? '' : ' err'}"><div class="bot-text">${esc(r.reply)}</div>${r.actions.length ? `<ul>${r.actions.map(line).join('')}</ul>` : ''}${r.skipped.length ? `<small>Không làm: ${esc(r.skipped.join(' · '))}</small>` : ''}<small>${esc(r.botName)}</small></div>`;
      loadBots();
    } catch (err) { $('#apReply').innerHTML = ''; if (!err.handled) say($('#apCmdMsg'), err.message); }
  });
});
$('[data-bpane="ops"]').addEventListener('click', (e) => {
  const b = e.target.closest('[data-ap]');
  if (!b) return;
  const act = b.dataset.ap;
  busy(b, async () => {
    try {
      const { item } = await api('bots/ops/' + act, { id: b.closest('[data-id]').dataset.id });
      if (item.status === 'failed') toast(item.result, true); else toast({ approve: '✓ Đã làm: ', reject: 'Đã từ chối: ', undo: 'Đã hoàn tác: ' }[act] + item.title);
      if (item.action === 'announce') loaded.settings = false;
    } catch (err) { fail(err); }
    await reloadOps().catch(() => {});
  });
});

let botEditing = null;
function botProviderUi() {
  const p = botData.providers.find((x) => x.id === $('#botProvider').value);
  const keep = botEditing && botEditing.provider === p.id;
  $('#botKey').placeholder = keep ? `${botEditing.keyHint} (để trống = giữ nguyên)` : '';
  $('#botKeyHint').innerHTML = `Tạo key ở <a href="${esc(p.keyUrl)}" target="_blank" rel="noopener noreferrer">trang của ${esc(p.company)}</a>. Key được mã hóa khi lưu.`;
  $('#botName').placeholder = p.label;
  $('#botModelPick').hidden = true;
}
$('#botProvider').addEventListener('change', () => { $('#botModel').value = ''; $('#botKey').value = ''; say($('#botMsg'), ''); botProviderUi(); });
function openBot(b, provider) {
  botEditing = b || null;
  $('#botTitle').textContent = b ? `Sửa ${b.name}` : 'Thêm kết nối AI';
  setOptions($('#botProvider'), botData.providers.map((p) => [p.id, `${p.label} (${p.company})`]), b?.provider || provider || botData.providers[0].id);
  $('#botName').value = b?.name || '';
  $('#botKey').value = '';
  $('#botKey').type = 'password';
  $('#botModel').value = b?.model || '';
  $('#botEnabled').checked = b ? b.enabled : true;
  say($('#botMsg'), '');
  botProviderUi();
  $('#botDlg').showModal();
}
$('#botAdd').addEventListener('click', () => { if (botData) openBot(null); });
$('#botCancel').addEventListener('click', () => $('#botDlg').close());
$('#botDlg').addEventListener('close', () => { $('#botKey').value = ''; });
$('#botLoadModels').addEventListener('click', (e) => busy(e.currentTarget, async () => {
  say($('#botMsg'), '');
  try {
    const r = await api('bots/models', { id: botEditing?.id, provider: $('#botProvider').value, key: $('#botKey').value });
    if (!r.models.length) return say($('#botMsg'), 'Key đúng nhưng không có model nào dùng được.');
    const cur = $('#botModel').value || (r.models.some((m) => m.id === r.suggest) ? r.suggest : '');
    setOptions($('#botModelPick'), [['', `Chọn trong ${r.models.length} model…`], ...r.models.map((m) => [m.id, m.label === m.id ? m.id : `${m.label} (${m.id})`])], r.models.some((m) => m.id === cur) ? cur : '');
    $('#botModel').value = cur;
    $('#botModelPick').hidden = false;
    say($('#botMsg'), '✓ Key đúng, đã tải danh sách model.', true);
  } catch (err) { if (err.handled) $('#botDlg').close(); else say($('#botMsg'), err.message); }
}));
$('#botModelPick').addEventListener('change', (e) => { if (e.target.value) $('#botModel').value = e.target.value; });
$('#botForm').addEventListener('submit', (e) => {
  e.preventDefault();
  busy($('#botOk'), async () => {
    try {
      const { bot } = await api('bots', { id: botEditing?.id, provider: $('#botProvider').value, name: $('#botName').value, key: $('#botKey').value, model: $('#botModel').value, enabled: $('#botEnabled').checked });
      $('#botDlg').close();
      toast(`✓ Đã lưu ${bot.name}`);
      loadBots();
    } catch (err) { if (err.handled) $('#botDlg').close(); else say($('#botMsg'), err.message); }
  });
});
$('#botTable').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-bot]');
  const add = e.target.closest('[data-addbot]');
  if (add) return openBot(null, add.dataset.addbot);
  const bot = b && botData.bots.find((x) => x.id === b.closest('[data-id]').dataset.id);
  if (!bot) return;
  const act = b.dataset.bot;
  if (act === 'edit') return openBot(bot);
  if (act === 'del' && !(await ask({ title: `Xóa ${bot.name}?`, text: 'API key đã lưu bị xóa khỏi cơ sở dữ liệu. Nhật ký vẫn giữ. Muốn tạm ngưng thì dùng nút Tắt.', ok: 'Xóa kết nối', danger: true }))) return;
  busy(b, async () => {
    try {
      if (act === 'test') {
        const r = await api('bots/test', { id: bot.id });
        return r.ok ? toast(`✓ ${bot.name} trả lời sau ${(r.ms / 1000).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} giây: ${r.sample}`) : toast(r.error, true);
      }
      if (act === 'del') { await api('bots/delete', { id: bot.id }); toast(`Đã xóa ${bot.name}`); }
      if (act === 'toggle') await api('bots/enabled', { id: bot.id, enabled: !bot.enabled });
      loadBots();
    } catch (err) { fail(err); }
  });
});

/* ===================== NHIỆM VỤ ===================== */
let misData = null, misSub = '', misEdit = false, misModels = {}; // misModels: id kết nối -> danh sách model đã tải
const WEEKDAY = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'];
const hh = (h) => String(h).padStart(2, '0') + ':00';
const misWhen = (m) => (m.freq === 'day' ? `${hh(m.hour)} mỗi ngày` : m.freq === 'week' ? `${hh(m.hour)} ${WEEKDAY[m.weekday].toLowerCase()} hằng tuần` : misData.freq[m.freq]);
const misAi = (m) => { const b = misData.bots.find((x) => x.id === m.botId); return b ? `${b.name} · ${m.model || b.model}` : 'Tự chọn AI'; };
const misOf = (id) => misData.missions.find((m) => m.id === id);
const misState = (m) => (m.running ? ['info', 'Đang chạy'] : !m.last ? ['', 'Chưa chạy'] : m.last.ok ? ['ok', 'Xong'] : ['bad', 'Lỗi']);

async function loadMissions(sub = misSub) {
  if (sub !== misSub) misEdit = false;
  misSub = sub;
  $('#misList').hidden = !!sub;
  $('#misPage').hidden = !sub;
  if (!misData) $(sub ? '#misPage' : '#misGrid').innerHTML = '<div class="skeleton"></div>';
  try { misData = await api('missions'); renderMissions(); } catch (err) { fail(err); }
}
function renderMissions() {
  if (misSub) return renderMission();
  const { missions, stats, bots } = misData;
  $('#misNoAi').hidden = bots.length > 0;
  $('#misStats').innerHTML = `
    <div class="kpi"><span>Chạy theo lịch</span><b>${int(stats.scheduled)}/${int(missions.length)}</b></div>
    <div class="kpi"><span>Đã chạy hôm nay</span><b>${int(stats.today)}</b></div>
    <div class="kpi"><span>Lỗi hôm nay</span><b>${int(stats.failed)}</b></div>
    <div class="kpi"><span>Đề xuất chờ duyệt</span><b>${int(stats.waiting)}</b></div>`;
  $('#misGrid').innerHTML = missions.map((m) => {
    const [k, t] = misState(m);
    return `<article class="card mis-card" data-id="${esc(m.id)}">
      <header><span class="mis-ico"><i data-i="${esc(m.icon)}"></i></span><div class="grow"><h2><a href="#missions/${esc(m.id)}">${esc(m.name)}</a></h2></div><span class="pill ${k}">${t}</span></header>
      <p>${esc(m.goal)}</p>
      <ul><li><i data-i="target"></i>${m.steps.length} bước</li><li><i data-i="bot"></i>${esc(misAi(m))}</li><li><i data-i="clock"></i>${m.enabled ? esc(misWhen(m)) : 'Chưa bật lịch'}</li></ul>
      <footer><label class="ap-switch"><input type="checkbox" class="toggle" data-mis="toggle"${m.enabled ? ' checked' : ''}${bots.length || m.enabled ? '' : ' disabled'} /><span>Chạy theo lịch</span></label>
        <button class="btn ghost sm" type="button" data-mis="run"${bots.length && !misData.busy ? '' : ' disabled'}><i data-i="play"></i>Chạy ngay</button></footer>
    </article>`;
  }).join('');
  hydrate($('#misGrid'));
}

const misBack = '<a class="btn ghost back-btn" href="#missions"><i data-i="back"></i>Quay lại</a>';
const misChecks = (name, list, on) => `<div class="mis-checks">${list.map((x) => `<label class="check-row"><input type="checkbox" name="${name}" value="${esc(x.id)}"${on.includes(x.id) ? ' checked' : ''} /><span>${esc(x.label)}</span></label>`).join('')}</div>`;
function misForm(m) {
  return `<form class="card" id="misForm" autocomplete="off" novalidate>
    <div class="card-title"><h2>${m ? 'Sửa kịch bản' : 'Kịch bản mới'}</h2></div>
    <label class="field"><span>Tên nhiệm vụ</span><input name="name" maxlength="80" value="${esc(m?.name || '')}" placeholder="Ví dụ: Theo dõi đơn hủy" /></label>
    <label class="field"><span>Mục tiêu</span><input name="goal" maxlength="300" value="${esc(m?.goal || '')}" placeholder="Nhiệm vụ này giúp được gì cho app" /></label>
    <label class="field"><span>Các bước</span><textarea name="steps" rows="7" placeholder="Kiểm tra số đơn bị hủy trong 30 ngày&#10;So với tỉ lệ hủy bình thường&#10;Đề xuất cách giảm đơn hủy">${esc((m?.steps || []).join('\n'))}</textarea><small>Mỗi dòng là một bước, tối đa 10 bước. AI làm lần lượt từ trên xuống.</small></label>
    <label class="field"><span>Kết quả cần có</span><textarea name="output" rows="2" maxlength="500" placeholder="Ví dụ: Danh sách 3 việc nên làm">${esc(m?.output || '')}</textarea></label>
    <div class="row-2 mis-perm"><div class="field"><span>Dữ liệu AI được xem</span>${misChecks('data', misData.data, m?.data || [])}<small>Chỉ gồm số tổng, không có thông tin cá nhân của khách.</small></div>
      <div class="field"><span>Việc AI được đề xuất</span>${misChecks('actions', misData.actions, m?.actions || [])}<small>Không chọn thì nhiệm vụ chỉ phân tích và soạn nội dung.</small></div></div>
    <p class="msg" id="misFormMsg" role="alert"></p>
    <div class="actions">${m && !m.custom ? '<button class="btn ghost mis-left" type="button" data-mis="reset">Về kịch bản gốc</button>' : ''}<button class="btn ghost" type="button" data-mis="cancel">Hủy</button><button class="btn primary" type="submit" id="misSave">Lưu kịch bản</button></div>
  </form>`;
}
function renderMission() {
  const page = $('#misPage');
  if (misSub === 'new') {
    page.innerHTML = `<header class="page-head cust-head">${misBack}<div><h1>Tạo nhiệm vụ</h1><p class="sub">Viết kịch bản trước, chọn AI và lịch chạy ở bước sau.</p></div></header><div class="mis-new">${misForm(null)}</div>`;
    return hydrate(page);
  }
  const m = misOf(misSub);
  if (!m) { page.innerHTML = `<header class="page-head cust-head">${misBack}</header><div class="card"><div class="empty"><b>Nhiệm vụ này không còn</b></div></div>`; return hydrate(page); }
  const l = m.last, [k, t] = misState(m), noAi = !misData.bots.length;
  const label = (list, ids) => list.filter((x) => ids.includes(x.id));
  const pol = { off: ['', 'Tắt'], ask: ['warn', 'Hỏi trước'], auto: misData.autopilotOn ? ['ok', 'Tự làm'] : ['warn', 'Hỏi trước'] };
  page.innerHTML = `<header class="page-head cust-head">${misBack}<div class="grow"><h1>${esc(m.name)}</h1><p class="sub">${esc(m.goal)}</p></div>
      <div class="head-actions"><button class="btn primary" type="button" data-mis="run"${noAi || misData.busy ? ' disabled' : ''}><i data-i="play"></i>${m.running ? 'Đang chạy…' : 'Chạy ngay'}</button></div></header>
    ${noAi ? '<div class="note-bar">Chưa có AI nào đang bật nên chưa chạy được nhiệm vụ. <a href="#bots/ai">Kết nối AI</a></div>' : ''}
    <div class="ap-grid"><div class="ap-col">
      ${misEdit ? misForm(m) : `<div class="card">
        <div class="card-title"><div><h2>Kịch bản</h2><p class="sub">${l ? `${l.auto ? 'Chạy theo lịch' : 'Bạn chạy'} ${esc(ago(l.at).toLowerCase())}${l.botName ? ` bằng ${esc(l.botName)}${l.model ? ` (${esc(l.model)})` : ''}` : ''}` : 'Chưa chạy lần nào'}</p></div><div class="row-actions"><span class="pill ${k}">${t}</span><button class="btn ghost sm" type="button" data-mis="edit"><i data-i="edit"></i>Sửa kịch bản</button></div></div>
        ${l ? `<p class="mis-sum${l.ok ? '' : ' err'}">${esc(l.summary)}</p>` : ''}
        <ol class="mis-steps">${m.steps.map((s) => { const r = l?.steps.find((x) => x.title === s)?.result; return `<li class="${r ? 'done' : ''}"><b>${esc(s)}</b>${r ? `<p>${esc(r)}</p>` : ''}</li>`; }).join('')}</ol>
        ${m.output ? `<p class="mis-out"><b>Kết quả cần có:</b> ${esc(m.output)}</p>` : ''}
      </div>`}
      ${l?.actions.length || l?.skipped?.length ? `<div class="card"><div class="card-title"><h2>Việc đề xuất</h2></div><ul class="ap-list">${l.actions.map((x) => { const [c, tt] = AP_STATUS[x.status]; return `<li data-id="${esc(x.id)}"><div class="grow"><b>${esc(x.title)}</b>${x.reason ? `<p>${esc(x.reason)}</p>` : ''}${x.status === 'failed' ? `<p>${esc(x.result)}</p>` : ''}</div>${x.status === 'pending' ? apActs() : `<div class="row-actions"><span class="pill ${c}">${tt}</span>${x.canUndo ? '<button class="btn ghost sm" type="button" data-ap="undo">Hoàn tác</button>' : ''}</div>`}</li>`; }).join('')}</ul>${l.skipped?.length ? `<p class="sub">Không làm: ${esc(l.skipped.join(' · '))}</p>` : ''}</div>` : ''}
      ${l?.content ? `<div class="card"><div class="card-title"><h2>Kết quả</h2><button class="btn ghost sm" type="button" data-mis="copy"><i data-i="copy"></i>Copy</button></div><div class="bot-text">${esc(l.content)}</div></div>` : ''}
      <div class="card flush"><div class="card-title pad"><h2>Các lần chạy</h2></div><div id="misRuns"></div></div>
    </div><div class="ap-col">
      <form class="card" id="misCfg" novalidate>
        <div class="card-title"><h2>AI xử lý</h2></div>
        <label class="field"><span>Kết nối AI</span><select name="botId" id="misBot"></select></label>
        <label class="field" id="misModelRow"><span>Model</span><select name="model" id="misModel"></select><small id="misModelHint">Model mạnh cho việc phân tích, model nhỏ cho việc đơn giản để tiết kiệm phí.</small></label>
        <div class="card-title mis-gap"><h2>Lịch chạy</h2></div>
        <label class="switch-row"><span><b>Chạy theo lịch</b><small>${m.nextAt ? `Lần tới: ${esc(timeVN7(m.nextAt))}` : 'Đang tắt, chỉ chạy khi bạn bấm.'}</small></span><input type="checkbox" class="toggle" data-mis="toggle"${m.enabled ? ' checked' : ''}${noAi && !m.enabled ? ' disabled' : ''} /></label>
        <div class="row-2"><label class="field"><span>Tần suất</span><select name="freq" id="misFreq"></select></label><label class="field" id="misHourRow"><span>Giờ chạy</span><select name="hour" id="misHour"></select></label></div>
        <label class="field" id="misDayRow"><span>Ngày trong tuần</span><select name="weekday" id="misDay"></select></label>
        <p class="msg" id="misCfgMsg" role="alert"></p>
        <div class="actions"><button class="btn primary" type="submit" id="misCfgBtn">Lưu cài đặt</button></div>
      </form>
      <div class="card"><div class="card-title"><h2>Quyền hạn</h2></div>
        <div class="mis-perms"><b>Dữ liệu AI được xem</b><ul>${label(misData.data, m.data).map((x) => `<li>${esc(x.label)}</li>`).join('') || '<li>Không xem dữ liệu nào</li>'}</ul>
        <b>Việc AI được đề xuất</b><ul>${label(misData.actions, m.actions).map((x) => `<li>${esc(x.label)} <span class="pill plain ${pol[x.policy][0]}">${pol[x.policy][1]}</span></li>`).join('') || '<li>Chỉ phân tích và soạn nội dung</li>'}</ul>
        ${m.actions.length ? '<small>Mức quyền đặt ở <a href="#bots">BOT → Điều hành</a>.</small>' : ''}</div>
      </div>
      ${m.custom ? '<button class="btn danger-ghost" type="button" data-mis="del">Xóa nhiệm vụ</button>' : ''}
    </div></div>`;
  setOptions($('#misBot'), [['', 'Tự chọn (AI đang bật đầu tiên)'], ...misData.bots.map((b) => [b.id, `${b.name} (${b.providerLabel})`])], m.botId);
  setOptions($('#misFreq'), Object.entries(misData.freq), m.freq);
  setOptions($('#misHour'), Array.from({ length: 24 }, (_, h) => [h, hh(h)]), m.hour);
  setOptions($('#misDay'), [1, 2, 3, 4, 5, 6, 0].map((d) => [d, WEEKDAY[d]]), m.weekday);
  misCfgUi(m.model);
  hydrate(page);
  api('missions/runs?' + qs({ id: m.id })).then(({ items }) => {
    if (misSub !== m.id || !$('#misRuns')) return;
    $('#misRuns').innerHTML = items.length ? `<div class="table-wrap"><table><thead><tr><th>Lúc</th><th>AI</th><th>Token</th><th>Kết quả</th><th></th></tr></thead><tbody>${items.map((x) => `<tr data-id="${esc(x.id)}"><td><span class="nowrap">${timeVN7(x.at)}</span><div class="t2">${x.auto ? 'Theo lịch' : x.provider === 'mcp' ? 'Qua Claude' : 'Bấm chạy'}</div></td><td><div>${esc(x.botName)}</div><div class="t2">${esc(x.model)}</div></td><td>${int((x.tokensIn || 0) + (x.tokensOut || 0))}</td><td><span class="pill ${x.ok ? 'ok' : 'bad'}">${x.ok ? 'Xong' : 'Lỗi'}</span></td><td><div class="row-actions"><button class="btn ghost sm" type="button" data-mis="view">Xem</button></div></td></tr><tr hidden class="mis-more"><td colspan="5"><div class="bot-text"></div></td></tr>`).join('')}</tbody></table></div>` : '<div class="empty"><p>Chưa chạy lần nào.</p></div>';
  }).catch(() => {});
}
// Chọn kết nối thì tải danh sách model của kết nối đó (nhớ lại, không tải lần hai)
async function misCfgUi(model = '') {
  const f = $('#misFreq').value, id = $('#misBot').value, b = misData.bots.find((x) => x.id === id);
  $('#misHourRow').hidden = !['day', 'week'].includes(f);
  $('#misDayRow').hidden = f !== 'week';
  $('#misModelRow').hidden = !b;
  if (!b) return setOptions($('#misModel'), [['', '']], '');
  const base = [['', `Theo kết nối (${b.model})`]];
  const fill = (list) => setOptions($('#misModel'), [...base, ...(model && !list.some((x) => x.id === model) ? [[model, model]] : []), ...list.map((x) => [x.id, x.label === x.id ? x.id : `${x.label} (${x.id})`])], model);
  fill(misModels[id] || []);
  if (misModels[id]) return;
  const hint = $('#misModelHint'), text = hint.textContent;
  hint.textContent = 'Đang tải danh sách model…';
  try {
    misModels[id] = (await api('bots/models', { id, provider: b.provider, key: '' })).models;
    if ($('#misBot')?.value === id) { model = $('#misModel').value; fill(misModels[id]); hint.textContent = text; }
  } catch (err) { hint.textContent = `Chưa tải được danh sách model: ${err.message}`; }
}
const misCfgValues = () => { const v = Object.fromEntries(new FormData($('#misCfg'))); return { botId: v.botId, model: v.botId ? v.model : '', freq: v.freq, hour: Number(v.hour), weekday: Number(v.weekday) }; };
// Đang sửa kịch bản thì chỉ tải dữ liệu, không vẽ lại để khỏi mất phần chưa lưu
const refreshMissions = async () => { if (!misEdit) return loadMissions(); try { misData = await api('missions'); } catch (err) { fail(err); } };
const reloadBadge = () => api('bots/ops').then((r) => setBotBadge(r.pending.length)).catch(() => {});

$('[data-view="missions"]').addEventListener('change', async (e) => {
  if (e.target.id === 'misFreq') return misCfgUi($('#misModel').value);
  if (e.target.id === 'misBot') return misCfgUi('');
  if (e.target.dataset.mis !== 'toggle') return;
  const on = e.target.checked, saved = misOf(e.target.closest('[data-id]')?.dataset.id || misSub);
  const cfg = misSub ? misCfgValues() : null, m = { ...saved, ...cfg }; // ở trang chi tiết: bật lịch thì lưu luôn AI và lịch đang chọn
  if (on && !(await ask({ title: `Bật lịch "${m.name}"?`, text: `Chạy ${misWhen(m).toLowerCase()} bằng ${misAi(m)}. Mỗi lần chạy là một lần gọi AI có tính phí.`, ok: 'Bật lịch' }))) { e.target.checked = false; return; }
  try { if (on && cfg) await api('missions', { id: m.id, ...cfg }); await api('missions/enabled', { id: m.id, enabled: on }); toast(on ? '✓ Đã bật lịch' : 'Đã tắt lịch'); } catch (err) { fail(err); e.target.checked = !on; }
  refreshMissions();
});
$('[data-view="missions"]').addEventListener('click', async (e) => {
  const ap = e.target.closest('[data-ap]'), b = e.target.closest('button[data-mis]');
  if (ap) return busy(ap, async () => {
    try {
      const { item } = await api('bots/ops/' + ap.dataset.ap, { id: ap.closest('[data-id]').dataset.id });
      if (item.status === 'failed') toast(item.result, true); else toast({ approve: '✓ Đã làm: ', reject: 'Đã từ chối: ', undo: 'Đã hoàn tác: ' }[ap.dataset.ap] + item.title);
      if (item.action === 'announce') loaded.settings = false;
    } catch (err) { fail(err); }
    refreshMissions(); reloadBadge();
  });
  if (!b) return;
  const act = b.dataset.mis, m = misOf(b.closest('.mis-card')?.dataset.id || misSub);
  if (act === 'edit') { misEdit = true; return renderMission(); }
  if (act === 'cancel') { if (misSub === 'new') { location.hash = '#missions'; return; } misEdit = false; return renderMission(); }
  if (act === 'copy') { try { await navigator.clipboard.writeText(m.last.content); toast('Đã copy'); } catch { toast('Trình duyệt không cho copy. Bôi đen rồi copy tay.', true); } return; }
  if (act === 'view') {
    const tr = b.closest('tr'), more = tr.nextElementSibling;
    if (!more.hidden) { more.hidden = true; b.textContent = 'Xem'; return; }
    return busy(b, async () => { try { $('.bot-text', more).textContent = (await api('bots/run?' + qs({ id: tr.dataset.id }))).run.output; more.hidden = false; b.textContent = 'Ẩn'; } catch (err) { fail(err); } });
  }
  if (act === 'reset') {
    if (!(await ask({ title: 'Về kịch bản gốc?', text: 'Tên, mục tiêu, các bước và quyền hạn bạn đã sửa sẽ bị thay. Lịch và AI giữ nguyên.', ok: 'Về bản gốc', danger: true }))) return;
    try { await api('missions/reset', { id: m.id }); misEdit = false; toast('Đã về kịch bản gốc'); loadMissions(); } catch (err) { fail(err); }
  }
  if (act === 'del') {
    if (!(await ask({ title: `Xóa "${m.name}"?`, text: 'Kịch bản và lịch bị xóa hẳn. Kết quả cũ vẫn còn trong Nhật ký AI.', ok: 'Xóa nhiệm vụ', danger: true }))) return;
    try { await api('missions/delete', { id: m.id }); toast('Đã xóa nhiệm vụ'); location.hash = '#missions'; } catch (err) { fail(err); }
  }
  if (act === 'run') {
    const at = misSub;
    if (misEdit && !(await ask({ title: 'Bỏ phần đang sửa?', text: 'Nhiệm vụ sẽ chạy theo kịch bản đã lưu.', ok: 'Chạy' }))) return;
    misEdit = false;
    Object.assign(m, { running: true }); misData.busy = true; renderMissions();
    toast(`"${m.name}" đang chạy, có thể mất tới 2 phút`);
    try {
      const { mission } = await api('missions/run', { id: m.id });
      if (mission.last.ok) toast(`✓ ${mission.name}: xong`); else toast(`${mission.name}: ${mission.last.summary}`, true);
    } catch (err) { fail(err); }
    if (lastView === 'missions' && misSub === at && !misEdit) loadMissions(); else misData = null;
    reloadBadge();
  }
});
$('[data-view="missions"]').addEventListener('submit', (e) => {
  e.preventDefault();
  const f = e.target, v = Object.fromEntries(new FormData(f));
  if (f.id === 'misForm') {
    busy($('#misSave'), async () => {
      const on = (n) => $$(`input[name="${n}"]`, f).filter((x) => x.checked).map((x) => x.value);
      try {
        const { mission } = await api('missions', { ...(misSub === 'new' ? {} : { id: misSub }), name: v.name, goal: v.goal, output: v.output, steps: v.steps.split('\n'), data: on('data'), actions: on('actions') });
        misEdit = false; toast(`✓ Đã lưu ${mission.name}`);
        if (misSub === 'new') { history.replaceState(null, '', '#missions/' + mission.id); route(); } else loadMissions();
      } catch (err) { if (!err.handled) say($('#misFormMsg'), err.message); }
    });
  }
  if (f.id === 'misCfg') {
    busy($('#misCfgBtn'), async () => {
      try { await api('missions', { id: misSub, ...misCfgValues() }); toast('✓ Đã lưu cài đặt'); refreshMissions(); }
      catch (err) { if (!err.handled) say($('#misCfgMsg'), err.message); }
    });
  }
});

/* ===================== CÀI ĐẶT ===================== */
const field = (name) => document.querySelector(`[name="${name}"]`);
async function loadSettings() {
  try { const r = await api('settings'); renderSettings(r.settings); renderTfa(r.totp); } catch (err) { fail(err); }
}
function renderSettings(s) {
  current = s;
  const live = s.status.mode === 'live';
  $('#modeDot').className = 'dot' + (live ? ' live' : '');
  $('#modeText').textContent = live ? 'Shopee API thật' : 'Đang dùng dữ liệu giả';
  const mailOn = s.status.mail !== 'mock';
  $('#mailText').textContent = mailOn ? `Email: gửi thật (${s.status.mail === 'smtp' ? 'Gmail' : 'Resend'})` : 'Email: chế độ thử';
  const chip = (el, on, a, b) => { el.textContent = on ? a : b; el.className = 'chip ' + (on ? 'live' : 'mock'); };
  chip($('#shopeeChip'), live, 'Đang dùng API thật', s.status.hasShopeeKeys ? 'Đang bật dữ liệu giả' : 'Chưa có key');
  chip($('#mailChip'), mailOn, 'Gửi thật', 'Chế độ thử');

  field('allowRegister').checked = !!s.allowRegister;
  field('geoLookup').checked = !!s.geoLookup;
  field('maxDevices').value = s.maxDevices;
  field('announcement').value = s.announcement || '';
  $('#annCount').textContent = field('announcement').value.length;
  field('shopeeAppId').value = s.shopeeAppId || '';
  field('shopeeEndpoint').value = s.shopeeEndpoint || '';
  field('shopeeEndpoint').placeholder = s.defaults.shopeeEndpoint;
  field('useMock').checked = !!s.useMock;
  field('cashbackShare').value = Math.round((s.cashbackShare ?? 0.5) * 100);
  field('minPayout').value = s.minPayout;
  field('syncEnabled').checked = !!s.syncEnabled;
  field('syncEvery').value = s.syncEvery;
  field('notifyPayout').checked = !!s.notifyPayout;
  field('backupEnabled').checked = !!s.backupEnabled;
  field('backupHour').value = s.backupHour;
  field('backupKeep').value = s.backupKeep;
  field('mailFrom').value = s.mailFrom || '';
  field('mailProvider').value = s.mailProvider || 'resend';
  field('smtpUser').value = s.smtpUser || '';
  field('smtpHost').value = s.smtpHost || '';
  field('smtpPort').value = s.smtpPort || '';
  showProvider();
  field('appUrl').value = s.appUrl || '';
  for (const k of ['shopeeSecret', 'resendApiKey', 'smtpPass']) {
    field(k).value = '';
    field(k).placeholder = s[k].set ? `Đã lưu (${s[k].hint}) · để trống nếu giữ nguyên` : 'Chưa nhập';
    $(`[data-secret="${k}"]`).innerHTML = s[k].set
      ? `<span class="ok-dot">${icon('check').replace('<svg', '<svg width="14" height="14"')}Đã lưu, kết thúc bằng ${esc(s[k].hint.slice(-4))}</span><button type="button" class="link-danger" data-clear="${k}">Xóa</button>`
      : '';
  }
  updateExample();
  $('#updatedAt').textContent = s.status.updatedAt ? 'Cập nhật cấu hình lần cuối: ' + timeVN(s.status.updatedAt) : '';
}
// Chỉ hiện các ô của cách gửi đang chọn
function showProvider() {
  const p = field('mailProvider').value;
  for (const el of $$('[data-provider]')) el.hidden = el.dataset.provider !== p;
  field('mailFrom').placeholder = p === 'smtp' ? (field('smtpUser').value.trim() || 'ban@gmail.com') : 'LinkDeal <no-reply@ten-mien-cua-ban.vn>';
}
field('mailProvider').addEventListener('change', showProvider);
field('smtpUser').addEventListener('input', showProvider);
function updateExample() {
  const pct = Number(field('cashbackShare').value) || 0;
  const cb = Math.floor((30000 * pct) / 100 / 100) * 100;
  $('#cbExample').innerHTML = `Ví dụ: sản phẩm <b>300.000₫</b>, hoa hồng 10% = <b>30.000₫</b> → khách được hoàn <b>${money(cb)}</b>, bạn giữ <b>${money(30000 - cb)}</b>.
    Khách cần tích lũy đủ <b>${money(Number(field('minPayout').value) || 0)}</b> (đơn đã hoàn thành) mới vào nhóm "Cần trả ngay" ở Quản lý hoàn trả.`;
}
['cashbackShare', 'minPayout'].forEach((n) => field(n).addEventListener('input', updateExample));
field('announcement').addEventListener('input', (e) => { $('#annCount').textContent = e.target.value.length; });

// Lưu từng nhóm: chỉ gửi các trường của nhóm đó
for (const form of $$('form[data-fields]')) {
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const msg = $('[data-msg]', form);
    const body = {};
    for (const name of form.dataset.fields.split(',')) {
      const input = form.elements[name];
      if (input.type === 'checkbox') body[name] = input.checked;
      else if (name === 'cashbackShare') {
        const n = Number(input.value);
        if (input.value === '' || !(n >= 0 && n <= 100)) return say(msg, 'Tỉ lệ hoàn phải từ 0 đến 100%.');
        body[name] = n / 100;
      } else body[name] = input.value.trim();
    }
    busy(form.querySelector('[type=submit]'), async () => {
      try {
        const r = await api('settings', body);
        renderSettings(r.settings);
        say(msg, '');
        toast('✓ Đã lưu. Áp dụng ngay, không cần khởi động lại server.');
        loaded.revenue = false;
        if (form.dataset.sub === 'backup') loadBackups();
      } catch (err) { if (!err.handled) say(msg, err.message); }
    });
  });
}
document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-clear]');
  if (!b) return;
  const k = b.dataset.clear;
  const label = { shopeeSecret: 'Shopee Secret', resendApiKey: 'Resend API key', smtpPass: 'mật khẩu ứng dụng Gmail' }[k];
  if (!(await ask({ title: `Xóa ${label}?`, text: k === 'shopeeSecret' ? 'Trang mua sắm sẽ chuyển về dữ liệu giả cho đến khi nhập Secret mới.' : 'Email gửi bằng cách này sẽ chuyển về chế độ thử.', ok: 'Xóa', danger: true }))) return;
  try { const r = await api('settings', { clear: [k] }); renderSettings(r.settings); toast(`Đã xóa ${label}`); } catch (err) { fail(err); }
});
$('#testShopee').addEventListener('click', (e) => {
  const msg = $('[data-msg]', $('form[data-sub=shopee]'));
  const dirty = field('shopeeSecret').value || field('shopeeAppId').value !== (current?.shopeeAppId || '');
  say(msg, dirty ? 'Đang kiểm tra bằng key ĐÃ LƯU (bấm "Lưu Shopee" trước nếu vừa sửa)…' : 'Đang kiểm tra…', true);
  busy(e.currentTarget, async () => {
    try {
      const r = await api('test-shopee', {});
      if (r.ok) say(msg, `✓ Kết nối thành công (${r.ms} ms). Ví dụ: ${r.sample || 'không có sản phẩm'}`, true);
      else say(msg, `✗ Không kết nối được: ${r.error}`);
    } catch (err) { if (!err.handled) say(msg, err.message); }
  });
});
$('#testMail').addEventListener('click', (e) => {
  const msg = $('#testMailMsg');
  const to = $('#testMailTo').value.trim();
  if (!to) { $('#testMailTo').focus(); return say(msg, 'Nhập email nhận thư thử.'); }
  say(msg, 'Đang gửi bằng cấu hình ĐÃ LƯU…', true);
  busy(e.currentTarget, async () => {
    try {
      const r = await api('test-mail', { to });
      if (!r.ok) say(msg, '✗ ' + r.error);
      else if (r.mock) say(msg, current?.mailProvider === 'smtp' ? 'Đang ở chế độ thử: thư chỉ in ra cửa sổ chạy server. Nhập địa chỉ Gmail và mật khẩu ứng dụng, bấm "Lưu email" rồi thử lại.' : 'Đang ở chế độ thử: thư chỉ in ra cửa sổ chạy server. Nhập Resend API key và địa chỉ gửi, bấm "Lưu email" rồi thử lại.');
      else say(msg, `✓ ${current?.mailProvider === 'smtp' ? 'Máy chủ Gmail' : 'Resend'} đã nhận thư gửi tới ${to}. Kiểm tra hộp thư (cả mục Spam/Quảng cáo).`, true);
    } catch (err) { if (!err.handled) say(msg, err.message); }
  });
});
$('#pwForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const msg = $('[data-msg]', e.currentTarget);
  busy(e.currentTarget.querySelector('[type=submit]'), async () => {
    try {
      await api('password', { oldPassword: $('#oldPw').value, newPassword: $('#newPw').value });
      $('#pwForm').reset();
      say(msg, '');
      toast('✓ Đã đổi mật khẩu quản trị');
    } catch (err) { if (!err.handled) say(msg, err.message); }
  });
});

/* ===================== Đồng bộ Shopee ===================== */
function renderSync(s) {
  if (!s) return;
  const el = $('#syncLine');
  const last = s.last || {};
  const result = last.lastAt ? `Lần cuối ${ago(last.lastAt)}: ${int(last.added)} đơn mới, ${int(last.updated)} cập nhật${last.unmatched ? `, ${int(last.unmatched)} không khớp khách` : ''}.` : 'Chưa đồng bộ lần nào.';
  const err = last.lastErrorAt && (!last.lastAt || last.lastErrorAt > last.lastAt) ? ` <b class="neg">Lỗi lần gần nhất (${ago(last.lastErrorAt)}): ${esc(last.lastError)}</b>` : '';
  el.innerHTML = !s.available
    ? 'Nhập đơn bằng file CSV, hoặc nhập Shopee App ID + Secret ở <a href="#settings/shopee">Cài đặt → Shopee API</a> để tự đồng bộ.'
    : !s.live ? `Đang bật "Dùng dữ liệu giả" nên không tự đồng bộ. ${result}${err}`
    : `${s.enabled ? `Tự đồng bộ với Shopee mỗi ${int(s.every)} phút (đơn ${int(s.days)} ngày gần nhất).` : 'Tự đồng bộ đang tắt.'} ${result}${err}`;
  $('#syncBtn').hidden = !s.available;
  $('#csvBtn').className = 'btn ' + (s.available ? 'ghost' : 'primary');
}
$('#syncBtn').addEventListener('click', (e) => busy(e.currentTarget, async () => {
  $('#syncLine').textContent = 'Đang lấy đơn từ Shopee…';
  try {
    const r = await api('orders/sync', {});
    const l = r.sync.last;
    toast(`✓ Đồng bộ xong: ${int(l.added)} đơn mới, ${int(l.updated)} cập nhật`);
    loaded.refunds = false;
    await loadRevenue();
  } catch (err) { fail(err); loadRevenue(); }
}));

/* ===================== Sao lưu ===================== */
const kb = (n) => (n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB');
async function loadBackups() {
  try { renderBackups(await api('backups')); } catch (err) { fail(err); }
}
function renderBackups(b) {
  const last = b.last || {};
  $('#backupSub').textContent = `${b.storage === 'postgres' ? 'PostgreSQL (pg_dump, khôi phục bằng pg_restore)' : 'File data/db.json'} · lưu tại ${b.dir}`;
  const err = last.lastErrorAt && (!last.lastAt || last.lastErrorAt > last.lastAt);
  $('#backupErr').hidden = !err;
  if (err) $('#backupErr').textContent = `Lần sao lưu gần nhất bị lỗi (${timeVN(last.lastErrorAt)}): ${last.lastError}`;
  $('#backupList').innerHTML = b.items.length ? `<div class="table-wrap"><table><thead><tr><th>Bản sao lưu</th><th>Lúc</th><th class="r">Dung lượng</th><th></th></tr></thead><tbody>
    ${b.items.map((x, i) => `<tr><td><code>${esc(x.name)}</code>${i === 0 ? ' <span class="pill ok plain">Mới nhất</span>' : ''}</td><td>${timeVN(x.at)}</td><td class="r">${kb(x.size)}</td>
      <td class="r"><a class="btn ghost sm" href="/api/admin/backups/file?name=${encodeURIComponent(x.name)}" download><i data-i="download"></i>Tải về</a></td></tr>`).join('')}
    </tbody></table></div>` : `<div class="empty"><b>Chưa có bản sao lưu nào</b><p>${b.enabled ? `Bản đầu tiên sẽ được tạo sau ${b.hour} giờ hôm nay, hoặc bấm "Sao lưu ngay".` : 'Sao lưu tự động đang tắt. Bấm "Sao lưu ngay" để tạo một bản.'}</p></div>`;
  hydrate($('#backupList'));
}
$('#backupNow').addEventListener('click', (e) => busy(e.currentTarget, async () => {
  try {
    const res = await fetch('/api/admin/backups', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    const r = await res.json().catch(() => ({}));
    if (r.items) renderBackups(r);
    if (!res.ok) return toast(r.error || 'Sao lưu thất bại', true);
    toast(`✓ Đã sao lưu: ${r.items[0]?.name} (${kb(r.items[0]?.size || 0)})`);
  } catch (err) { fail(err); }
}));

/* ===================== Xác thực 2 bước ===================== */
function renderTfa(st) {
  const chip = $('#tfaChip');
  chip.textContent = st.enabled ? 'Đang bật' : 'Đang tắt';
  chip.className = 'chip ' + (st.enabled ? 'live' : 'mock');
  $('#tfaBody').innerHTML = st.enabled ? `
    <p class="tfa-state">Bật từ <b>${timeVN(st.enabledAt)}</b>. Còn <b class="${st.recoveryLeft < 3 ? 'neg' : ''}">${st.recoveryLeft}</b>/10 mã dự phòng.</p>
    <p class="sub">Mỗi lần đăng nhập: nhập mật khẩu, rồi nhập mã 6 số đang hiện trong app. Mất điện thoại thì dùng một mã dự phòng (mỗi mã dùng 1 lần).</p>
    <form class="tfa-form" id="tfaRecForm" novalidate>
      <label class="field"><span>Tạo bộ mã dự phòng mới <em class="opt">(bộ cũ hết hiệu lực)</em></span>
        <span class="inline"><input name="code" class="code-in" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="Mã 6 số trong app" /><button class="btn ghost" type="submit">Tạo mã mới</button></span></label>
    </form>
    <details class="adv"><summary>Tắt xác thực 2 bước</summary>
      <form class="tfa-form" id="tfaOffForm" novalidate>
        <p class="sub">Không khuyến khích: tắt rồi thì chỉ cần mật khẩu là vào được trang quản trị.</p>
        <div class="row-2">
          <label class="field"><span>Mật khẩu quản trị</span><input name="password" type="password" autocomplete="current-password" maxlength="100" /></label>
          <label class="field"><span>Mã 6 số hoặc mã dự phòng</span><input name="code" class="code-in" autocomplete="one-time-code" maxlength="12" /></label>
        </div>
        <div class="actions"><button class="btn danger" type="submit">Tắt xác thực 2 bước</button></div>
      </form>
    </details>
    <p class="msg" id="tfaMsg" role="status"></p>` : `
    <ol class="tfa-steps">
      <li>Cài app xác thực trên điện thoại: <b>Google Authenticator</b> hoặc <b>Microsoft Authenticator</b> (miễn phí).</li>
      <li>Bấm nút dưới, quét mã QR bằng app.</li>
      <li>Nhập mã 6 số app hiện ra để xác nhận. Lưu lại 10 mã dự phòng.</li>
    </ol>
    <div id="tfaSetup"></div>
    <p class="msg" id="tfaMsg" role="status"></p>
    <div class="actions" id="tfaStartRow"><button class="btn primary" type="button" id="tfaStart"><i data-i="shield"></i>Bật xác thực 2 bước</button></div>`;
  hydrate($('#tfaBody'));
}
function showRecovery(codes) {
  const txt = 'LinkDeal - mã dự phòng quản trị (mỗi mã dùng 1 lần)\n' + timeVN(Date.now()) + '\n\n' + codes.join('\n') + '\n';
  $('#tfaBody').innerHTML = `
    <div class="rec-box">
      <b>Lưu 10 mã dự phòng này ngay</b>
      <p class="sub">Mất điện thoại thì đăng nhập bằng một trong các mã này (mỗi mã dùng 1 lần). Mã <b>chỉ hiện một lần</b>; cất ở nơi an toàn, không lưu chung với mật khẩu.</p>
      <ul class="codes">${codes.map((c) => `<li>${esc(c)}</li>`).join('')}</ul>
      <div class="actions">
        <button class="btn ghost" type="button" id="recCopy"><i data-i="copy"></i>Chép</button>
        <button class="btn ghost" type="button" id="recSave"><i data-i="download"></i>Tải file .txt</button>
        <button class="btn primary" type="button" id="recDone">Tôi đã lưu các mã này</button>
      </div>
    </div>`;
  hydrate($('#tfaBody'));
  $('#recCopy').onclick = () => navigator.clipboard.writeText(codes.join('\n')).then(() => toast('Đã chép 10 mã dự phòng'));
  $('#recSave').onclick = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([txt], { type: 'text/plain;charset=utf-8' }));
    a.download = 'linkdeal-ma-du-phong.txt'; a.click(); URL.revokeObjectURL(a.href);
  };
  $('#recDone').onclick = () => loadSettings();
}
$('#tfaCard').addEventListener('click', async (e) => {
  if (!e.target.closest('#tfaStart')) return;
  const msg = $('#tfaMsg');
  busy(e.target.closest('#tfaStart'), async () => {
    try {
      const r = await api('2fa/start', {});
      $('#tfaStartRow').hidden = true;
      $('#tfaSetup').innerHTML = `
        <div class="tfa-qr">
          <div class="qr-img">${r.svg}</div>
          <div>
            <p class="sub">Quét mã bằng app. Không quét được thì chọn "Nhập khóa thiết lập" trong app và gõ:</p>
            <code class="tfa-secret">${esc(r.secret)}</code>
            <form class="tfa-form" id="tfaOnForm" novalidate>
              <label class="field"><span>Mã 6 số app đang hiện</span>
                <span class="inline"><input name="code" class="code-in" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="123456" /><button class="btn primary" type="submit">Xác nhận & bật</button></span></label>
            </form>
          </div>
        </div>`;
      $('#tfaOnForm [name=code]').focus();
      say(msg, '');
    } catch (err) { if (!err.handled) say(msg, err.message); }
  });
});
$('#tfaCard').addEventListener('submit', (e) => {
  e.preventDefault();
  const f = e.target, msg = $('#tfaMsg');
  const code = f.elements.code?.value.trim();
  if (!code) return say(msg, 'Nhập mã trong app xác thực.');
  busy(f.querySelector('[type=submit]'), async () => {
    try {
      if (f.id === 'tfaOnForm') {
        const r = await api('2fa/enable', { code });
        $('#tfaChip').textContent = 'Đang bật'; $('#tfaChip').className = 'chip live';
        toast('✓ Đã bật xác thực 2 bước. Các phiên quản trị khác đã bị đăng xuất.');
        showRecovery(r.recoveryCodes);
      } else if (f.id === 'tfaRecForm') {
        const r = await api('2fa/recovery', { code });
        toast('✓ Đã tạo bộ mã dự phòng mới, bộ cũ hết hiệu lực');
        showRecovery(r.recoveryCodes);
      } else if (f.id === 'tfaOffForm') {
        const r = await api('2fa/disable', { password: f.elements.password.value, code });
        toast('Đã tắt xác thực 2 bước');
        renderTfa(r);
      }
    } catch (err) { if (!err.handled) say(msg, err.message); }
  });
});

/* ===================== Khởi động ===================== */
(async () => {
  try {
    const st = await api('status');
    if (st.loggedIn) await openApp(); else showGate(st.configured);
  } catch (err) {
    if (!err.handled) { showGate(true); say($('#gateMsg'), err.message); }
  }
})();
