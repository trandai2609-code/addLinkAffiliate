'use strict';
// Tự đồng bộ đơn hàng từ Shopee Affiliate Open API (conversionReport) thay cho nhập file CSV bằng tay.
// - Mỗi lần lấy đơn đặt trong SYNC_DAYS ngày gần nhất (để cập nhật cả trạng thái đơn cũ: chờ duyệt → hoàn thành / hủy).
// - Mỗi sản phẩm trong đơn = 1 dòng, cùng mã dòng với file CSV, nên nhập CSV và đồng bộ không bị trùng.
// - Chạy định kỳ (Cài đặt → Shopee API) khi đã có App ID + Secret và không bật "Dùng dữ liệu giả".
// Lưu ý: tên field theo tài liệu Open API (conversionReport); nếu Shopee đổi tên, lỗi hiện ở trang Doanh thu.
const crypto = require('crypto');
const db = require('./db');
const settings = require('./settings');
const shopee = require('./shopee');
const orders = require('./orders');

const SYNC_DAYS = Number(process.env.SHOPEE_SYNC_DAYS) || 60; // Shopee chỉ cho xem khoảng 3 tháng gần nhất
const MAX_PAGES = 200;          // 200 × 500 = 100.000 dòng mỗi lần
const MIN_GAP = 60 * 1000;      // Shopee yêu cầu ≥ 30 giây giữa 2 lần truy vấn mới (không có scrollId)
const store = db.section('settings'); // trạng thái: store._sync

const money = (s) => Math.round(Number(String(s ?? '').replace(/[^\d.-]/g, '')) || 0);
// UNPAID / PENDING -> chờ duyệt; COMPLETED -> hoàn thành; CANCELLED, hoặc bị đánh dấu gian lận -> hủy
function statusOf(orderStatus, item) {
  if (String(item.fraudStatus || '').toUpperCase() === 'FRAUD') return 'cancelled';
  const s = String(orderStatus || '').toUpperCase();
  if (s === 'COMPLETED') return 'completed';
  if (s === 'CANCELLED' || s === 'INVALID') return 'cancelled';
  return 'pending';
}
// utmContent = các Sub ID nối bằng "-" (app chỉ dùng Sub ID thứ nhất = mã khách)
function subIdOf(utm, codes) {
  const parts = String(utm || '').split('-').map((x) => x.trim()).filter(Boolean);
  return parts.find((p) => codes.has(p)) || parts[0] || '';
}

// Chuyển dữ liệu conversionReport thành các dòng đơn (1 dòng = 1 sản phẩm trong 1 đơn; gộp các biến thể)
function toRows(nodes, codes) {
  const merged = new Map();
  for (const n of nodes) {
    const subId = subIdOf(n.utmContent, codes).slice(0, 40);
    const purchaseTime = (Number(n.purchaseTime) || 0) * 1000 || Date.now();
    for (const o of n.orders || []) {
      const orderId = String(o.orderId || '').slice(0, 40);
      if (!orderId) continue;
      for (const it of o.items || []) {
        const itemId = String(it.itemId || '').slice(0, 40);
        const name = String(it.itemName || '').slice(0, 200);
        const id = 'o_' + crypto.createHash('sha1').update(`${orderId}|${itemId}|${itemId ? '' : name}`).digest('hex').slice(0, 16);
        const prev = merged.get(id);
        const value = it.actualAmount != null && it.actualAmount !== '' ? money(it.actualAmount) : money(it.itemPrice) * (Number(it.qty) || 1);
        merged.set(id, {
          id, orderId, itemId, name, subId,
          status: statusOf(o.orderStatus, it),
          purchaseTime,
          orderValue: value + (prev?.orderValue || 0),
          commission: money(it.itemTotalCommission) + (prev?.commission || 0),
          source: 'api',
        });
      }
    }
  }
  return [...merged.values()];
}

function status() {
  return {
    available: settings.hasShopeeKeys(), live: settings.live(),
    enabled: !!settings.get('syncEnabled'), every: Number(settings.get('syncEvery')) || 60,
    days: SYNC_DAYS, last: store._sync || null, running: !!running,
  };
}

let running = null;
function run(reason = 'manual') {
  if (running) return running;
  const b = store._sync || {};
  if (b.lastAttemptAt && Date.now() - b.lastAttemptAt < MIN_GAP) {
    return Promise.reject(Object.assign(new Error('Vừa đồng bộ xong, đợi 1 phút rồi thử lại.'), { status: 429 }));
  }
  if (!settings.hasShopeeKeys()) return Promise.reject(Object.assign(new Error('Chưa cấu hình Shopee App ID / Secret (Cài đặt → Shopee API).'), { status: 400 }));
  running = (async () => {
    const started = Date.now();
    store._sync = { ...b, lastAttemptAt: started };
    try {
      const end = Math.floor(started / 1000), start = end - SYNC_DAYS * 86400;
      const nodes = [];
      let scrollId = null, pages = 0;
      do {
        const r = await shopee.conversionReport({ purchaseTimeStart: start, purchaseTimeEnd: end, scrollId, limit: 500 });
        nodes.push(...(r.nodes || []));
        scrollId = r.pageInfo?.hasNextPage ? r.pageInfo.scrollId : null;
      } while (scrollId && ++pages < MAX_PAGES);
      const codes = new Set(db.allUsers().map((u) => u.code).filter(Boolean));
      const rows = toRows(nodes, codes);
      const r = orders.saveOrders(rows);
      store._sync = { lastAt: Date.now(), lastAttemptAt: started, ms: Date.now() - started, reason, conversions: nodes.length, ...r };
      db.save();
      console.log(`🔄 Đồng bộ Shopee (${reason === 'auto' ? 'tự động' : 'bấm tay'}): ${r.orders} dòng, ${r.added} mới, ${r.updated} cập nhật, ${r.matched} khớp khách`);
      return store._sync;
    } catch (e) {
      store._sync = { ...b, lastAttemptAt: started, lastError: e.message, lastErrorAt: Date.now() };
      db.save();
      console.error('Đồng bộ Shopee thất bại:', e.message);
      throw e;
    } finally { running = null; }
  })();
  return running;
}

// Hẹn giờ: kiểm tra mỗi phút, chạy khi tới hạn (mặc định mỗi 60 phút). Lỗi thì đợi hết một chu kỳ mới thử lại.
function due(now = Date.now()) {
  if (!settings.get('syncEnabled') || !settings.live()) return false;
  const every = (Number(settings.get('syncEvery')) || 60) * 60 * 1000;
  const b = store._sync || {};
  return !b.lastAttemptAt || now - b.lastAttemptAt >= every;
}
function start() {
  setInterval(() => { if (due()) run('auto').catch(() => {}); }, 60 * 1000).unref();
}

module.exports = { run, status, start, due, toRows, statusOf, subIdOf };
