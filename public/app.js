const $ = (s) => document.querySelector(s);
const state = { q: '', sort: 'relevance', page: 1, items: [], loading: false, phone: null };

const fmtPrice = (n) => n.toLocaleString('vi-VN') + '₫';
const fmtSales = (n) => (n >= 1000 ? (n / 1000).toFixed(1).replace('.0', '') + 'k' : n);
const fmtPhone = (p) => (p || '').replace(/^\+84/, '0').replace(/^(\d{4})(\d{3})(\d{3})$/, '$1 $2 $3');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Gọi API; tự quay về màn đăng nhập nếu phiên hết hiệu lực
async function api(path, { method, body } = {}) {
  method = method || (body !== undefined ? 'POST' : 'GET');
  const res = await fetch(path, {
    method,
    headers: body !== undefined || method === 'POST' ? { 'Content-Type': 'application/json' } : {},
    body: body !== undefined ? JSON.stringify(body) : method === 'POST' ? '{}' : undefined,
    credentials: 'same-origin',
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && data.code) {
    // Báo lý do khi bị đá ra hoặc hết hạn; lần đầu vào chưa đăng nhập thì không báo
    showLogin(data.code === 'NO_SESSION' ? '' : data.error);
    throw Object.assign(new Error(data.error), { handled: true });
  }
  if (!res.ok) throw new Error(data.error || `Lỗi ${res.status}`);
  return data;
}

// ===================== ĐĂNG NHẬP =====================
function showLogin(message) {
  state.phone = null;
  clearTimeout(expiryTimer);
  $('#appView').hidden = true;
  $('#loginView').hidden = false;
  document.querySelectorAll('dialog[open]').forEach((d) => d.close());
  if (!$('#phone').value) $('#phone').value = localStorage.getItem('last_phone') || '';
  loginMsg(message, true);
  $('#phone').focus();
}
// Đến giờ reset (4:00 sáng) thì tự kiểm tra lại phiên -> server báo hết hạn -> về màn đăng nhập
let expiryTimer;
function scheduleExpiry(expiresAt) {
  clearTimeout(expiryTimer);
  if (!expiresAt) return;
  const ms = Math.max(0, expiresAt - Date.now()) + 2000;
  expiryTimer = setTimeout(() => api('/api/me').catch(() => {}), Math.min(ms, 2 ** 31 - 1));
}

// me = { phone, deviceLabel, expiresAt, resetLabel }
function showApp({ phone, deviceLabel, expiresAt, resetLabel }) {
  state.phone = phone;
  $('#userPhone').textContent = fmtPhone(phone);
  $('#userBtn').title = `Tài khoản (đang dùng trên ${deviceLabel}, phiên hết hạn ${resetLabel} sáng ${new Date(expiresAt).toLocaleDateString('vi-VN')})`;
  scheduleExpiry(expiresAt);
  $('#loginView').hidden = true;
  $('#appView').hidden = false;
  $('#q').focus();
}
function loginMsg(text, isErr) {
  const el = $('#loginMsg');
  el.hidden = !text;
  el.textContent = text || '';
  el.className = 'msg ' + (isErr ? 'err' : 'ok');
}
function busy(btn, on, label) {
  btn.disabled = on;
  if (on) { btn.dataset.label = btn.textContent; btn.innerHTML = `<span class="spinner"></span>${label}`; }
  else btn.textContent = btn.dataset.label || btn.textContent;
}

// Chuyển tab Đăng nhập / Đăng ký
let authMode = 'login';
function setAuthMode(mode) {
  authMode = mode;
  document.querySelectorAll('.tabs [data-mode]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.mode === mode)));
  const reg = mode === 'register';
  $('#confirmRow').hidden = !reg;
  $('#password2').required = reg;
  $('#password').autocomplete = reg ? 'new-password' : 'current-password';
  $('#password').placeholder = reg ? 'Ít nhất 5 ký tự' : '';
  $('#loginBtn').textContent = reg ? 'Đăng ký' : 'Đăng nhập';
  $('#forgotHint').hidden = reg;
  loginMsg('');
}
document.querySelectorAll('.tabs [data-mode]').forEach((b) => b.addEventListener('click', () => setAuthMode(b.dataset.mode)));
// Nút ẩn/hiện cho mọi ô mật khẩu
const ICON_EYE = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
const ICON_EYE_OFF = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.6 5.1A10.4 10.4 0 0 1 12 5c6.5 0 10 7 10 7a17.6 17.6 0 0 1-3.2 4.2M6.6 6.6C3.7 8.5 2 12 2 12s3.5 7 10 7c1.9 0 3.6-.6 5-1.5"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/><path d="M2 2l20 20"/></svg>';
function setEye(btn, input) {
  const shown = input.type === 'text';
  btn.innerHTML = shown ? ICON_EYE_OFF : ICON_EYE;
  btn.setAttribute('aria-label', shown ? 'Ẩn mật khẩu' : 'Hiện mật khẩu');
  btn.title = btn.getAttribute('aria-label');
  btn.setAttribute('aria-pressed', String(shown));
}
document.querySelectorAll('input[type="password"]').forEach((input) => {
  const wrap = document.createElement('span');
  wrap.className = 'pw';
  input.replaceWith(wrap);
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'eye';
  wrap.append(input, btn);
  setEye(btn, input);
  btn.addEventListener('mousedown', (e) => e.preventDefault()); // giữ con trỏ trong ô
  btn.addEventListener('click', () => {
    input.type = input.type === 'password' ? 'text' : 'password';
    setEye(btn, input);
    input.focus();
  });
  // Form reset / đăng nhập xong thì ẩn lại
  input.form?.addEventListener('reset', () => { input.type = 'password'; setEye(btn, input); });
});
// Ẩn lại mọi mật khẩu khi rời màn đăng nhập hoặc đóng hộp tài khoản
function hideAllPasswords() {
  document.querySelectorAll('.pw input').forEach((i) => { i.type = 'password'; setEye(i.nextElementSibling, i); });
}
$('#accountModal').addEventListener('close', hideAllPasswords);

$('#phoneForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const reg = authMode === 'register';
  if (reg && $('#password').value !== $('#password2').value) return loginMsg('Hai mật khẩu không khớp.', true);
  const btn = $('#loginBtn');
  busy(btn, true, reg ? 'Đang đăng ký…' : 'Đang đăng nhập…');
  loginMsg('');
  try {
    const r = await api(reg ? '/api/auth/register' : '/api/auth/login', {
      body: { phone: $('#phone').value, password: $('#password').value },
    });
    localStorage.setItem('last_phone', $('#phone').value.trim());
    $('#password').value = ''; $('#password2').value = '';
    hideAllPasswords();
    setAuthMode('login');
    showApp(r);
    if (reg) toast('Đăng ký thành công');
    else if (r.kickedOther) toast(`Đã đủ số thiết bị tối đa, đã đăng xuất ${r.kicked.join(', ')}`);
  } catch (err) {
    loginMsg(err.message, true);
    if (/chưa đăng ký/.test(err.message)) setAuthMode('register'), loginMsg(err.message, true);
    if (/đã được đăng ký/.test(err.message)) setAuthMode('login'), loginMsg(err.message, true);
  } finally {
    busy(btn, false);
  }
});

// ===================== TÀI KHOẢN =====================
$('#userBtn').addEventListener('click', async () => {
  const me = await api('/api/me').catch(() => null);
  if (!me) return;
  $('#accountInfo').innerHTML = `Số điện thoại: <b>${esc(fmtPhone(me.phone))}</b><br>
    Đang dùng trên: ${esc(me.deviceLabel)}<br>
    Phiên hết hạn: ${esc(me.resetLabel)} sáng ${new Date(me.expiresAt).toLocaleDateString('vi-VN')}`;
  $('#pwForm').reset();
  setPwMode(me.hasPassword);
  $('#pwMsg').hidden = true;
  $('#accountModal').showModal();
  loadDevices();
});

async function loadDevices() {
  $('#deviceList').innerHTML = '<p class="muted small">Đang tải…</p>';
  try {
    const r = await api('/api/devices');
    $('#deviceCount').textContent = `(${r.items.length}/${r.max})`;
    $('#deviceList').innerHTML = r.items.map((d) => `
      <div class="device">
        <span class="dicon">${d.type === 'mobile' ? '📱' : '💻'}</span>
        <div class="dbody">
          <div>${esc(d.name)} ${d.current ? '<span class="badge">Thiết bị này</span>' : ''}</div>
          <div class="t">Đăng nhập ${new Date(d.createdAt).toLocaleString('vi-VN')}</div>
        </div>
        ${d.current ? '' : `<button type="button" class="ghost sm danger" data-logout="${esc(d.id)}">Đăng xuất</button>`}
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
  } catch (err) { if (!err.handled) toast('Lỗi: ' + err.message); }
});

// Tài khoản chưa có mật khẩu (tạo trước khi có tính năng này): "Đặt mật khẩu", không hỏi mật khẩu hiện tại
function setPwMode(hasPassword) {
  $('#pwTitle').textContent = hasPassword ? 'Đổi mật khẩu' : 'Đặt mật khẩu (tài khoản chưa có mật khẩu)';
  $('#oldPwRow').hidden = !hasPassword;
  $('#oldPw').required = hasPassword;
  $('#pwBtn').textContent = hasPassword ? 'Đổi mật khẩu' : 'Đặt mật khẩu';
}

$('#pwForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const msg = (t, err) => { $('#pwMsg').hidden = false; $('#pwMsg').textContent = t; $('#pwMsg').className = 'msg ' + (err ? 'err' : 'ok'); };
  if ($('#newPw').value !== $('#newPw2').value) return msg('Hai mật khẩu mới không khớp.', true);
  const btn = $('#pwBtn');
  busy(btn, true, 'Đang đổi…');
  try {
    const r = await api('/api/auth/change-password', { body: { oldPassword: $('#oldPw').value, newPassword: $('#newPw').value } });
    $('#pwForm').reset();
    msg('Đã lưu mật khẩu mới.' + (r.loggedOutOthers ? ' Các thiết bị khác đã bị đăng xuất.' : ''));
    loadDevices();
    busy(btn, false);
    setPwMode(true);
  } catch (err) {
    busy(btn, false);
    if (!err.handled) msg(err.message, true);
  }
});

$('#logoutBtn').addEventListener('click', async () => {
  if (!confirm(`Đăng xuất khỏi ${fmtPhone(state.phone)}?`)) return;
  await api('/api/auth/logout', { method: 'POST' }).catch(() => {});
  state.items = []; $('#grid').innerHTML = ''; $('#q').value = '';
  $('#status').textContent = 'Nhập từ khóa để tìm sản phẩm.';
  $('#moreBtn').hidden = true;
  showLogin('');
});

// Khởi động: kiểm tra phiên hiện tại
(async () => {
  fetch('/api/status').then((r) => r.json()).then(({ mode, maxDevices, resetLabel }) => {
    const el = $('#mode');
    el.textContent = mode === 'mock' ? 'DỮ LIỆU GIẢ' : 'LIVE';
    el.className = mode;
    // Câu hướng dẫn theo đúng cấu hình server (MAX_DEVICES, giờ reset)
    $('#rulesHint').textContent = `Mỗi tài khoản đăng nhập tối đa ${maxDevices} thiết bị cùng lúc. `
      + `Đăng nhập thiết bị thứ ${maxDevices + 1} sẽ đăng xuất thiết bị đăng nhập lâu nhất. `
      + `Phiên tự hết hạn lúc ${resetLabel} sáng mỗi ngày.`;
  });
  try { showApp(await api('/api/me')); }
  catch (e) { if (!e.handled) showLogin(''); }
})();

// Quay lại tab: kiểm tra phiên còn không (có thể bị đăng nhập ở máy khác)
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && state.phone) api('/api/me').catch(() => {});
});

// ===================== TÌM KIẾM =====================
$('#searchForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const q = $('#q').value.trim();
  if (!q) return;
  Object.assign(state, { q, sort: $('#sort').value, page: 1, items: [] });
  search();
});
$('#sort').addEventListener('change', () => { if (state.q) $('#searchForm').requestSubmit(); });
$('#moreBtn').addEventListener('click', () => { state.page++; search(); });

async function search() {
  if (state.loading) return;
  state.loading = true;
  $('#moreBtn').hidden = true;
  if (state.page === 1) {
    $('#status').textContent = 'Đang tìm…';
    $('#grid').innerHTML = '<div class="skeleton"></div>'.repeat(8);
  } else {
    $('#moreBtn').hidden = false; $('#moreBtn').disabled = true;
  }
  try {
    const data = await api(`/api/search?q=${encodeURIComponent(state.q)}&page=${state.page}&sort=${state.sort}`);
    state.items.push(...data.items);
    render();
    $('#status').textContent = state.items.length
      ? `${state.items.length} sản phẩm cho “${state.q}”. Bấm vào sản phẩm để tạo link affiliate.`
      : `Không có sản phẩm nào cho “${state.q}”.`;
    $('#moreBtn').hidden = !data.hasNextPage;
  } catch (err) {
    if (!err.handled) $('#status').innerHTML = `<span class="err">Lỗi: ${esc(err.message)}</span>`;
    if (state.page === 1) $('#grid').innerHTML = '';
  } finally {
    state.loading = false;
    $('#moreBtn').disabled = false;
  }
}

function render() {
  $('#grid').innerHTML = state.items.map((p, i) => `
    <button class="card" data-i="${i}" type="button">
      <img src="${esc(p.image)}" alt="" loading="lazy" />
      <div class="info">
        <div class="name">${esc(p.name)}</div>
        <div><span class="price">${fmtPrice(p.price)}</span>${p.discount ? `<span class="disc">-${p.discount}%</span>` : ''}</div>
        <span class="badge">Hoa hồng ${(p.commissionRate * 100).toFixed(1)}%</span>
        <div class="meta"><span>★ ${p.rating}</span><span>Đã bán ${fmtSales(p.sales)}</span></div>
      </div>
    </button>`).join('');
}

$('#grid').addEventListener('click', (e) => {
  const card = e.target.closest('.card');
  if (card) openConfirm(state.items[card.dataset.i]);
});

// ===================== POPUP TẠO LINK =====================
function productHeader(p) {
  return `<div class="prod">
    <img src="${esc(p.image)}" alt="" />
    <div>
      <div class="name">${esc(p.name)}</div>
      <div class="price">${fmtPrice(p.price)}${p.priceMax > p.price ? ' – ' + fmtPrice(p.priceMax) : ''}</div>
      <div class="meta" style="gap:10px;justify-content:flex-start"><span>${esc(p.shop)}</span><span>Hoa hồng ~${fmtPrice(Math.round(p.price * p.commissionRate))}</span></div>
    </div>
  </div>`;
}

function openConfirm(p) {
  $('#modalBody').innerHTML = `
    <h2>Tạo link affiliate?</h2>
    ${productHeader(p)}
    <label class="field">Sub ID (tùy chọn, để theo dõi nguồn: facebook, tiktok…)
      <input id="subId" maxlength="50" placeholder="vd: fb_group" value="${esc(localStorage.getItem('aff_subid') || '')}" />
    </label>
    <div class="actions">
      <button class="ghost" value="cancel">Hủy</button>
      <button id="confirmBtn" type="button">Tạo link</button>
    </div>`;
  $('#modal').showModal();
  $('#confirmBtn').focus();
  $('#confirmBtn').addEventListener('click', () => createLink(p));
}

async function createLink(p) {
  const btn = $('#confirmBtn');
  const subId = $('#subId').value.trim();
  localStorage.setItem('aff_subid', subId);
  busy(btn, true, 'Đang tạo…');
  try {
    const data = await api('/api/link', {
      body: { url: p.productLink, subId, product: { name: p.name, price: p.price, commissionRate: p.commissionRate, image: p.image } },
    });
    showResult(p, data.shortLink);
  } catch (err) {
    if (err.handled) return;
    busy(btn, false);
    btn.textContent = 'Thử lại';
    toast('Lỗi: ' + err.message);
  }
}

function showResult(p, link) {
  $('#modalBody').innerHTML = `
    <h2 class="ok">✓ Đã tạo link</h2>
    ${productHeader(p)}
    <div class="linkbox">
      <input id="linkOut" readonly value="${esc(link)}" />
      <button id="copyBtn" type="button">Copy</button>
    </div>
    <p class="muted small">Đã lưu vào lịch sử của ${esc(fmtPhone(state.phone))}.</p>
    <div class="actions">
      <a href="${esc(link)}" target="_blank" rel="noopener"><button class="ghost" type="button">Mở link</button></a>
      <button value="cancel">Xong</button>
    </div>`;
  $('#linkOut').select();
  $('#copyBtn').addEventListener('click', () => copy(link));
}

async function copy(text) {
  try { await navigator.clipboard.writeText(text); }
  catch { const i = document.createElement('textarea'); i.value = text; document.body.append(i); i.select(); document.execCommand('copy'); i.remove(); }
  toast('Đã copy link');
}

// ===================== LỊCH SỬ (lưu trên server) =====================
const hist = { offset: 0, items: [] };

$('#historyBtn').addEventListener('click', async () => {
  Object.assign(hist, { offset: 0, items: [] });
  $('#historyList').innerHTML = '<p class="status">Đang tải…</p>';
  $('#historyTotal').textContent = '';
  $('#historyMore').hidden = true;
  $('#historyModal').showModal();
  loadHistory();
});
$('#historyMore').addEventListener('click', loadHistory);

async function loadHistory() {
  try {
    const r = await api(`/api/links?offset=${hist.offset}&limit=30`);
    hist.items.push(...r.items);
    hist.offset += r.items.length;
    $('#historyTotal').textContent = r.total ? `(${r.total})` : '';
    $('#historyMore').hidden = hist.offset >= r.total;
    renderHistory();
  } catch (e) {
    if (!e.handled) $('#historyList').innerHTML = `<p class="err">Lỗi: ${esc(e.message)}</p>`;
  }
}

function renderHistory() {
  $('#historyList').innerHTML = hist.items.length
    ? hist.items.map((h) => `<div class="hist" data-id="${esc(h.id)}">
        ${h.image ? `<img src="${esc(h.image)}" alt="" />` : '<div></div>'}
        <div class="hbody">
          <div class="hname">${esc(h.name || h.productLink)}</div>
          <a href="${esc(h.shortLink)}" target="_blank" rel="noopener">${esc(h.shortLink)}</a>
          <div class="t">${new Date(h.createdAt).toLocaleString('vi-VN')}${h.subId ? ' · ' + esc(h.subId) : ''}</div>
        </div>
        <div class="hact">
          <button type="button" class="ghost sm" data-act="copy">Copy</button>
          <button type="button" class="ghost sm danger" data-act="del" title="Xóa">✕</button>
        </div>
      </div>`).join('')
    : '<p class="status">Chưa có link nào.</p>';
}

$('#historyList').addEventListener('click', async (e) => {
  const btn = e.target.closest('button[data-act]');
  if (!btn) return;
  const row = btn.closest('.hist');
  const item = hist.items.find((h) => h.id === row.dataset.id);
  if (btn.dataset.act === 'copy') return copy(item.shortLink);
  if (!confirm('Xóa link này khỏi lịch sử?')) return;
  try {
    await api(`/api/links/${encodeURIComponent(item.id)}`, { method: 'DELETE' });
    hist.items = hist.items.filter((h) => h !== item);
    hist.offset--;
    const total = Number(($('#historyTotal').textContent.match(/\d+/) || [0])[0]) - 1;
    $('#historyTotal').textContent = total > 0 ? `(${total})` : '';
    renderHistory();
  } catch (err) { if (!err.handled) toast('Lỗi: ' + err.message); }
});

let toastTimer;
function toast(msg) {
  const el = $('#toast');
  el.textContent = msg; el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.hidden = true), 2500);
}
