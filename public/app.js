const $ = (s) => document.querySelector(s);
const state = { q: '', sort: 'relevance', page: 1, items: [], loading: false };
const HISTORY_KEY = 'aff_history';

const fmtPrice = (n) => n.toLocaleString('vi-VN') + '₫';
const fmtSales = (n) => (n >= 1000 ? (n / 1000).toFixed(1).replace('.0', '') + 'k' : n);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Hiển thị chế độ mock / live
fetch('/api/status').then((r) => r.json()).then(({ mode }) => {
  const el = $('#mode');
  el.textContent = mode === 'mock' ? 'DỮ LIỆU GIẢ' : 'LIVE';
  el.className = mode;
});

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
    const res = await fetch(`/api/search?q=${encodeURIComponent(state.q)}&page=${state.page}&sort=${state.sort}`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);
    state.items.push(...data.items);
    render();
    $('#status').textContent = state.items.length
      ? `${state.items.length} sản phẩm cho “${state.q}”. Bấm vào sản phẩm để tạo link affiliate.`
      : `Không có sản phẩm nào cho “${state.q}”.`;
    $('#moreBtn').hidden = !data.hasNextPage;
  } catch (err) {
    $('#status').innerHTML = `<span class="err">Lỗi: ${esc(err.message)}</span>`;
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

// ===== Popup =====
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
  btn.disabled = true;
  btn.innerHTML = '<span class="spinner"></span>Đang tạo…';
  try {
    const res = await fetch('/api/link', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: p.productLink, subId }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);
    saveHistory({ name: p.name, link: data.shortLink, subId, t: Date.now() });
    showResult(p, data.shortLink);
  } catch (err) {
    btn.disabled = false;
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
    <div class="actions">
      <a href="${esc(link)}" target="_blank" rel="noopener"><button class="ghost" type="button">Mở link</button></a>
      <button value="cancel">Xong</button>
    </div>`;
  $('#linkOut').select();
  $('#copyBtn').addEventListener('click', () => copy(link));
}

async function copy(text) {
  try { await navigator.clipboard.writeText(text); }
  catch { $('#linkOut')?.select(); document.execCommand('copy'); }
  toast('Đã copy link');
}

// ===== Lịch sử =====
function getHistory() { try { return JSON.parse(localStorage.getItem(HISTORY_KEY)) || []; } catch { return []; } }
function saveHistory(entry) {
  const list = [entry, ...getHistory().filter((h) => h.link !== entry.link)].slice(0, 100);
  localStorage.setItem(HISTORY_KEY, JSON.stringify(list));
}
$('#historyBtn').addEventListener('click', () => {
  const list = getHistory();
  $('#historyList').innerHTML = list.length
    ? list.map((h) => `<div class="hist">
        <div>${esc(h.name)}</div>
        <a href="${esc(h.link)}" target="_blank" rel="noopener">${esc(h.link)}</a>
        <div class="t">${new Date(h.t).toLocaleString('vi-VN')}${h.subId ? ' · ' + esc(h.subId) : ''}</div>
      </div>`).join('')
    : '<p class="status">Chưa có link nào.</p>';
  $('#historyModal').showModal();
});

let toastTimer;
function toast(msg) {
  const el = $('#toast');
  el.textContent = msg; el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.hidden = true), 2000);
}
