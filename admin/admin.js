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
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
  eye: '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>',
  flask: '<path d="M9 3h6M10 3v6L4.5 18.5A2 2 0 0 0 6.2 21h11.6a2 2 0 0 0 1.7-2.5L14 9V3"/><path d="M7 15h10"/>',
  plug: '<path d="M12 22v-5M9 8V2M15 8V2M18 8v4a6 6 0 0 1-12 0V8z"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  receipt: '<path d="M4 2v20l3-2 3 2 3-2 3 2 3-2 1 .7V2l-3 2-3-2-3 2-3-2-3 2z"/><path d="M8 8h8M8 12h8M8 16h5"/>',
  wallet: '<path d="M20 7H5a2 2 0 0 1 0-4h13v4"/><path d="M3 5v14a2 2 0 0 0 2 2h15V7"/><circle cx="16" cy="14" r="1.5"/>',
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
function ask({ title, text = '', ok = 'Đồng ý', danger = false, input = null, validate = null }) {
  const dlg = $('#ask');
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
function showGate(configured) {
  setupMode = !configured;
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
  const password = $('#gatePw').value;
  if (setupMode && password !== $('#gatePw2').value) return say(msg, 'Hai mật khẩu chưa khớp.');
  busy($('#gateBtn'), async () => {
    try {
      await api(setupMode ? 'setup' : 'login', setupMode ? { code: $('#setupCode').value, password } : { password });
      $('#gateForm').reset();
      await openApp();
    } catch (err) { say(msg, err.message); }
  });
});
$('#logoutBtn').addEventListener('click', async () => {
  await api('logout', {}).catch(() => {});
  showGate(true);
});

/* ===================== Điều hướng ===================== */
let current = null; // cấu hình đang lưu
const loaded = {};
function route() {
  if ($('#app').hidden) return;
  const [view, sub] = (location.hash.slice(1) || 'revenue').split('/');
  const v = ['revenue', 'customers', 'settings'].includes(view) ? view : 'revenue';
  $$('.view').forEach((el) => { el.hidden = el.dataset.view !== v; });
  $$('[data-nav]').forEach((a) => { if (a.dataset.nav === v) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  document.title = { revenue: 'Doanh thu', customers: 'Khách hàng', settings: 'Cài đặt' }[v] + ' – LinkDeal Quản trị';
  if (v === 'settings') {
    const s = ['general', 'shopee', 'cashback', 'mail', 'security'].includes(sub) ? sub : 'general';
    $$('.settings-body > .card').forEach((f) => { f.hidden = f.dataset.sub !== s; });
    $$('.subnav a').forEach((a) => a.setAttribute('aria-current', String(a.dataset.sub === s)));
  }
  if (!loaded[v]) { loaded[v] = true; ({ revenue: loadRevenue, customers: loadCustomers, settings: loadSettings })[v](); }
}
window.addEventListener('hashchange', route);

async function openApp() {
  $('#gate').hidden = true;
  $('#app').hidden = false;
  for (const k in loaded) delete loaded[k];
  await loadSettings(); // cần cho thanh trạng thái và ví dụ hoàn tiền
  loaded.settings = true;
  route();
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
  $('#payoutSub').textContent = `Đơn đã hoàn thành, chưa chuyển tiền. Mức tối thiểu để chi trả: ${money(p.min)}.`;
  if (!p.items.length) {
    $('#payouts').innerHTML = `<div class="empty"><div class="ico"><i data-i="wallet"></i></div><b>Không có khoản nào cần chi trả</b><p>Khi đơn của khách chuyển sang "Hoàn thành", số tiền hoàn sẽ hiện ở đây.</p></div>`;
    return hydrate($('#payouts'));
  }
  $('#payouts').innerHTML = `<ul class="list">${p.items.slice(0, 8).map((x) => `
    <li><span class="av">${initials(x.phone)}</span>
      <div class="grow"><div class="t1">${phoneVN(x.phone)}</div><div class="t2">${int(x.orders)} đơn · từ ${dateVN(x.since)}${x.ready ? '' : ' · chưa đủ mức tối thiểu'}</div></div>
      <span class="amount">${money(x.amount)}</span>
      <button class="btn ${x.ready ? 'primary' : 'ghost'} sm" type="button" data-pay="${esc(x.phone)}" data-amount="${x.amount}">Đã chuyển</button></li>`).join('')}</ul>
    <div class="more">Tổng cần chi trả: <b>${money(p.total)}</b>${p.items.length > 8 ? ` · ${p.items.length - 8} khách khác ở mục Khách hàng (lọc "Cần chi trả hoàn")` : ''}</div>`;
}
$('#payouts').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-pay]');
  if (!b) return;
  const ok = await ask({ title: 'Xác nhận đã chuyển tiền hoàn', text: `Đánh dấu đã chuyển ${money(b.dataset.amount)} cho ${phoneVN(b.dataset.pay)}. Các đơn tương ứng sẽ chuyển sang "Đã trả hoàn".`, ok: 'Đã chuyển' });
  if (!ok) return;
  try { const r = await api('payout', { phone: b.dataset.pay }); toast(`✓ Đã ghi nhận chi trả ${money(r.amount)} (${r.orders} đơn)`); loadRevenue(); loaded.customers = false; } catch (err) { fail(err); }
});

function renderTop(top, totalCommission) {
  if (!top.length) {
    $('#topCustomers').innerHTML = `<div class="empty"><div class="ico"><i data-i="users"></i></div><b>Chưa có dữ liệu</b><p>Đơn có Sub ID khớp tài khoản khách sẽ được tính ở đây.</p></div>`;
    return hydrate($('#topCustomers'));
  }
  const max = top[0].commission || 1;
  $('#topCustomers').innerHTML = `<ul class="list">${top.map((c, i) => `
    <li class="click" data-open="${esc(c.phone)}" style="cursor:pointer"><span class="rank">${i + 1}</span>
      <div class="grow"><div class="t1">${phoneVN(c.phone)}</div><div class="t2">${int(c.orders)} đơn · doanh số ${money(c.gmv)}</div>
        <div class="bar-mini"><i style="width:${Math.max(3, (c.commission / max) * 100)}%"></i></div></div>
      <span class="amount">${money(c.commission)}</span></li>`).join('')}</ul>
    <div class="more">${totalCommission ? Math.round((top.reduce((s, c) => s + c.commission, 0) / totalCommission) * 100) : 0}% tổng hoa hồng đến từ ${top.length} khách này</div>`;
}
$('#topCustomers').addEventListener('click', (e) => { const li = e.target.closest('[data-open]'); if (li) openCustomer(li.dataset.open); });

const STATUS_PILL = { pending: '<span class="pill warn">Chờ duyệt</span>', completed: '<span class="pill ok">Hoàn thành</span>', cancelled: '<span class="pill bad">Đã hủy</span>' };
let orderT;
['input', 'change'].forEach((ev) => { $('#orderQ').addEventListener(ev, () => { clearTimeout(orderT); orderT = setTimeout(loadOrders, 250); }); });
$('#orderStatus').addEventListener('change', loadOrders);
async function loadOrders() {
  const { from, to } = rangeBounds(range);
  try {
    const r = await api('orders?' + qs({ from, to, status: $('#orderStatus').value, q: $('#orderQ').value.trim() }));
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
        <td>${STATUS_PILL[o.status] || ''}${o.payout === 'paid' ? ' <span class="pill info plain">Đã trả hoàn</span>' : ''}</td></tr>`).join('')}
      </tbody></table></div>${r.total > r.items.length ? `<div class="more">Hiện ${r.items.length}/${int(r.total)} dòng mới nhất. Dùng ô tìm kiếm hoặc bộ lọc để thu hẹp.</div>` : ''}`;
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
$('#custQ').addEventListener('input', () => { clearTimeout(custT); custT = setTimeout(loadCustomers, 250); });
$('#custFilter').addEventListener('change', loadCustomers);
$('#custSort').addEventListener('change', loadCustomers);
async function loadCustomers() {
  try {
    const r = await api('customers?' + qs({ q: $('#custQ').value.trim(), filter: $('#custFilter').value, sort: $('#custSort').value }));
    customers = r.items;
    const s = r.stats;
    $('#custStats').innerHTML = `
      <div class="kpi"><span>Tổng khách hàng</span><b>${int(s.all)}</b></div>
      <div class="kpi"><span>Mới trong 7 ngày</span><b>${int(s.new7)}</b></div>
      <div class="kpi"><span>Hoạt động 7 ngày</span><b>${int(s.active7)}</b></div>
      <div class="kpi"><span>Đang bị khóa</span><b>${int(s.disabled)}</b></div>`;
    if (!customers.length) {
      $('#custTable').innerHTML = `<div class="empty"><div class="ico"><i data-i="users"></i></div><b>${s.all ? 'Không có khách phù hợp' : 'Chưa có khách hàng'}</b><p>${s.all ? 'Thử từ khóa hoặc bộ lọc khác.' : 'Khách đăng ký ở trang mua sắm sẽ hiện ở đây.'}</p></div>`;
      return hydrate($('#custTable'));
    }
    $('#custTable').innerHTML = `<div class="table-wrap"><table><thead><tr>
      <th>Khách hàng</th><th>Tham gia</th><th>Đăng nhập gần nhất</th><th class="r">Link</th><th class="r">Đơn</th><th class="r">Hoa hồng</th><th class="r">Cần trả hoàn</th><th>Trạng thái</th></tr></thead><tbody>
      ${customers.map((c) => `<tr class="click" data-open="${esc(c.phone)}" tabindex="0">
        <td><div class="who"><span class="av">${initials(c.phone)}</span><div><div class="t1">${phoneVN(c.phone)}</div><div class="t2">${esc(c.email || 'Chưa có email')}</div></div></div></td>
        <td>${dateVN(c.createdAt)}</td><td><div>${ago(c.lastLoginAt)}</div>${c.lastIp ? `<div class="t2 clip" title="${esc(c.lastDevice)}">${esc(c.lastIp)}${c.lastLoc ? ' · ' + esc(c.lastLoc) : ''}</div>` : ''}</td>
        <td class="r">${int(c.links)}</td><td class="r">${int(c.orders)}</td><td class="r">${money(c.commission)}</td>
        <td class="r">${c.owed ? `<b>${money(c.owed)}</b>` : '–'}</td>
        <td>${c.disabled ? '<span class="pill bad">Đã khóa</span>' : c.devices ? `<span class="pill ok">Online · ${c.devices}</span>` : '<span class="pill">Offline</span>'}</td></tr>`).join('')}
      </tbody></table></div>${r.total > customers.length ? `<div class="more">Hiện ${customers.length}/${int(r.total)} khách. Dùng ô tìm kiếm để thu hẹp.</div>` : ''}`;
  } catch (err) { fail(err); }
}
$('#custTable').addEventListener('click', (e) => { const tr = e.target.closest('[data-open]'); if (tr) openCustomer(tr.dataset.open); });
$('#custTable').addEventListener('keydown', (e) => { if (e.key === 'Enter') { const tr = e.target.closest('[data-open]'); if (tr) openCustomer(tr.dataset.open); } });

$('#exportCsv').addEventListener('click', () => {
  const head = ['So dien thoai', 'Email', 'Ma Sub ID', 'Ngay tham gia', 'Dang nhap gan nhat', 'So link', 'So don', 'Hoa hong', 'Da hoan', 'Can tra hoan', 'Trang thai', 'Ghi chu'];
  const rows = customers.map((c) => [phoneVN(c.phone).replace(/\s/g, ''), c.email, c.code, dateVN(c.createdAt), c.lastLoginAt ? timeVN(c.lastLoginAt) : '', c.links, c.orders, c.commission, c.paid, c.owed, c.disabled ? 'Da khoa' : 'Hoat dong', c.note]);
  const csv = '﻿' + [head, ...rows].map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  a.download = `khach-hang-linkdeal-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  toast(`Đã xuất ${customers.length} khách hàng`);
});

// ----- Ngăn chi tiết khách -----
let detail = null;
async function openCustomer(phone) {
  const dlg = $('#drawer');
  $('#drawerBody').innerHTML = '<div class="d-body"><div class="skeleton"></div><div class="skeleton"></div></div>';
  if (!dlg.open) dlg.showModal();
  try {
    detail = await api('customer?' + qs({ phone }));
    renderDrawer();
  } catch (err) { dlg.close(); fail(err); }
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
  const { customer: c, devices, links, linksTotal, orders: ods, access = [] } = detail;
  $('#drawerBody').innerHTML = `
    <div class="d-head"><span class="av">${initials(c.phone)}</span>
      <div><h3 id="dTitle">${phoneVN(c.phone)}</h3><div>${c.disabled ? '<span class="pill bad">Đã khóa</span>' : c.devices ? `<span class="pill ok">Đang đăng nhập ${c.devices} thiết bị</span>` : '<span class="pill">Offline</span>'}</div></div>
      <button class="x" type="button" data-close aria-label="Đóng"><i data-i="x"></i></button></div>
    <div class="d-body">
      <div class="mini-stats">
        <div><span>Hoa hồng</span><b>${money(c.commission)}</b></div>
        <div><span>Đã hoàn</span><b>${money(c.paid)}</b></div>
        <div><span>Cần trả hoàn</span><b>${money(c.owed)}</b></div>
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
      <section class="d-sec"><h4>Ghi chú nội bộ</h4>
        <div class="note-row"><textarea id="noteText" maxlength="500" placeholder="Chỉ quản trị viên thấy. Ví dụ: số tài khoản nhận hoàn, lưu ý…">${esc(c.note)}</textarea>
        <button class="btn ghost sm" type="button" data-act="note">Lưu</button></div>
      </section>
      <section class="d-sec"><h4>Thao tác</h4>
        <div class="d-actions">
          ${c.owed ? `<button class="btn primary sm" type="button" data-act="pay">Đã chuyển ${money(c.owed)}</button>` : ''}
          <button class="btn ghost sm" type="button" data-act="logout" ${c.devices ? '' : 'disabled'}>Đăng xuất mọi thiết bị</button>
          <button class="btn ghost sm" type="button" data-act="password">Đặt mật khẩu tạm</button>
          <button class="btn ${c.disabled ? 'ghost' : 'danger-ghost'} sm" type="button" data-act="${c.disabled ? 'unlock' : 'lock'}">${c.disabled ? 'Mở khóa tài khoản' : 'Khóa tài khoản'}</button>
          <button class="btn danger-ghost sm" type="button" data-act="delete">Xóa tài khoản</button>
        </div>
      </section>
      <section class="d-sec">
        <div class="tabs" role="tablist">
          <button type="button" role="tab" data-tab="orders" aria-selected="${tab === 'orders'}">Đơn hàng (${ods.length})</button>
          <button type="button" role="tab" data-tab="links" aria-selected="${tab === 'links'}">Link đã tạo (${int(linksTotal)})</button>
          <button type="button" role="tab" data-tab="access" aria-selected="${tab === 'access'}">Truy cập (${access.length})</button>
        </div>
        ${tab === 'access' ? accessList(access) : tab === 'orders'
          ? (ods.length ? `<ul class="list">${ods.map((o) => `<li><div class="grow"><div class="t1 clip">${esc(o.name || '#' + o.orderId)}</div><div class="t2">${dateVN(o.purchaseTime)} · #${esc(o.orderId)} · hoa hồng ${money(o.commission)}</div></div>
              <div style="text-align:right"><div class="amount">${o.status === 'cancelled' ? '–' : money(o.cashback)}</div>${STATUS_PILL[o.status]}${o.payout === 'paid' ? ' <span class="pill info plain">Đã trả</span>' : ''}</div></li>`).join('')}</ul>`
            : '<div class="empty"><p>Chưa có đơn nào từ khách này.</p></div>')
          : (links.length ? `<ul class="list">${links.map((l) => `<li><div class="grow"><div class="t1 clip">${esc(l.name || l.productLink)}</div><div class="t2">${timeVN(l.createdAt)} · ${l.price ? money(l.price) : ''} · <a href="${esc(l.shortLink)}" target="_blank" rel="noopener noreferrer">${esc(l.shortLink)}</a></div></div>
              <span class="amount">${l.cashback ? 'Hoàn ~' + money(l.cashback) : ''}</span></li>`).join('')}</ul>${linksTotal > links.length ? `<div class="more">Hiện 50/${int(linksTotal)} link mới nhất</div>` : ''}`
            : '<div class="empty"><p>Khách chưa tạo link nào.</p></div>')}
      </section>
    </div>`;
  hydrate($('#drawerBody'));
}
$('#drawer').addEventListener('click', async (e) => {
  if (e.target === e.currentTarget || e.target.closest('[data-close]')) return $('#drawer').close();
  const t = e.target.closest('[data-tab]');
  if (t) return renderDrawer(t.dataset.tab);
  const b = e.target.closest('[data-act]');
  if (!b) return;
  const c = detail.customer, who = phoneVN(c.phone), act = b.dataset.act;
  const body = { phone: c.phone, action: act };
  if (act === 'note') body.note = $('#noteText').value;
  if (act === 'pay') {
    if (!(await ask({ title: 'Xác nhận đã chuyển tiền hoàn', text: `Đánh dấu đã chuyển ${money(c.owed)} cho ${who}.`, ok: 'Đã chuyển' }))) return;
    try { const r = await api('payout', { phone: c.phone }); toast(`✓ Đã ghi nhận chi trả ${money(r.amount)}`); loaded.revenue = false; return openCustomer(c.phone); } catch (err) { return fail(err); }
  }
  if (act === 'lock' && !(await ask({ title: `Khóa tài khoản ${who}?`, text: 'Khách bị đăng xuất khỏi mọi thiết bị và không đăng nhập được cho đến khi mở khóa. Lịch sử và tiền hoàn được giữ nguyên.', ok: 'Khóa tài khoản', danger: true }))) return;
  if (act === 'logout' && !(await ask({ title: 'Đăng xuất mọi thiết bị?', text: `${who} sẽ phải đăng nhập lại trên tất cả thiết bị.`, ok: 'Đăng xuất' }))) return;
  if (act === 'password') {
    const pw = await ask({ title: 'Đặt mật khẩu tạm', text: `Đặt mật khẩu mới cho ${who}, rồi gửi cho khách qua kênh riêng. Khách nên đổi lại sau khi đăng nhập. Mọi thiết bị của khách sẽ bị đăng xuất.`, ok: 'Đặt mật khẩu', input: { label: 'Mật khẩu tạm (ít nhất 5 ký tự)', value: Math.random().toString(36).slice(2, 10) }, validate: (v) => (v.length < 5 ? 'Mật khẩu phải có ít nhất 5 ký tự.' : '') });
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
      if (act === 'delete') { $('#drawer').close(); loadCustomers(); loaded.customers = true; return; }
      detail.customer = r.customer;
      if (act === 'logout' || act === 'lock' || act === 'password') detail.devices = [];
      renderDrawer();
      if (!$('[data-view=customers]').hidden) { loadCustomers(); loaded.customers = true; }
    } catch (err) { fail(err); }
  });
});

/* ===================== CÀI ĐẶT ===================== */
const field = (name) => document.querySelector(`[name="${name}"]`);
async function loadSettings() {
  try { const r = await api('settings'); renderSettings(r.settings); } catch (err) { fail(err); }
}
function renderSettings(s) {
  current = s;
  const live = s.status.mode === 'live';
  $('#modeDot').className = 'dot' + (live ? ' live' : '');
  $('#modeText').textContent = live ? 'Shopee API thật' : 'Đang dùng dữ liệu giả';
  $('#mailText').textContent = s.status.mail === 'resend' ? 'Email: gửi thật' : 'Email: chế độ thử';
  const chip = (el, on, a, b) => { el.textContent = on ? a : b; el.className = 'chip ' + (on ? 'live' : 'mock'); };
  chip($('#shopeeChip'), live, 'Đang dùng API thật', s.status.hasShopeeKeys ? 'Đang bật dữ liệu giả' : 'Chưa có key');
  chip($('#mailChip'), s.status.mail === 'resend', 'Gửi thật', 'Chế độ thử');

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
  field('mailFrom').value = s.mailFrom || '';
  field('appUrl').value = s.appUrl || '';
  for (const k of ['shopeeSecret', 'resendApiKey']) {
    field(k).value = '';
    field(k).placeholder = s[k].set ? `Đã lưu (${s[k].hint}) · để trống nếu giữ nguyên` : 'Chưa nhập';
    $(`[data-secret="${k}"]`).innerHTML = s[k].set
      ? `<span class="ok-dot">${icon('check').replace('<svg', '<svg width="14" height="14"')}Đã lưu, kết thúc bằng ${esc(s[k].hint.slice(-4))}</span><button type="button" class="link-danger" data-clear="${k}">Xóa</button>`
      : '';
  }
  updateExample();
  $('#updatedAt').textContent = s.status.updatedAt ? 'Cập nhật cấu hình lần cuối: ' + timeVN(s.status.updatedAt) : '';
}
function updateExample() {
  const pct = Number(field('cashbackShare').value) || 0;
  const cb = Math.floor((30000 * pct) / 100 / 100) * 100;
  $('#cbExample').innerHTML = `Ví dụ: sản phẩm <b>300.000₫</b>, hoa hồng 10% = <b>30.000₫</b> → khách được hoàn <b>${money(cb)}</b>, bạn giữ <b>${money(30000 - cb)}</b>.
    Khách cần tích lũy đủ <b>${money(Number(field('minPayout').value) || 0)}</b> (đơn đã hoàn thành) mới vào danh sách chi trả.`;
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
      } catch (err) { if (!err.handled) say(msg, err.message); }
    });
  });
}
document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-clear]');
  if (!b) return;
  const k = b.dataset.clear;
  const label = k === 'shopeeSecret' ? 'Shopee Secret' : 'Resend API key';
  if (!(await ask({ title: `Xóa ${label}?`, text: k === 'shopeeSecret' ? 'Trang mua sắm sẽ chuyển về dữ liệu giả cho đến khi nhập Secret mới.' : 'Email sẽ chuyển về chế độ thử.', ok: 'Xóa', danger: true }))) return;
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

/* ===================== Khởi động ===================== */
(async () => {
  try {
    const st = await api('status');
    if (st.loggedIn) await openApp(); else showGate(st.configured);
  } catch (err) {
    if (!err.handled) { showGate(true); say($('#gateMsg'), err.message); }
  }
})();
