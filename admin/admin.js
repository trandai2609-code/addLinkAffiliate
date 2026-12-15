// Trang quản trị LinkDeal
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
let current = null; // cấu hình đang lưu

async function api(path, body) {
  const res = await fetch('/api/admin/' + path, body === undefined ? {} : {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && data.code === 'admin_auth') { showGate(true); throw Object.assign(new Error(data.error), { handled: true }); }
  if (!res.ok) throw new Error(data.error || 'Có lỗi xảy ra.');
  return data;
}
function say(el, text, ok = false) { el.textContent = text; el.classList.toggle('ok', ok); }
async function busy(btn, fn) {
  btn.disabled = true;
  try { return await fn(); } finally { btn.disabled = false; }
}

// Hiện/ẩn mật khẩu
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-eye]');
  if (!b) return;
  const input = document.getElementById(b.dataset.eye) || document.querySelector(`[name="${b.dataset.eye}"]`);
  input.type = input.type === 'password' ? 'text' : 'password';
});

/* ===== Đăng nhập / thiết lập ===== */
let setupMode = false;
function showGate(configured) {
  setupMode = !configured;
  $('#app').hidden = true;
  $('#gate').hidden = false;
  $('#gateTitle').textContent = setupMode ? 'Thiết lập quản trị' : 'Đăng nhập quản trị';
  $('#gateSub').textContent = setupMode
    ? 'Lần đầu sử dụng: nhập mã thiết lập (ADMIN_SETUP_CODE trong .env, hoặc mã in trong cửa sổ chạy server) và đặt mật khẩu quản trị (ít nhất 8 ký tự).'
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

/* ===== Bảng cấu hình ===== */
const fmt = (n) => Number(n || 0).toLocaleString('vi-VN');
function render(s, counts) {
  current = s;
  const live = s.status.mode === 'live';
  $('#stMode').textContent = live ? 'Shopee thật' : 'Dữ liệu giả';
  $('#stMail').textContent = s.status.mail === 'resend' ? 'Gửi thật' : 'Chế độ thử';
  if (counts) { $('#stUsers').textContent = fmt(counts.users); $('#stLinks').textContent = fmt(counts.links); }
  const chip = (el, on, a, b) => { el.textContent = on ? a : b; el.className = 'chip ' + (on ? 'live' : 'mock'); };
  chip($('#shopeeChip'), live, 'Đang dùng API thật', s.status.hasShopeeKeys ? 'Đang bật dữ liệu giả' : 'Chưa có key');
  chip($('#mailChip'), s.status.mail === 'resend', 'Gửi thật', 'Chế độ thử');

  const f = (name) => document.querySelector(`[name="${name}"]`);
  f('shopeeAppId').value = s.shopeeAppId || '';
  f('shopeeEndpoint').value = s.shopeeEndpoint || '';
  f('shopeeEndpoint').placeholder = s.defaults.shopeeEndpoint;
  f('useMock').checked = !!s.useMock;
  f('cashbackShare').value = Math.round((s.cashbackShare ?? 0.5) * 100);
  f('mailFrom').value = s.mailFrom || '';
  f('appUrl').value = s.appUrl || '';
  for (const k of ['shopeeSecret', 'resendApiKey']) {
    const input = f(k);
    input.value = '';
    input.placeholder = s[k].set ? `Đã lưu (${s[k].hint}) · để trống nếu giữ nguyên` : 'Chưa nhập';
    $(`[data-secret="${k}"]`).innerHTML = s[k].set
      ? `<span>Đã lưu, kết thúc bằng ${s[k].hint.slice(-4).replace(/[<>&]/g, '')}</span><button type="button" data-clear="${k}">Xóa</button>`
      : '';
  }
  updateExample();
  $('#updatedAt').textContent = s.status.updatedAt ? 'Cập nhật cấu hình lần cuối: ' + new Date(s.status.updatedAt).toLocaleString('vi-VN') : '';
}
function updateExample() {
  const pct = Number(document.querySelector('[name="cashbackShare"]').value) || 0;
  // Ví dụ: sản phẩm 300.000₫, hoa hồng 10%
  const cb = Math.floor((300000 * 10 * pct / 100) / 100 / 100) * 100;
  $('#cbExample').textContent = `Ví dụ: sản phẩm 300.000₫, hoa hồng 10% (30.000₫) → người mua được hoàn ${fmt(cb)}₫, bạn giữ ${fmt(30000 - cb)}₫.`;
}
document.querySelector('[name="cashbackShare"]').addEventListener('input', updateExample);

async function openApp() {
  const r = await api('settings');
  $('#gate').hidden = true;
  $('#app').hidden = false;
  render(r.settings, r.counts);
}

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
        render(r.settings);
        say(msg, '✓ Đã lưu. Áp dụng ngay, không cần khởi động lại server.', true);
      } catch (err) { if (!err.handled) say(msg, err.message); }
    });
  });
}

// Xóa khóa bí mật đã lưu
document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-clear]');
  if (!b) return;
  const k = b.dataset.clear;
  const label = k === 'shopeeSecret' ? 'Shopee Secret' : 'Resend API key';
  if (!confirm(`Xóa ${label} đã lưu?`)) return;
  const msg = $('[data-msg]', b.closest('form'));
  try {
    const r = await api('settings', { clear: [k] });
    render(r.settings);
    say(msg, `Đã xóa ${label}.`, true);
  } catch (err) { if (!err.handled) say(msg, err.message); }
});

// Kiểm tra kết nối Shopee bằng key đã lưu
$('#testShopee').addEventListener('click', (e) => {
  const msg = $('[data-msg]', $('#shopeeForm'));
  const dirty = $('[name="shopeeSecret"]').value || $('[name="shopeeAppId"]').value !== (current?.shopeeAppId || '');
  say(msg, dirty ? 'Đang kiểm tra bằng key ĐÃ LƯU (bấm "Lưu Shopee" trước nếu vừa sửa)…' : 'Đang kiểm tra…', true);
  busy(e.currentTarget, async () => {
    try {
      const r = await api('test-shopee', {});
      if (r.ok) say(msg, `✓ Kết nối thành công (${r.ms} ms). Ví dụ: ${r.sample || 'không có sản phẩm'}`, true);
      else say(msg, `✗ Không kết nối được: ${r.error}`);
    } catch (err) { if (!err.handled) say(msg, err.message); }
  });
});

// Đổi mật khẩu quản trị
$('#pwForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const msg = $('[data-msg]', e.currentTarget);
  busy(e.currentTarget.querySelector('[type=submit]'), async () => {
    try {
      await api('password', { oldPassword: $('#oldPw').value, newPassword: $('#newPw').value });
      $('#pwForm').reset();
      say(msg, '✓ Đã đổi mật khẩu quản trị.', true);
    } catch (err) { if (!err.handled) say(msg, err.message); }
  });
});

/* ===== Khởi động ===== */
(async () => {
  try {
    const st = await api('status');
    if (st.loggedIn) await openApp(); else showGate(st.configured);
  } catch (err) {
    if (!err.handled) { showGate(true); say($('#gateMsg'), err.message); }
  }
})();
