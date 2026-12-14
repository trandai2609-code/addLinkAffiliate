// Dữ liệu giả: cùng giao diện hàm với lib/shopee.js
const crypto = require('crypto');

const CATALOG = [
  ['Tai nghe Bluetooth không dây chống ồn', '🎧', 'Điện tử'],
  ['Tai nghe gaming có mic RGB', '🎧', 'Điện tử'],
  ['Loa Bluetooth mini chống nước', '🔊', 'Điện tử'],
  ['Sạc dự phòng 20000mAh sạc nhanh', '🔋', 'Điện tử'],
  ['Cáp sạc Type-C bọc dù 2m', '🔌', 'Điện tử'],
  ['Chuột không dây im lặng', '🖱️', 'Điện tử'],
  ['Bàn phím cơ mini 68 phím', '⌨️', 'Điện tử'],
  ['Đồng hồ thông minh đo nhịp tim', '⌚', 'Điện tử'],
  ['Ốp lưng điện thoại trong suốt', '📱', 'Phụ kiện'],
  ['Giá đỡ điện thoại để bàn', '📱', 'Phụ kiện'],
  ['Áo thun nam cotton basic', '👕', 'Thời trang'],
  ['Áo hoodie unisex form rộng', '🧥', 'Thời trang'],
  ['Quần jean nữ ống rộng', '👖', 'Thời trang'],
  ['Váy hoa nhí dáng xòe', '👗', 'Thời trang'],
  ['Giày sneaker trắng basic', '👟', 'Giày dép'],
  ['Dép quai ngang đế êm', '🩴', 'Giày dép'],
  ['Balo laptop chống nước', '🎒', 'Túi ví'],
  ['Túi tote vải canvas', '👜', 'Túi ví'],
  ['Son kem lì lâu trôi', '💄', 'Làm đẹp'],
  ['Kem chống nắng SPF50', '🧴', 'Làm đẹp'],
  ['Sữa rửa mặt dịu nhẹ', '🧴', 'Làm đẹp'],
  ['Nồi chiên không dầu 5L', '🍳', 'Nhà cửa'],
  ['Bình giữ nhiệt inox 500ml', '🥤', 'Nhà cửa'],
  ['Đèn ngủ LED cảm ứng', '💡', 'Nhà cửa'],
  ['Gối tựa lưng văn phòng', '🛋️', 'Nhà cửa'],
  ['Cà phê rang xay nguyên chất 500g', '☕', 'Thực phẩm'],
  ['Hạt điều rang muối 500g', '🥜', 'Thực phẩm'],
  ['Thảm tập yoga chống trượt', '🧘', 'Thể thao'],
  ['Dây nhảy thể dục có đếm số', '🏃', 'Thể thao'],
  ['Bộ lego xếp hình thành phố', '🧱', 'Đồ chơi'],
];
const SHOPS = ['Tech World Official', 'Mây Store', 'Nhà Xinh Shop', 'Hoa Mai Fashion', 'Gia Dụng 247', 'Beauty Corner'];
const COLORS = ['#ffe3d6', '#dff3ff', '#e9f7df', '#f3e6ff', '#fff4cc', '#ffe0ea'];

// Số ngẫu nhiên ổn định theo seed để kết quả không đổi giữa các lần gọi
function rand(seed) {
  const h = crypto.createHash('md5').update(seed).digest();
  return h.readUInt32BE(0) / 0xffffffff;
}

function svgImage(emoji, color) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><rect width="200" height="200" fill="${color}"/><text x="100" y="125" font-size="90" text-anchor="middle">${emoji}</text></svg>`;
  return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg);
}

function makeProduct(keyword, idx) {
  const base = CATALOG[idx % CATALOG.length];
  const seed = `${keyword}-${idx}`;
  const id = String(20000000000 + Math.floor(rand(seed + 'id') * 9e9));
  const shopId = String(100000000 + Math.floor(rand(seed + 'shop') * 9e8));
  const price = Math.round((29 + rand(seed + 'p') * 1500)) * 1000;
  const variant = idx >= CATALOG.length ? ` (mẫu ${Math.floor(idx / CATALOG.length) + 1})` : '';
  return {
    id,
    name: base[0] + variant,
    category: base[2],
    price,
    priceMax: rand(seed + 'v') > 0.6 ? Math.round(price * 1.3 / 1000) * 1000 : price,
    discount: rand(seed + 'd') > 0.4 ? Math.floor(rand(seed + 'd2') * 50) : 0,
    commissionRate: Number((0.02 + rand(seed + 'c') * 0.13).toFixed(3)),
    sales: Math.floor(rand(seed + 's') ** 2 * 20000),
    rating: Number((3.8 + rand(seed + 'r') * 1.2).toFixed(1)),
    image: svgImage(base[1], COLORS[idx % COLORS.length]),
    shop: SHOPS[Math.floor(rand(seed + 'sh') * SHOPS.length)],
    productLink: `https://shopee.vn/product/${shopId}/${id}`,
  };
}

// 90 sản phẩm giả, lọc theo từ khóa
const ALL = Array.from({ length: 90 }, (_, i) => makeProduct('catalog', i));
const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd');

async function searchProducts({ keyword, page = 1, limit = 20, sort = 'relevance' }) {
  await delay(300);
  const words = norm(keyword || '').split(/\s+/).filter(Boolean);
  let list = !words.length ? ALL : ALL.filter((p) => {
    const hay = norm(p.name + ' ' + p.category);
    return words.every((w) => hay.includes(w));
  });
  const sorters = {
    sales: (a, b) => b.sales - a.sales,
    price_asc: (a, b) => a.price - b.price,
    price_desc: (a, b) => b.price - a.price,
    commission: (a, b) => b.commissionRate - a.commissionRate,
    discount: (a, b) => b.discount - a.discount || b.sales - a.sales,
  };
  if (sorters[sort]) list = [...list].sort(sorters[sort]);
  const start = (page - 1) * limit;
  return { items: list.slice(start, start + limit), page, hasNextPage: start + limit < list.length };
}

async function generateShortLink({ originUrl, subIds = [] }) {
  await delay(500);
  const code = crypto.createHash('sha1').update(originUrl + subIds.join(',')).digest('base64url').slice(0, 10);
  return `https://s.shopee.vn/MOCK${code}`;
}

const delay = (ms) => new Promise((r) => setTimeout(r, ms));

module.exports = { searchProducts, generateShortLink };
