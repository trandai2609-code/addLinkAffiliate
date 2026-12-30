// Ứng dụng HTTP (API + giao diện). Được nạp bởi server.js SAU KHI đã kết nối PostgreSQL.
const path = require('path');
const crypto = require('crypto');

const PORT = Number(process.env.PORT) || 3000;
const settings = require('./lib/settings'); // Shopee key, email, tỉ lệ hoàn tiền: lưu trong DB, sửa ở trang quản trị
const mock = require('./lib/mock');
const bots = require('./lib/bots');
const autopilot = require('./lib/autopilot');
const missions = require('./lib/missions');
const mcp = require('./lib/mcp'); // Claude trên máy này gọi vào app
const shopee = require('./lib/shopee');
const provider = () => (settings.live() ? shopee : mock);
const auth = require('./lib/auth');
const admin = require('./lib/admin');
const db = require('./lib/db');
const mail = require('./lib/mail');
const orders = require('./lib/orders');
const vouchers = require('./lib/vouchers'); // mã khuyến mãi Shopee, tự xóa khi hết hạn
const access = require('./lib/access'); // lịch sử truy cập của khách (10 lần gần nhất)
const payinfo = require('./lib/payinfo'); // thông tin nhận tiền hoàn của khách
const vietqr = require('./lib/vietqr'); // mã VietQR khi admin chi trả
const statics = require('./lib/static'); // file tĩnh nén gzip + ETag, JSON nén gzip
const TtlCache = require('./lib/ttlcache');
const security = require('./lib/security'); // HTTPS, header bảo mật, chống CSRF, khóa IP đăng nhập sai
const backup = require('./lib/backup');      // sao lưu DB tự động mỗi ngày
const sync = require('./lib/sync');          // tự đồng bộ đơn từ Shopee API
const notify = require('./lib/notify');      // email báo khách khi được trả tiền hoàn
const fs = require('fs');

// Trang quản trị nằm ở địa chỉ riêng (mặc định /admin), file giao diện trong thư mục admin/
const ADMIN_PATH = '/' + String(process.env.ADMIN_PATH || 'admin').replace(/^\/+|\/+$/g, '');
const ADMIN_DIR = path.join(__dirname, 'admin');

const PUBLIC_DIR = path.join(__dirname, 'public');
// Cache kết quả tìm kiếm 5 phút để tiết kiệm hạn mức API Shopee và trả lời nhanh khi đông người.
// Tối đa SEARCH_CACHE_MAX trang kết quả; nhiều người tìm cùng từ khóa cùng lúc chỉ gọi Shopee một lần;
// Shopee lỗi thì dùng tạm kết quả cũ thêm tối đa 30 phút.
const cache = new TtlCache({ ttl: 5 * 60 * 1000, max: Number(process.env.SEARCH_CACHE_MAX) || 2000, staleOnError: 30 * 60 * 1000 });
const knownCashback = new Map(); // id sản phẩm -> tiền hoàn (lấy từ kết quả tìm kiếm)
// Tiền hoàn của sản phẩm: ưu tiên số server đã tính; không có thì nhận số gửi lên nhưng giới hạn tối đa 25% giá
const cashbackFor = (pr) => knownCashback.get(String(pr.id)) ?? Math.max(0, Math.min(Number(pr.cashback) || 0, Math.floor((Number(pr.price) || 0) * 0.25)));
setInterval(() => { if (knownCashback.size > 50_000) knownCashback.clear(); }, 3600 * 1000).unref();
// Đổi cấu hình (key Shopee, tỉ lệ hoàn) thì bỏ kết quả cũ
settings.onChange(() => { cache.clear(); knownCashback.clear(); });

// Giới hạn tốc độ đơn giản theo IP (mặc định 120 request / phút)
const RATE_LIMIT = Number(process.env.RATE_LIMIT_PER_MIN) || 120;
const hits = new Map();
// Đếm theo cửa sổ trượt xấp xỉ: số lần trong phút hiện tại + phần còn lại của phút trước.
// Mỗi request chỉ tốn vài phép tính (trước đây lưu và lọc lại mọi mốc thời gian: IP gửi càng nhiều càng chậm).
function rateLimited(ip) {
  const now = Date.now();
  const win = Math.floor(now / 60_000);
  let h = hits.get(ip);
  if (!h || h.win < win - 1) h = { win, cur: 0, prev: 0 };
  else if (h.win === win - 1) h = { win, cur: 0, prev: h.cur };
  h.cur++;
  hits.set(ip, h);
  const weight = 1 - (now % 60_000) / 60_000;
  return h.cur + h.prev * weight > RATE_LIMIT;
}
setInterval(() => { // dọn IP không còn hoạt động
  const win = Math.floor(Date.now() / 60_000);
  for (const [ip, h] of hits) if (h.win < win - 1) hits.delete(ip);
}, 5 * 60 * 1000).unref();

// ===== Hoàn tiền =====
// Người dùng chỉ thấy số tiền được hoàn, không thấy % hoa hồng.
// Tiền hoàn = giá × % hoa hồng × tỉ lệ hoàn (mặc định 50% hoa hồng, đổi ở trang quản trị).
const cashbackOf = (price, rate) => Math.floor(((Number(price) || 0) * (Number(rate) || 0) * settings.get('cashbackShare')) / 100) * 100; // làm tròn xuống 100₫
// Bỏ % hoa hồng, thêm số tiền hoàn (dữ liệu cũ có commissionRate thì tính lại)
function publicItem({ commissionRate, ...p }) {
  if (p.cashback == null) p.cashback = cashbackOf(p.price, commissionRate);
  return p;
}

// Mã người dùng gắn vào Sub ID (không lộ số điện thoại). Giữ cố định kể cả khi người dùng đổi số.
function userCode(phone) {
  const u = db.getUser(phone);
  if (u?.code) return u.code;
  const code = 'u' + crypto.randomBytes(5).toString('hex');
  db.upsertUser(phone, { code });
  return code;
}

// Thống kê cho trang chủ: số link, chuỗi ngày hoạt động, tiền hoàn dự kiến
const DAY = 24 * 3600 * 1000;
const vnDay = (t) => Math.floor((t + 7 * 3600 * 1000) / DAY); // ngày theo giờ VN
const productIdOf = (l) => l.productId || (String(l.productLink).match(/(\d+)\/?$/) || [])[1] || '';
function userStats(phone) {
  const links = db.allLinks(phone);
  const today = vnDay(Date.now());
  const days = new Set();
  let todayN = 0, week = 0, cashback = 0;
  for (const l of links) {
    const d = vnDay(l.createdAt);
    days.add(d);
    if (d === today) todayN++;
    if (today - d < 7) week++;
    cashback += publicItem(l).cashback || 0;
  }
  // Chuỗi ngày liên tiếp có tạo link (tính cả hôm qua nếu hôm nay chưa tạo)
  let streak = 0;
  for (let d = days.has(today) ? today : today - 1; days.has(d); d--) streak++;
  return {
    total: links.length, today: todayN, week, cashback, streak, activeToday: days.has(today),
    linkedIds: [...new Set(links.map(productIdOf).filter(Boolean))],
  };
}

// Các thao tác dùng mật khẩu/mã: sai nhiều lần từ một IP thì tạm khóa IP đó (lib/security.js)
const AUTH_PATHS = new Set(['/api/auth/login', '/api/auth/register', '/api/auth/reset', '/api/auth/reset-check', '/api/auth/forgot']);

const server = security.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const p = url.pathname;
  try {
    if (p.startsWith('/api/')) {
      // Theo IP thật của khách (sau proxy cần TRUST_PROXY=1, nếu không mọi khách chung một IP của proxy)
      if (rateLimited(access.clientIp(req))) return json(res, 429, { error: 'Quá nhiều yêu cầu, thử lại sau 1 phút.' });
      // Thay đổi dữ liệu phải xuất phát từ chính trang LinkDeal (chống CSRF)
      if (security.crossSite(req)) return json(res, 403, { error: 'Yêu cầu từ trang khác bị chặn.' });
      if (AUTH_PATHS.has(p)) {
        const min = security.ipBlocked(req);
        if (min) return json(res, 429, { error: `Thử sai quá nhiều lần từ mạng này. Thử lại sau ${min} phút.` });
      }
      // Chặn gửi form từ trang khác: mọi POST phải là JSON
      if (req.method === 'POST' && !String(req.headers['content-type']).startsWith('application/json')) {
        return json(res, 415, { error: 'Yêu cầu không hợp lệ.' });
      }

      // ===== Claude trên máy này (MCP) =====
      if (req.method === 'POST' && p === '/api/mcp/call') {
        mcp.authorize(req);
        return json(res, 200, await mcp.call(await readJson(req, 60_000)));
      }

      // ===== Quản trị =====
      if (p.startsWith('/api/admin/')) return await adminApi(req, res, p);

      // ===== Không cần đăng nhập =====
      // Tình trạng máy chủ + kết nối PostgreSQL (cho công cụ giám sát)
      if (p === '/api/health') {
        const h = await db.health().catch((e) => ({ ok: false, error: e.message }));
        return json(res, h.ok ? 200 : 503, h);
      }
      if (p === '/api/status') {
        return json(res, 200, {
          mode: settings.live() ? 'live' : 'mock', maxDevices: auth.MAX_DEVICES, resetLabel: auth.resetLabel,
          allowRegister: settings.get('allowRegister'), announcement: settings.get('announcement'),
        });
      }

      if (req.method === 'POST' && p === '/api/auth/forgot') {
        const { email } = await readJson(req);
        // Link trong email phải dùng địa chỉ cấu hình sẵn (APP_URL), không tin Host do trình duyệt gửi
        let base = settings.get('appUrl');
        if (!base) {
          if (!mail.isMock()) throw new Error('Chưa cấu hình "Địa chỉ web" ở trang quản trị cho link trong email.');
          base = `http://${req.headers.host}`; // chỉ dùng khi email ở chế độ giả
        }
        // Email chế độ thử: link đặt lại chỉ hiện trên màn hình khi mở web ngay trên máy chủ (localhost, không qua proxy);
        // người khác chỉ nhận câu trả lời chung, link nằm trong cửa sổ chạy server
        const fromThisMachine = /^(127\.0\.0\.1|::1|::ffff:127\.0\.0\.1)$/.test(req.socket.remoteAddress || '')
          && !req.headers['x-forwarded-for'] && !req.headers['x-forwarded-host'] && !req.headers['cf-connecting-ip'];
        return json(res, 200, await auth.requestReset(email, base.replace(/\/+$/, ''), mail.sendMail, { showDevLink: fromThisMachine }));
      }

      if (req.method === 'POST' && p === '/api/auth/reset-check') {
        auth.checkResetToken((await readJson(req)).token);
        return json(res, 200, { ok: true });
      }

      if (req.method === 'POST' && (p === '/api/auth/login' || p === '/api/auth/register' || p === '/api/auth/reset')) {
        const { phone, password, email, token } = await readJson(req);
        const ua = req.headers['user-agent'];
        const r = p.endsWith('/register') ? await auth.register(phone, password, email, ua)
          : p.endsWith('/reset') ? await auth.resetPassword(token, password, ua)
          : await auth.login(phone, password, ua);
        access.record(r.phone, { req, type: p.endsWith('/register') ? 'register' : p.endsWith('/reset') ? 'reset' : 'login', sid: r.sessionId });
        res.setHeader('Set-Cookie', security.secureCookie(req, auth.cookieHeader(r.token, r.expiresAt)));
        return json(res, 200, {
          phone: r.phone, device: r.type, deviceLabel: auth.DEVICE_LABEL[r.type],
          expiresAt: r.expiresAt, resetLabel: auth.resetLabel, kickedOther: r.kickedOther, kicked: r.kicked,
        });
      }

      if (req.method === 'POST' && p === '/api/auth/logout') {
        auth.logout(auth.readToken(req));
        res.setHeader('Set-Cookie', security.secureCookie(req, auth.cookieHeader(null)));
        return json(res, 200, { ok: true });
      }

      // ===== Cần đăng nhập =====
      const { phone, sessionId, type, expiresAt } = auth.authenticate(auth.readToken(req));
      access.seen(phone, sessionId, req);

      if (req.method === 'GET' && p === '/api/me') {
        return json(res, 200, {
          phone, device: type, deviceLabel: auth.DEVICE_LABEL[type], expiresAt, resetLabel: auth.resetLabel,
          hasPassword: !!db.getUser(phone)?.passwordHash, email: db.getUser(phone)?.email || '',
          bankInfo: payinfo.get(phone), banks: payinfo.BANKS, payMethods: payinfo.CATALOG,
        });
      }

      // Thông tin nhận tiền hoàn: { method, bank?, account, holder, password? (khi đổi thông tin đã có) }
      if (req.method === 'POST' && p === '/api/account/payinfo') {
        const r = await payinfo.update(phone, await readJson(req));
        if (r.changed) {
          access.record(phone, { req, type: 'payinfo', sid: sessionId });
          console.log(`[Tài khoản] ${phone} ${r.first ? 'thêm' : 'đổi'} thông tin nhận tiền (${r.bankInfo.methodLabel})`);
        }
        return json(res, 200, r);
      }

      if (req.method === 'POST' && p === '/api/account/email') {
        const { email } = await readJson(req);
        return json(res, 200, await auth.setEmail(phone, email));
      }

      if (req.method === 'POST' && p === '/api/account/profile') {
        const r = await auth.updateProfile(phone, sessionId, await readJson(req), req.headers['user-agent']);
        if (r.phoneChanged) {
          res.setHeader('Set-Cookie', security.secureCookie(req, auth.cookieHeader(r.token, r.expiresAt)));
          orders.renamePhone(phone, r.phone);
          access.record(r.phone, { req, type: 'phone', sid: r.sessionId });
        }
        return json(res, 200, { phone: r.phone, email: r.email, phoneChanged: r.phoneChanged, loggedOutOthers: r.loggedOutOthers || 0 });
      }

      if (req.method === 'POST' && p === '/api/auth/change-password') {
        const { oldPassword, newPassword } = await readJson(req);
        return json(res, 200, await auth.changePassword(phone, sessionId, oldPassword, newPassword));
      }

      if (req.method === 'GET' && p === '/api/devices') {
        return json(res, 200, { max: auth.MAX_DEVICES, items: auth.listDevices(phone, sessionId) });
      }

      if (req.method === 'POST' && p === '/api/devices/logout') {
        const { id } = await readJson(req);
        auth.logoutDevice(phone, sessionId, String(id || ''));
        return json(res, 200, { ok: true });
      }

      if (req.method === 'GET' && p === '/api/search') {
        const q = (url.searchParams.get('q') || '').trim().slice(0, 100);
        const page = Math.max(1, Number(url.searchParams.get('page')) || 1);
        const sort = url.searchParams.get('sort') || 'relevance';
        // Không có từ khóa = danh sách gợi ý (thường sắp theo hoàn tiền nhiều)
        const key = `${q.toLowerCase().replace(/\s+/g, ' ')}|${page}|${sort}`;
        const prep = await cache.get(key, async () => {
          const raw = await provider().searchProducts({ keyword: q, page, sort: sort === 'cashback' ? 'commission' : sort, limit: 20 });
          return statics.prepareJson({ ...raw, items: raw.items.map(publicItem) }); // giữ sẵn bản JSON + gzip
        });
        // Nhớ tiền hoàn theo sản phẩm để server tự tính khi tạo link / lưu yêu thích (không tin số do trình duyệt gửi)
        for (const it of prep.data.items) knownCashback.set(it.id, it.cashback);
        return statics.sendPrepared(res, 200, prep);
      }

      if (req.method === 'POST' && p === '/api/link') {
        const body = await readJson(req);
        if (!body.url || !/^https:\/\/([a-z0-9-]+\.)*shopee\.vn\//i.test(body.url)) {
          return json(res, 400, { error: 'Link sản phẩm không hợp lệ.' });
        }
        // Sub ID gán tự động theo tài khoản để đối soát đơn hàng từ báo cáo Shopee và hoàn tiền đúng người
        const subId = userCode(phone);
        const shortLink = await provider().generateShortLink({ originUrl: body.url, subIds: subId ? [subId] : [] });
        const pr = body.product || {};
        const entry = {
          id: crypto.randomUUID(),
          shortLink,
          productLink: body.url,
          productId: String(pr.id || '').slice(0, 40),
          name: String(pr.name || '').slice(0, 200),
          discount: Number(pr.discount) || 0,
          price: Number(pr.price) || 0,
          cashback: cashbackFor(pr),
          image: typeof pr.image === 'string' && pr.image.length < 4000 ? pr.image : '',
          subId,
          createdAt: Date.now(),
        };
        db.addLink(phone, entry);
        return json(res, 200, { shortLink, entry: publicItem(entry), stats: userStats(phone) });
      }

      if (req.method === 'GET' && p === '/api/vouchers') return json(res, 200, vouchers.publicList(db.getUser(phone)?.code));
      if (req.method === 'POST' && p === '/api/vouchers/claim') return json(res, 200, vouchers.claim((await readJson(req)).id, userCode(phone)));
      if (req.method === 'GET' && p === '/api/stats') return json(res, 200, userStats(phone));

      // ===== Yêu thích =====
      if (req.method === 'GET' && p === '/api/favorites') return json(res, 200, { items: db.listFavorites(phone).map(publicItem) });

      if (req.method === 'POST' && p === '/api/favorites') {
        const { product: pr = {} } = await readJson(req);
        if (!pr.id || !/^https:\/\/([a-z0-9-]+\.)*shopee\.vn\//i.test(pr.productLink || '')) {
          return json(res, 400, { error: 'Sản phẩm không hợp lệ.' });
        }
        const item = {
          id: String(pr.id).slice(0, 40),
          name: String(pr.name || '').slice(0, 200),
          price: Number(pr.price) || 0,
          priceMax: Number(pr.priceMax) || 0,
          discount: Number(pr.discount) || 0,
          cashback: cashbackFor(pr),
          sales: Number(pr.sales) || 0,
          rating: Number(pr.rating) || 0,
          shop: String(pr.shop || '').slice(0, 100),
          image: typeof pr.image === 'string' && pr.image.length < 4000 ? pr.image : '',
          productLink: pr.productLink,
          savedAt: Date.now(),
        };
        db.addFavorite(phone, item);
        return json(res, 200, { ok: true, item });
      }

      if (req.method === 'DELETE' && p.startsWith('/api/favorites/')) {
        const ok = db.removeFavorite(phone, decodeURIComponent(p.slice('/api/favorites/'.length)));
        return json(res, ok ? 200 : 404, ok ? { ok: true } : { error: 'Không tìm thấy.' });
      }

      if (req.method === 'GET' && p === '/api/links') {
        const offset = Math.max(0, Number(url.searchParams.get('offset')) || 0);
        const limit = Math.min(100, Math.max(1, Number(url.searchParams.get('limit')) || 50));
        const r = db.listLinks(phone, { offset, limit });
        return json(res, 200, { ...r, items: r.items.map(publicItem) });
      }

      if (req.method === 'DELETE' && p.startsWith('/api/links/')) {
        const ok = db.deleteLink(phone, decodeURIComponent(p.slice('/api/links/'.length)));
        return json(res, ok ? 200 : 404, ok ? { ok: true } : { error: 'Không tìm thấy link.' });
      }

      return json(res, 404, { error: 'Không tìm thấy.' });
    }

    // Trang quản trị: /admin, /admin/admin.js, /admin/admin.css
    if (p === ADMIN_PATH) { res.writeHead(301, { Location: ADMIN_PATH + '/' }); return res.end(); }
    if (p.startsWith(ADMIN_PATH + '/')) {
      const rel = p === ADMIN_PATH + '/' ? 'index.html' : p.slice(ADMIN_PATH.length + 1);
      return sendFile(req, res, ADMIN_DIR, rel, {
        'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
        'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex',
      });
    }

    // File tĩnh
    return sendFile(req, res, PUBLIC_DIR, p === '/' ? 'index.html' : p.slice(1));
  } catch (e) {
    if (e instanceof auth.AuthError) {
      if (AUTH_PATHS.has(p) && [400, 401, 404, 409].includes(e.status)) security.ipFail(req);
      return json(res, e.status, { error: e.message, code: e.code });
    }
    if (e instanceof settings.SettingsError) return json(res, 400, { error: e.message });
    if (e.status >= 400 && e.status < 500) return json(res, e.status, { error: e.message });
    console.error(e);
    // Lỗi nội bộ (database...) không đưa chi tiết ra ngoài; lỗi Shopee / thiếu cấu hình thì báo rõ
    const shown = /^(Shopee API|Chưa cấu hình)/.test(e.message || '') ? e.message : 'Lỗi máy chủ, vui lòng thử lại sau.';
    json(res, 502, { error: shown });
  }
});

// ===== API trang quản trị =====
async function adminApi(req, res, p) {
  const ip = access.clientIp(req); // khóa đăng nhập sai theo IP thật (sau proxy cần TRUST_PROXY=1)
  const ua = req.headers['user-agent'];
  const m = req.method;

  if (m === 'GET' && p === '/api/admin/status') {
    return json(res, 200, { configured: admin.configured(), loggedIn: !!admin.current(req) });
  }
  if (m === 'POST' && (p === '/api/admin/setup' || p === '/api/admin/login')) {
    const { code, password } = await readJson(req);
    const r = p.endsWith('/setup') ? await admin.setup(code, password, ip, ua) : await admin.login(password, ip, ua);
    if (r.need2fa) return json(res, 200, { need2fa: true, ticket: r.ticket }); // bật 2 bước: chưa cấp phiên
    res.setHeader('Set-Cookie', security.secureCookie(req, admin.cookieHeader(r.token, r.expiresAt)));
    return json(res, 200, { ok: true });
  }
  if (m === 'POST' && p === '/api/admin/login/2fa') {
    const { ticket, code } = await readJson(req);
    const r = await admin.login2fa(ticket, code, ip, ua);
    res.setHeader('Set-Cookie', security.secureCookie(req, admin.cookieHeader(r.token, r.expiresAt)));
    if (r.usedRecovery) console.log(`[Quản trị] Đăng nhập bằng mã dự phòng (còn ${r.recoveryLeft} mã)`);
    return json(res, 200, { ok: true, usedRecovery: r.usedRecovery, recoveryLeft: r.recoveryLeft });
  }
  if (m === 'POST' && p === '/api/admin/logout') {
    admin.logout(req);
    res.setHeader('Set-Cookie', security.secureCookie(req, admin.cookieHeader(null)));
    return json(res, 200, { ok: true });
  }

  // ----- Cần đăng nhập quản trị -----
  admin.require(req);

  if (m === 'POST' && p === '/api/admin/password') {
    const { oldPassword, newPassword } = await readJson(req);
    return json(res, 200, await admin.changePassword(req, oldPassword, newPassword, ip));
  }
  if (m === 'GET' && p === '/api/admin/settings') {
    return json(res, 200, { settings: settings.view(), counts: db.counts(), totp: admin.totpStatus() });
  }
  // ----- Xác thực 2 bước -----
  if (m === 'POST' && p === '/api/admin/2fa/start') return json(res, 200, await admin.totpStart(req));
  if (m === 'POST' && p === '/api/admin/2fa/enable') {
    const r = admin.totpEnable(req, (await readJson(req)).code, ip);
    console.log('[Quản trị] Đã bật xác thực 2 bước');
    return json(res, 200, r);
  }
  if (m === 'POST' && p === '/api/admin/2fa/disable') {
    const { password, code } = await readJson(req);
    const r = await admin.totpDisable(req, password, code, ip);
    console.log('[Quản trị] Đã tắt xác thực 2 bước');
    return json(res, 200, r);
  }
  if (m === 'POST' && p === '/api/admin/2fa/recovery') {
    const r = admin.totpNewRecovery(req, (await readJson(req)).code, ip);
    console.log('[Quản trị] Đã tạo bộ mã dự phòng mới');
    return json(res, 200, r);
  }

  // ----- Khách hàng -----
  const q = new URL(req.url, 'http://x').searchParams;
  if (m === 'GET' && p === '/api/admin/customers') return json(res, 200, paged(customerList(q), q));
  if (m === 'GET' && p === '/api/admin/customer') {
    const phone = q.get('phone') || '';
    const u = db.getUser(phone);
    if (!u) return json(res, 404, { error: 'Không tìm thấy khách hàng.' });
    const links = db.allLinks(phone);
    return json(res, 200, {
      customer: customerRow(u, orders.customerTotals()),
      devices: auth.listDevices(phone, null),
      access: access.list(phone),
      links: links.slice(0, 50).map(publicItem), linksTotal: links.length,
      orders: orders.ordersOf(phone).slice(0, 100),
      payments: orders.listPayments({ phone }).items,
    });
  }
  if (m === 'POST' && p === '/api/admin/customer') {
    const { phone, action, password, note } = await readJson(req);
    if (!db.getUser(phone)) return json(res, 404, { error: 'Không tìm thấy khách hàng.' });
    let r = {};
    if (action === 'lock') r.loggedOut = auth.setDisabled(phone, true);
    else if (action === 'unlock') auth.setDisabled(phone, false);
    else if (action === 'logout') r.loggedOut = auth.logoutAll(phone, 'admin');
    else if (action === 'password') r.loggedOut = await auth.adminSetPassword(phone, password);
    else if (action === 'note') db.upsertUser(phone, { note: String(note || '').slice(0, 500) });
    else if (action === 'delete') { auth.logoutAll(phone, 'disabled'); db.deleteUser(phone); return json(res, 200, { deleted: true }); }
    else return json(res, 400, { error: 'Thao tác không hợp lệ.' });
    console.log(`[Quản trị] Khách ${phone}: ${action}`);
    return json(res, 200, { ...r, customer: customerRow(db.getUser(phone), orders.customerTotals()) });
  }

  // ----- Mã khuyến mãi -----
  if (m === 'GET' && p === '/api/admin/vouchers') return json(res, 200, paged(vouchers.adminList({ q: q.get('q') || '', filter: q.get('filter') || '' }), q));
  if (m === 'POST' && p === '/api/admin/vouchers') {
    const b = await readJson(req);
    const v = vouchers.save(b);
    console.log(`[Quản trị] ${b.id ? 'Sửa' : 'Thêm'} mã khuyến mãi ${v.code}`);
    return json(res, 200, { voucher: v });
  }
  if (m === 'POST' && p === '/api/admin/vouchers/hidden') {
    const { id, hidden } = await readJson(req);
    return json(res, 200, { voucher: vouchers.setHidden(id, hidden === true) });
  }
  if (m === 'POST' && p === '/api/admin/vouchers/delete') {
    const r = vouchers.remove((await readJson(req)).id);
    console.log(`[Quản trị] Xóa mã khuyến mãi ${r.code}`);
    return json(res, 200, r);
  }

  // ----- BOT (kết nối AI và việc giao cho AI) -----
  if (m === 'GET' && p === '/api/admin/bots') return json(res, 200, bots.overview());
  if (m === 'POST' && p === '/api/admin/bots') {
    const b = await readJson(req);
    const v = bots.save(b);
    console.log(`[Quản trị] ${b.id ? 'Sửa' : 'Thêm'} kết nối AI ${v.name} (${v.providerLabel})`);
    return json(res, 200, { bot: v });
  }
  if (m === 'POST' && p === '/api/admin/bots/models') return json(res, 200, await bots.models(await readJson(req)));
  if (m === 'POST' && p === '/api/admin/bots/enabled') {
    const { id, enabled } = await readJson(req);
    return json(res, 200, { bot: bots.setEnabled(id, enabled === true) });
  }
  if (m === 'POST' && p === '/api/admin/bots/delete') {
    const r = bots.remove((await readJson(req)).id);
    console.log(`[Quản trị] Xóa kết nối AI ${r.name}`);
    return json(res, 200, r);
  }
  if (m === 'POST' && p === '/api/admin/bots/test') return json(res, 200, await bots.test((await readJson(req)).id));
  if (m === 'POST' && p === '/api/admin/bots/run') return json(res, 200, { run: await bots.run(await readJson(req, 60_000)) });
  if (m === 'GET' && p === '/api/admin/bots/runs') return json(res, 200, paged(bots.listRuns(), q));
  if (m === 'GET' && p === '/api/admin/bots/run') return json(res, 200, { run: bots.getRun(q.get('id') || '') });
  if (m === 'POST' && p === '/api/admin/bots/runs/clear') return json(res, 200, bots.clearRuns());
  // Tự điều hành: xem tình trạng, đặt quyền, ra lệnh, duyệt / từ chối / hoàn tác
  if (m === 'GET' && p === '/api/admin/bots/ops') return json(res, 200, autopilot.overview());
  if (m === 'POST' && p === '/api/admin/bots/ops') {
    const b = await readJson(req);
    const r = autopilot.configure(b);
    if ('on' in b) console.log(`[Quản trị] ${r.on ? 'Bật' : 'Tắt'} BOT tự điều hành`);
    return json(res, 200, r);
  }
  if (m === 'POST' && p === '/api/admin/bots/ops/patrol') return json(res, 200, await autopilot.patrol());
  if (m === 'POST' && p === '/api/admin/bots/ops/command') return json(res, 200, await autopilot.command(await readJson(req, 30_000)));
  if (m === 'POST' && p === '/api/admin/bots/ops/approve') return json(res, 200, await autopilot.approve((await readJson(req)).id));
  if (m === 'POST' && p === '/api/admin/bots/ops/reject') return json(res, 200, autopilot.reject((await readJson(req)).id));
  if (m === 'POST' && p === '/api/admin/bots/ops/undo') return json(res, 200, autopilot.undo((await readJson(req)).id));

  // ----- Kết nối Claude (MCP) -----
  if (m === 'GET' && p === '/api/admin/mcp') return json(res, 200, mcp.view());
  if (m === 'POST' && p === '/api/admin/mcp') return json(res, 200, mcp.setLevel((await readJson(req)).level));
  if (m === 'POST' && p === '/api/admin/mcp/token') { console.log('[Quản trị] Tạo mã kết nối Claude'); return json(res, 200, mcp.createToken()); }
  if (m === 'POST' && p === '/api/admin/mcp/revoke') { console.log('[Quản trị] Thu hồi mã kết nối Claude'); return json(res, 200, mcp.revoke()); }

  // ----- Nhiệm vụ -----
  if (m === 'GET' && p === '/api/admin/missions') return json(res, 200, missions.overview());
  if (m === 'POST' && p === '/api/admin/missions') return json(res, 200, { mission: missions.save(await readJson(req, 60_000)) });
  if (m === 'GET' && p === '/api/admin/missions/runs') return json(res, 200, missions.history(q.get('id') || ''));
  if (m === 'POST' && p === '/api/admin/missions/enabled') {
    const { id, enabled } = await readJson(req);
    const v = missions.setEnabled(id, enabled === true);
    console.log(`[Quản trị] ${v.enabled ? 'Bật' : 'Tắt'} lịch nhiệm vụ ${v.name}`);
    return json(res, 200, { mission: v });
  }
  if (m === 'POST' && p === '/api/admin/missions/run') return json(res, 200, await missions.run((await readJson(req)).id));
  if (m === 'POST' && p === '/api/admin/missions/reset') return json(res, 200, { mission: missions.reset((await readJson(req)).id) });
  if (m === 'POST' && p === '/api/admin/missions/delete') return json(res, 200, missions.remove((await readJson(req)).id));

  // ----- Doanh thu -----
  const range = { from: Number(q.get('from')) || 0, to: Number(q.get('to')) || 0 };
  if (m === 'GET' && p === '/api/admin/revenue') {
    return json(res, 200, { ...orders.summary(range), payouts: orders.payouts(), demo: !settings.live(), sync: sync.status() });
  }
  if (m === 'GET' && p === '/api/admin/orders') {
    return json(res, 200, paged(orders.listOrders({ ...range, status: q.get('status') || '', q: q.get('q') || '', limit: Infinity }), q));
  }
  if (m === 'POST' && p === '/api/admin/orders/import') {
    const { csv } = await readJson(req, 8_000_000);
    const r = orders.importCsv(csv);
    console.log(`[Quản trị] Nhập báo cáo: ${r.orders} đơn (${r.added} mới, ${r.updated} cập nhật)`);
    return json(res, 200, r);
  }
  // Đồng bộ đơn từ Shopee API ngay (ngoài lịch tự động)
  if (m === 'POST' && p === '/api/admin/orders/sync') {
    try { await sync.run('manual'); } catch (e) {
      if (e.status >= 400 && e.status < 500) throw e;
      return json(res, 502, { error: e.message.startsWith('Shopee API') ? e.message : 'Không đồng bộ được: ' + e.message, sync: sync.status() });
    }
    return json(res, 200, { sync: sync.status() });
  }
  // ----- Sao lưu -----
  if (m === 'GET' && p === '/api/admin/backups') return json(res, 200, backup.status());
  if (m === 'POST' && p === '/api/admin/backups') {
    try { await backup.run('manual'); } catch (e) { return json(res, 500, { error: e.message, ...backup.status() }); }
    return json(res, 200, backup.status());
  }
  if (m === 'GET' && p === '/api/admin/backups/file') {
    const f = backup.filePath(q.get('name'));
    if (!f) return json(res, 404, { error: 'Không tìm thấy bản sao lưu.' });
    const st = await fs.promises.stat(f);
    console.log(`[Quản trị] Tải bản sao lưu ${path.basename(f)}`);
    res.writeHead(200, {
      'Content-Type': 'application/octet-stream', 'Content-Length': st.size, 'Cache-Control': 'no-store',
      'Content-Disposition': `attachment; filename="${path.basename(f)}"`,
    });
    return fs.createReadStream(f).pipe(res);
  }
  if (m === 'POST' && p === '/api/admin/orders/demo') return json(res, 200, orders.generateDemo());
  if (m === 'POST' && p === '/api/admin/orders/clear-demo') return json(res, 200, orders.clearDemo());
  // ----- Quản lý hoàn trả -----
  if (m === 'GET' && p === '/api/admin/refunds') {
    return json(res, 200, paged(orders.refunds({ q: q.get('q') || '', filter: q.get('filter') || 'owed' }), q));
  }
  // Mã VietQR để chi trả: số tài khoản của khách + số tiền
  if (m === 'GET' && p === '/api/admin/payqr') {
    const phone = String(q.get('phone') || '');
    const orderId = String(q.get('orderId') || '');
    return json(res, 200, { ...(await vietqr.forPayout(payinfo.get(phone), q.get('amount'), orders.transferInfo(orderId))), orderId });
  }
  // Cấp mã lệnh chi trả mới (15 số, không trùng trong ngày) khi mở hộp Thanh toán
  if (m === 'POST' && p === '/api/admin/payout/new-id') {
    return json(res, 200, { orderId: orders.newOrderId() });
  }
  if (m === 'GET' && p === '/api/admin/payments') {
    return json(res, 200, paged(orders.listPayments({ phone: q.get('phone') || '', q: q.get('q') || '', limit: Infinity }), q));
  }
  // Ghi nhận chuyển tiền: { phone, amount? (trống = trả đủ), paidAt?, method?, ref?, note? }
  if (m === 'POST' && p === '/api/admin/payout') {
    const body = await readJson(req);
    const phone = String(body.phone || '');
    const r = orders.recordPayment({ ...body, phone });
    console.log(`[Quản trị] Chi trả hoàn tiền ${phone}: ${r.payment.amount}₫${r.full ? ' (đủ)' : `, còn ${r.owed}₫`}`);
    // Email báo khách (lỗi gửi mail không làm hỏng lần ghi nhận)
    const n = await notify.payout({ phone, payment: r.payment, owed: r.owed, send: body.notify !== false });
    return json(res, 200, { ...r, amount: r.payment.amount, ...n });
  }
  if (m === 'POST' && p === '/api/admin/payout/void') {
    const { id, reason } = await readJson(req);
    const r = orders.voidPayment(String(id || ''), reason);
    console.log(`[Quản trị] Hủy lần chi trả ${id}`);
    return json(res, 200, r);
  }
  if (m === 'POST' && p === '/api/admin/settings') {
    const r = settings.update(await readJson(req));
    console.log(`[Quản trị] Đã cập nhật cấu hình (sản phẩm: ${settings.live() ? 'API thật' : 'dữ liệu giả'}, email: ${mail.isMock() ? 'giả' : 'thật'})`);
    return json(res, 200, { settings: r });
  }
  // Thử gọi Shopee bằng key đã lưu (kể cả khi đang bật dữ liệu giả)
  // Gửi thư thử bằng cấu hình email đã lưu → { ok, mock } hoặc { ok: false, error } (lý do cụ thể từ Resend)
  if (m === 'POST' && p === '/api/admin/test-mail') {
    const { to } = await readJson(req);
    const addr = String(to || '').trim();
    if (!/^[^\s@<>]+@[^\s@<>]+\.[a-z]{2,}$/i.test(addr) || addr.length > 200) return json(res, 400, { error: 'Nhập email nhận thư thử hợp lệ.' });
    try {
      const r = await mail.sendMail({
        to: addr,
        subject: 'LinkDeal – Thư thử',
        text: 'Đây là thư thử từ trang quản trị LinkDeal. Bạn nhận được thư này nghĩa là cấu hình email đã đúng.',
        html: '<p>Đây là thư thử từ trang quản trị <b>LinkDeal</b>.</p><p>Bạn nhận được thư này nghĩa là cấu hình email đã đúng.</p>',
      });
      console.log(`[Quản trị] Gửi thư thử tới ${addr}${r.mock ? ' (chế độ thử)' : ''}`);
      return json(res, 200, { ok: true, mock: !!r.mock });
    } catch (e) {
      return json(res, 200, { ok: false, error: e.detail || e.message });
    }
  }
  if (m === 'POST' && p === '/api/admin/test-shopee') {
    if (!settings.hasShopeeKeys()) return json(res, 400, { error: 'Chưa nhập Shopee App ID và Secret.' });
    const t = Date.now();
    try {
      const r = await shopee.searchProducts({ keyword: 'tai nghe', page: 1, limit: 3, sort: 'sales' });
      return json(res, 200, { ok: true, ms: Date.now() - t, count: r.items.length, sample: r.items[0]?.name || '' });
    } catch (e) {
      return json(res, 200, { ok: false, ms: Date.now() - t, error: e.name === 'TimeoutError' ? 'Shopee không phản hồi sau 15 giây.' : e.message });
    }
  }
  return json(res, 404, { error: 'Không tìm thấy.' });
}

// Một dòng trong danh sách khách hàng
function customerRow(u, totals) {
  const now = Date.now();
  const t = totals.get(u.phone) || { orders: 0, commission: 0, cashback: 0, paid: 0, owed: 0 };
  const last = (Array.isArray(u.access) && u.access[0]) || {};
  return {
    lastIp: last.ip || '', lastLoc: last.loc || '', lastDevice: last.device || '', ips: [...new Set((u.access || []).map((a) => a.ip))],
    phone: u.phone, email: u.email || '', code: u.code || '', createdAt: u.createdAt || 0, lastLoginAt: u.lastLoginAt || 0,
    disabled: !!u.disabled, note: u.note || '', hasPassword: !!u.passwordHash,
    bankInfo: payinfo.view(u.bankInfo), payText: payinfo.summary(u.bankInfo),
    links: db.allLinks(u.phone).length, favorites: db.listFavorites(u.phone).length,
    devices: db.getSessions(u.phone).filter((s) => s.expiresAt > now).length,
    ...t,
  };
}
// Phân trang các bảng quản trị: ?page=1&limit=50 (mặc định 50 dòng/trang, tối đa 200);
// limit=all (xuất CSV) trả tất cả. Trả thêm { total, page, pages, limit }.
const PAGE_SIZE = 50;
function paged(r, q) {
  const all = q.get('limit') === 'all';
  const limit = all ? Math.max(1, r.items.length) : Math.min(200, Math.max(1, parseInt(q.get('limit'), 10) || PAGE_SIZE));
  const total = r.items.length;
  const pages = Math.max(1, Math.ceil(total / limit));
  const page = Math.min(pages, Math.max(1, parseInt(q.get('page'), 10) || 1));
  return { ...r, total, page, pages, limit, items: r.items.slice((page - 1) * limit, page * limit) };
}

function customerList(q) {
  const totals = orders.customerTotals();
  const search = String(q.get('q') || '').trim().toLowerCase().replace(/^0/, '');
  const filter = q.get('filter') || '';
  let rows = db.allUsers().map((u) => customerRow(u, totals));
  const online = rows.filter((r) => r.devices > 0).length; // đang có phiên đăng nhập còn hiệu lực
  if (search) rows = rows.filter((r) => [r.phone, r.email, r.code, r.note, r.payText, r.lastLoc, ...r.ips].some((x) => x.toLowerCase().includes(search)));
  if (filter === 'disabled') rows = rows.filter((r) => r.disabled);
  if (filter === 'online') rows = rows.filter((r) => r.devices > 0);
  if (filter === 'owed') rows = rows.filter((r) => r.owed > 0);
  const sorts = {
    new: (a, b) => b.createdAt - a.createdAt, login: (a, b) => b.lastLoginAt - a.lastLoginAt,
    links: (a, b) => b.links - a.links, commission: (a, b) => b.commission - a.commission, owed: (a, b) => b.owed - a.owed,
  };
  rows.sort(sorts[q.get('sort')] || sorts.new);
  const all = db.allUsers();
  const weekAgo = Date.now() - 7 * DAY;
  return {
    total: rows.length,
    stats: { all: all.length, new7: all.filter((u) => (u.createdAt || 0) > weekAgo).length, active7: all.filter((u) => (u.lastLoginAt || 0) > weekAgo).length, disabled: all.filter((u) => u.disabled).length, online },
    items: rows.map(({ ips, ...r }) => r),
  };
}

async function sendFile(req, res, dir, rel, headers = {}) {
  let file;
  try { file = path.normalize(path.join(dir, decodeURIComponent(rel))); } catch { return json(res, 400, { error: 'Đường dẫn không hợp lệ.' }); }
  if (!file.startsWith(dir + path.sep)) return json(res, 403, { error: 'Forbidden' });
  if (!(await statics.send(req, res, file, headers))) return json(res, 404, { error: 'Không tìm thấy.' });
}

vouchers.start(); // xóa mã khuyến mãi hết hạn khỏi DB
autopilot.start(); // BOT tự điều hành
missions.start(); // nhiệm vụ chạy theo lịch
backup.start(); // sao lưu tự động mỗi ngày (Cài đặt → Sao lưu)
sync.start();   // tự đồng bộ đơn Shopee khi đã có key (Cài đặt → Shopee API)

server.listen(PORT, () => {
  console.log(`Chạy tại ${server.tls ? 'https' : 'http'}://localhost:${PORT}  (sản phẩm: ${settings.live() ? 'SHOPEE API THẬT' : 'DỮ LIỆU GIẢ'}, email: ${mail.isMock() ? 'GIẢ' : 'THẬT'})`);
  console.log(`Trang quản trị: ${server.tls ? 'https' : 'http'}://localhost:${PORT}${ADMIN_PATH}`);
  console.log(`Lưu trữ: ${db.storage() === 'postgres' ? 'PostgreSQL' : 'file data/db.json (tạm, chưa có PostgreSQL)'}`);
  if (!admin.configured()) {
    console.log(admin.setupCodeFixed
      ? '  Chưa thiết lập quản trị: dùng mã ADMIN_SETUP_CODE trong .env'
      : `  Mã thiết lập quản trị lần đầu: ${admin.setupCode()}  (đổi mỗi lần khởi động server)`);
  }
});

function json(res, status, data) {
  statics.sendJson(res, status, data);
}

function readJson(req, max = 20_000) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (c) => { raw += c; if (raw.length > max) { reject(Object.assign(new Error('Dữ liệu gửi lên quá lớn.'), { status: 413 })); req.destroy(); } });
    req.on('end', () => { try { resolve(JSON.parse(raw || '{}')); } catch { reject(new Error('JSON không hợp lệ.')); } });
    req.on('error', reject);
  });
}

module.exports = server;
