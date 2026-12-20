// Client cho Shopee Affiliate Open API (GraphQL).
// Dùng khi đã nhập Shopee App ID và Secret ở trang quản trị /admin (lưu trong DB).
// Lưu ý: kiểm tra lại tên field với tài liệu trong trang affiliate.shopee.vn khi được cấp key.
const crypto = require('crypto');
const settings = require('./settings');

// sortType của productOfferV2: 1 liên quan, 2 bán chạy, 3 giá cao→thấp, 4 giá thấp→cao, 5 hoa hồng cao
// API không có sắp theo % giảm giá: "discount" lấy theo bán chạy rồi sắp lại trong từng trang
const SORT = { relevance: 1, sales: 2, price_desc: 3, price_asc: 4, commission: 5, discount: 2 };

async function call(query) {
  const appId = settings.get('shopeeAppId');
  const secret = settings.get('shopeeSecret');
  if (!appId || !secret) throw new Error('Chưa cấu hình Shopee App ID / Secret.');
  const payload = JSON.stringify({ query });
  const timestamp = Math.floor(Date.now() / 1000);
  const signature = crypto.createHash('sha256').update(`${appId}${timestamp}${payload}${secret}`).digest('hex');

  const res = await fetch(settings.get('shopeeEndpoint'), {
    signal: AbortSignal.timeout(15_000),
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `SHA256 Credential=${appId}, Timestamp=${timestamp}, Signature=${signature}`,
    },
    body: payload,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.errors) {
    const msg = data.errors?.[0]?.message || `HTTP ${res.status}`;
    throw new Error(`Shopee API: ${msg}`);
  }
  return data.data;
}

const str = (s) => JSON.stringify(String(s)); // escape chuỗi an toàn cho GraphQL

async function searchProducts({ keyword, page = 1, limit = 20, sort = 'relevance' }) {
  const q = `query {
    productOfferV2(${keyword ? `keyword: ${str(keyword)}, ` : ''}sortType: ${SORT[sort] || 1}, page: ${Number(page)}, limit: ${Number(limit)}) {
      nodes { itemId productName price priceMin priceMax commissionRate sales imageUrl shopName productLink offerLink ratingStar priceDiscountRate }
      pageInfo { page limit hasNextPage }
    }
  }`;
  const d = (await call(q)).productOfferV2;
  const items = d.nodes.map((n) => ({
      id: String(n.itemId),
      name: n.productName,
      price: Number(n.priceMin || n.price),
      priceMax: Number(n.priceMax || n.price),
      discount: Number(n.priceDiscountRate) || 0,
      commissionRate: Number(n.commissionRate) || 0,
      sales: Number(n.sales) || 0,
      rating: Number(n.ratingStar) || 0,
      image: n.imageUrl,
      shop: n.shopName,
      productLink: n.productLink,
  }));
  if (sort === 'discount') items.sort((a, b) => b.discount - a.discount || b.sales - a.sales);
  return {
    items,
    page: d.pageInfo.page,
    hasNextPage: d.pageInfo.hasNextPage,
  };
}

async function generateShortLink({ originUrl, subIds = [] }) {
  const q = `mutation {
    generateShortLink(input: { originUrl: ${str(originUrl)}, subIds: [${subIds.map(str).join(',')}] }) { shortLink }
  }`;
  return (await call(q)).generateShortLink.shortLink;
}

// Báo cáo đơn hàng (conversion report): dùng cho tự đồng bộ đơn (lib/sync.js).
// scrollId chỉ sống 30 giây: phải gọi trang kế tiếp ngay.
async function conversionReport({ purchaseTimeStart, purchaseTimeEnd, scrollId = null, limit = 500 }) {
  const args = [`purchaseTimeStart: ${Number(purchaseTimeStart)}`, `purchaseTimeEnd: ${Number(purchaseTimeEnd)}`, `limit: ${Number(limit)}`];
  if (scrollId) args.push(`scrollId: ${str(scrollId)}`);
  const q = `query {
    conversionReport(${args.join(', ')}) {
      nodes {
        purchaseTime conversionId utmContent totalCommission
        orders { orderId orderStatus items { itemId itemName itemPrice actualAmount qty itemTotalCommission fraudStatus completeTime } }
      }
      pageInfo { limit hasNextPage scrollId }
    }
  }`;
  return (await call(q)).conversionReport;
}

module.exports = { searchProducts, generateShortLink, conversionReport };
