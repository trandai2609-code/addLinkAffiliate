# Tài liệu API

Mọi API trả JSON. Mọi request `POST` phải có `Content-Type: application/json`. Lỗi trả `{ "error": "thông báo tiếng Việt", "code"?: "MÃ" }` với mã HTTP 4xx/5xx.

Giới hạn: 120 request / phút / IP (`429` khi vượt).

## API công khai

| Method | Đường dẫn | Mô tả |
|---|---|---|
| GET | `/api/status` | `{ mode: "mock"\|"live", maxDevices, resetLabel, allowRegister, announcement }` |
| GET | `/api/health` | `200 { ok, storage: "postgres"\|"file", ms, pending }` khi lưu trữ hoạt động, `503` khi không |
| POST | `/api/auth/register` | `{ phone, password, email }` → tạo tài khoản + đăng nhập (đặt cookie `sid`). `403` khi tạm ngừng đăng ký |
| POST | `/api/auth/login` | `{ phone, password }` → đăng nhập. `403` tài khoản bị khóa |
| POST | `/api/auth/logout` | Đăng xuất thiết bị hiện tại |
| POST | `/api/auth/forgot` | `{ email }` → gửi link đặt lại tới email nếu email thuộc một tài khoản. Email sai dạng → 400; còn lại luôn trả lời giống nhau |
| POST | `/api/auth/reset-check` | `{ token }` → kiểm tra token đặt lại còn hiệu lực |
| POST | `/api/auth/reset` | `{ token, password }` → đặt mật khẩu mới + đăng nhập |

Kết quả đăng nhập: `{ phone, device, deviceLabel, expiresAt, resetLabel, kickedOther, kicked[] }`.

## API khách (cần cookie `sid`)

Phiên hết hạn hoặc bị thay thế → `401` với `code`: `NO_SESSION`, `SESSION_EXPIRED`, `SESSION_REPLACED`.

| Method | Đường dẫn | Mô tả |
|---|---|---|
| GET | `/api/me` | Thông tin tài khoản; kèm `bankInfo`, `banks` (gợi ý tên ngân hàng) và `payMethods` (danh mục phương thức `payinfo.CATALOG`, dùng để vẽ màn chọn) |
| POST | `/api/account/email` | `{ email }` |
| POST | `/api/account/profile` | `{ phone, email }` → đổi số/email |
| POST | `/api/account/payinfo` | Thông tin nhận tiền hoàn: `{ method, bank?, account, holder, password? }`: `method` là một phương thức `supported` trong `payinfo.CATALOG` (hiện là `bank`, `momo`; phương thức chưa hỗ trợ: 400) → `{ bankInfo, changed, first }`. Mọi lần lưu có thay đổi (kể cả lần đầu) cần `password` (thiếu/sai: 400, `code: need_password`; sai 5 lần khóa 15 phút; tài khoản cũ chưa đặt mật khẩu thì không cần). `/api/me` trả thêm `bankInfo` và `banks` (gợi ý tên ngân hàng). |
| POST | `/api/auth/change-password` | `{ oldPassword, newPassword }` |
| GET | `/api/devices` | `{ max, items: [{ id, name, type, createdAt, lastSeen, current }] }` |
| POST | `/api/devices/logout` | `{ id }` → đăng xuất thiết bị khác |
| GET | `/api/search?q=&page=&sort=` | `sort`: `discount`, `relevance`, `cashback`, `sales`, `price_asc`, `price_desc`. Mỗi sản phẩm: `{ id, name, price, priceMax, discount, cashback, sales, rating, image, shop, productLink }` (không có % hoa hồng) |
| POST | `/api/link` | `{ url, product }` → `{ shortLink, entry, stats }` |
| GET | `/api/stats` | `{ total, today, week, cashback, streak, activeToday, linkedIds }` |
| GET | `/api/links?offset=&limit=` | Lịch sử link |
| DELETE | `/api/links/:id` | Xóa một link khỏi lịch sử |
| GET | `/api/favorites` | Danh sách yêu thích |
| POST | `/api/favorites` | `{ product }` |
| DELETE | `/api/favorites/:id` | Bỏ yêu thích |

## API quản trị (cần cookie `adm`)

Chưa đăng nhập / hết phiên → `401` với `code: "admin_auth"`.

### Đăng nhập
| Method | Đường dẫn | Mô tả |
|---|---|---|
| GET | `/api/admin/status` | `{ configured, loggedIn }` |
| POST | `/api/admin/setup` | `{ code, password }` → lần đầu: tạo mật khẩu quản trị |
| POST | `/api/admin/login` | `{ password }` |
| POST | `/api/admin/logout` | |
| POST | `/api/admin/password` | `{ oldPassword, newPassword }` |

### Cài đặt
| Method | Đường dẫn | Mô tả |
|---|---|---|
| GET | `/api/admin/settings` | `{ settings, counts }`. Khóa bí mật trả dạng `{ set, hint: "••••abcd" }` |
| POST | `/api/admin/settings` | Cập nhật một phần. Field: `shopeeAppId`, `shopeeSecret`, `shopeeEndpoint`, `useMock`, `cashbackShare` (0–1), `minPayout`, `allowRegister`, `maxDevices` (1–10), `announcement`, `resendApiKey`, `mailFrom`, `appUrl`. Khóa bí mật để trống = giữ nguyên; xóa bằng `{ clear: ["shopeeSecret"] }` |
| POST | `/api/admin/test-shopee` | Gọi thử Shopee bằng key đã lưu → `{ ok, ms, count, sample }` hoặc `{ ok: false, error }` |

### Khách hàng
| Method | Đường dẫn | Mô tả |
|---|---|---|
| GET | `/api/admin/customers?q=&filter=&sort=` | `q` tìm theo số, email, Sub ID, ghi chú, IP, vị trí. Mỗi dòng có `lastIp`, `lastLoc`, `lastDevice`. `filter`: `online`, `owed`, `disabled`. `sort`: `new`, `login`, `links`, `commission`, `owed`. Trả `{ total, stats, items }` (tối đa 500) |
| GET | `/api/admin/customer?phone=+849…` | `{ customer, devices, access, payments, links (50), linksTotal, orders (100) }`. `access`: 10 lần truy cập gần nhất `[{ at, type, typeLabel, ip, loc, device, ua }]`, `type`: `register`, `login`, `reset`, `phone`, `visit` |
| POST | `/api/admin/customer` | `{ phone, action, … }` với `action`: `note` (+`note`), `lock`, `unlock`, `logout`, `password` (+`password`), `delete` |

### Doanh thu
`from`, `to`: mốc thời gian (ms), bỏ trống = không giới hạn.

| Method | Đường dẫn | Mô tả |
|---|---|---|
| GET | `/api/admin/revenue?from=&to=` | `{ totals, series[], top[], unmatched, payouts, demo }` |
| GET | `/api/admin/orders?from=&to=&status=&q=` | `status`: `pending`, `completed`, `cancelled`, `unpaid`. Tối đa 200 dòng mới nhất |
| POST | `/api/admin/orders/import` | `{ csv: "<nội dung file>" }` (tối đa ~8MB) → `{ rows, orders, added, updated, matched, unmatched, skipped, columns }` |
| GET | `/api/admin/refunds?q=&filter=` | Quản lý hoàn trả. `filter`: `owed` (mặc định), `ready`, `partial`, `unpaid`, `paid`, `all`. Trả `{ stats, total, items, methods }`; mỗi khách `{ phone, email, note, earned, pending, paid, owed, credit, state, unpaidOrders, since, lastPaidAt, payments, ready }`, `state`: `unpaid`, `partial`, `paid`, `over`, `none` |
| GET | `/api/admin/payments?phone=&q=` | Sổ chi trả (mới nhất trước, gồm cả dòng đã hủy): `[{ id, phone, amount, paidAt, method, methodLabel, ref, note, createdAt, voidedAt?, voidReason? }]` |
| POST | `/api/admin/payout` | Ghi nhận chuyển tiền: `{ phone, amount?, paidAt?, method?, ref?, note? }`. Bỏ trống `amount` = trả đủ; `amount` không vượt số còn phải trả; `paidAt` (ms) không ở tương lai; `method`: `bank` hoặc `momo` (danh mục chung `payinfo.CATALOG`; `zalopay`, `shopeepay`, `viettelmoney`, `vietqr`, `vnpayqr` → 400 chưa hỗ trợ). `GET /api/admin/refunds` trả `methods` là danh mục này. Trả `{ payment, amount, owed, paid, full }` |
| GET | `/api/admin/payqr?phone=&amount=` | Mã VietQR (NAPAS/EMVCo) cho lần chi trả: BIN ngân hàng của khách + số tài khoản + số tiền + nội dung "LinkDeal hoan tien" → `{ ok: true, svg, payload, bank, bin, account, holder, amount, info }`, hoặc `{ ok: false, reason }` khi khách chưa khai / nhận qua ví / ngân hàng không tra được. Tạo tại máy chủ (`lib/vietqr.js`, thư viện `qrcode`), không gọi dịch vụ ngoài |
| POST | `/api/admin/payout/void` | `{ id, reason? }` → hủy một lần chi trả ghi nhầm (giữ trong sổ) → `{ voided, owed }` |
| POST | `/api/admin/orders/demo` | Tạo 60 đơn mẫu |
| POST | `/api/admin/orders/clear-demo` | Xóa đơn mẫu |

### Định dạng CSV được hỗ trợ
Nhận cả tiêu đề tiếng Việt và tiếng Anh của báo cáo Shopee Affiliate, phân cách `,` `;` hoặc tab, có/không BOM. Cột bắt buộc: **mã đơn** (`ID đơn hàng` / `Order ID`) và **hoa hồng** (`Hoa hồng ròng tiếp thị liên kết` / `Net Commission` / `Tổng hoa hồng`…). Cột nên có: `Sub_id1`, `Trạng thái đặt hàng`, `Thời gian đặt hàng`, `Item id`, `Tên Item`, `Giá trị đơn hàng`. Số tiền nhận `1.234.567`, `1,234,567`, `12345.5`; ngày nhận `YYYY-MM-DD HH:mm:ss` hoặc `DD/MM/YYYY HH:mm` (giờ Việt Nam).
