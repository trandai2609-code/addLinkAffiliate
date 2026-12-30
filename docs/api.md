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
| GET | `/api/vouchers` | Mã khuyến mãi còn hạn, không ẩn: `{ now, items: [{ id, code, type, value, maxDiscount, minSpend, scope, note, link, startAt, expiresAt, hot, maxUses, left, mine, upcoming }] }`. `type`: `amount`, `percent`, `freeship`, `coin`. Mã có giới hạn (`maxUses` > 0) mà khách chưa lấy: `code` và `link` rỗng |
| POST | `/api/vouchers/claim` | `{ id }` → `{ item }` (có `code`, `link`). Mỗi khách tính 1 lượt; hết lượt → `409`, mã không còn → `404` |
| GET | `/api/stats` | `{ total, today, week, cashback, streak, activeToday, linkedIds }` |
| GET | `/api/links?offset=&limit=` | Lịch sử link |
| DELETE | `/api/links/:id` | Xóa một link khỏi lịch sử |
| GET | `/api/favorites` | Danh sách yêu thích |
| POST | `/api/favorites` | `{ product }` |
| DELETE | `/api/favorites/:id` | Bỏ yêu thích |

## API quản trị (cần cookie `adm`)

Chưa đăng nhập / hết phiên → `401` với `code: "admin_auth"`.

**Phân trang** (`/customers`, `/orders`, `/refunds`, `/payments`, `/vouchers`): `?page=1&limit=50`, mặc định 50 dòng/trang, tối đa 200; `limit=all` trả tất cả (dùng khi xuất CSV). Kết quả có thêm `{ total, page, pages, limit }`; `page` vượt quá thì trả trang cuối.

### Đăng nhập
| Method | Đường dẫn | Mô tả |
|---|---|---|
| GET | `/api/admin/status` | `{ configured, loggedIn }` |
| POST | `/api/admin/setup` | `{ code, password }` → lần đầu: tạo mật khẩu quản trị |
| POST | `/api/admin/login` | `{ password }` → `{ ok }`, hoặc khi đã bật xác thực 2 bước: `{ need2fa: true, ticket }` (chưa cấp phiên; vé sống 5 phút) |
| POST | `/api/admin/login/2fa` | `{ ticket, code }`: `code` là mã 6 số trong app hoặc một mã dự phòng `ABCD-EFGH` → `{ ok, usedRecovery, recoveryLeft }` + cookie. Sai 5 lần thì vé hết hiệu lực |
| POST | `/api/admin/2fa/start` | Tạo khóa mới → `{ secret, svg }` (mã QR). Chưa bật cho tới khi gọi `enable` |
| POST | `/api/admin/2fa/enable` | `{ code }` (mã 6 số đầu tiên) → `{ enabled, recoveryCodes: [10 mã] }`; đăng xuất các phiên quản trị khác |
| POST | `/api/admin/2fa/recovery` | `{ code }` (mã 6 số) → bộ `recoveryCodes` mới, bộ cũ hết hiệu lực |
| POST | `/api/admin/2fa/disable` | `{ password, code }` → `{ enabled: false }` |
| POST | `/api/admin/logout` | |
| POST | `/api/admin/password` | `{ oldPassword, newPassword }` |

### Cài đặt
| Method | Đường dẫn | Mô tả |
|---|---|---|
| GET | `/api/admin/settings` | `{ settings, counts, totp: { enabled, enabledAt, recoveryLeft } }`. Khóa bí mật trả dạng `{ set, hint: "••••abcd" }` |
| POST | `/api/admin/settings` | Cập nhật một phần. Field: `shopeeAppId`, `shopeeSecret`, `shopeeEndpoint`, `useMock`, `cashbackShare` (0–1), `minPayout`, `allowRegister`, `maxDevices` (1–10), `announcement`, `mailProvider` (`smtp` \| `resend`), `smtpHost`, `smtpPort`, `smtpUser`, `smtpPass` (bí mật, bỏ dấu cách), `resendApiKey`, `mailFrom`, `appUrl`, `syncEnabled`, `syncEvery` (15–1440 phút), `notifyPayout`, `backupEnabled`, `backupHour` (0–23), `backupKeep` (1–90). Khóa bí mật để trống = giữ nguyên; xóa bằng `{ clear: ["shopeeSecret"] }`. `status.mail` = `smtp` \| `resend` \| `mock` |
| POST | `/api/admin/test-mail` | `{ to }` → gửi thư thử bằng cấu hình đã lưu → `{ ok: true, mock }` hoặc `{ ok: false, error }` (lý do cụ thể từ Resend) |
| POST | `/api/admin/test-shopee` | Gọi thử Shopee bằng key đã lưu → `{ ok, ms, count, sample }` hoặc `{ ok: false, error }` |

### Khách hàng
| Method | Đường dẫn | Mô tả |
|---|---|---|
| GET | `/api/admin/customers?q=&filter=&sort=` | `q` tìm theo số, email, Sub ID, ghi chú, IP, vị trí. Mỗi dòng có `lastIp`, `lastLoc`, `lastDevice`. `filter`: `online`, `owed`, `disabled`. `sort`: `new`, `login`, `links`, `commission`, `owed`. Trả `{ total, stats, items, page, pages, limit }` |
| GET | `/api/admin/customer?phone=+849…` | `{ customer, devices, access, payments, links (50), linksTotal, orders (100) }`. `access`: 10 lần truy cập gần nhất `[{ at, type, typeLabel, ip, loc, device, ua }]`, `type`: `register`, `login`, `reset`, `phone`, `visit` |
| POST | `/api/admin/customer` | `{ phone, action, … }` với `action`: `note` (+`note`), `lock`, `unlock`, `logout`, `password` (+`password`), `delete` |

### Mã khuyến mãi

| Method | Đường dẫn | Mô tả |
|---|---|---|
| GET | `/api/admin/vouchers?q=&filter=` | `filter`: `active`, `soon` (hết hạn trong 3 giờ), `upcoming`, `full` (hết lượt), `hidden`. Trả `{ stats, types, items }`, mỗi mã có `used`, `maxUses`, có phân trang |
| POST | `/api/admin/vouchers` | Thêm, hoặc sửa nếu có `id`: `{ id?, code, type, value, maxDiscount, minSpend, scope, note, link, day, maxUses, hot, hidden }`. `day` (`YYYY-MM-DD`, giờ Việt Nam): mã có hiệu lực 0h–24h ngày đó; bỏ trống = hôm nay khi thêm, giữ nguyên hạn khi sửa. `maxUses` trống/0 = không giới hạn. `link` chỉ nhận tên miền Shopee; trùng mã trong cùng ngày → `409` |
| POST | `/api/admin/vouchers/hidden` | `{ id, hidden }` |
| POST | `/api/admin/vouchers/delete` | `{ id }` → xóa hẳn |

### BOT

| Method | Đường dẫn | Mô tả |
|---|---|---|
| GET | `/api/admin/bots` | `{ providers, tasks, bots, auto, stats }`; mỗi bot có `keyHint` (4 ký tự cuối), không bao giờ có key |
| POST | `/api/admin/bots` | Thêm, hoặc sửa nếu có `id`: `{ id?, provider, name, key, model, enabled }`. `provider`: `claude`, `grok`, `chatgpt`, `gemini`. Khi sửa, `key` trống = giữ nguyên (đổi hãng thì phải nhập key mới) |
| POST | `/api/admin/bots/models` | `{ id?, provider, key }` → `{ models, suggest }` |
| POST | `/api/admin/bots/test` | `{ id }` → `{ ok, ms, sample }` hoặc `{ ok: false, error }` |
| POST | `/api/admin/bots/enabled`, `/bots/delete` | `{ id, enabled }`, `{ id }` |
| POST | `/api/admin/bots/run` | `{ task, botId?, input? }` → `{ run }`. `task`: `report`, `vouchers`, `announce`, `support`, `ask`; `botId` trống = tự chọn. `run.ok = false` thì `output` là lý do lỗi; việc `vouchers` có thêm `drafts` |
| GET | `/api/admin/bots/runs`, `/bots/run?id=` | Nhật ký (có phân trang), xem một lần chạy |
| POST | `/api/admin/bots/runs/clear` | Xóa nhật ký |
| GET | `/api/admin/bots/ops` | Tự điều hành: cấu hình, quyền (`policies`), tình trạng app (`checks`), việc chờ duyệt (`pending`), việc gần đây (`recent`) |
| POST | `/api/admin/bots/ops` | Đổi một phần: `{ on?, every?, maxDay?, botId?, policy?: { <việc>: "off" \| "ask" \| "auto" } }`. Việc: `backup`, `sync`, `voucher_hot`, `voucher_hide`, `voucher_add`, `announce` |
| POST | `/api/admin/bots/ops/patrol` | Kiểm tra app ngay |
| POST | `/api/admin/bots/ops/command` | `{ text }` → `{ ok, reply, actions, skipped }` |
| POST | `/api/admin/bots/ops/approve`, `/reject`, `/undo` | `{ id }` → `{ item }`; đã xử lý rồi thì 409 |

### Claude MCP

| Method | Đường dẫn | Mô tả |
|---|---|---|
| GET | `/api/admin/mcp` | `{ connected, hint, createdAt, lastAt, level, command, tools }` |
| POST | `/api/admin/mcp` | `{ level }`: `read` hoặc `propose` |
| POST | `/api/admin/mcp/token` | Tạo mã kết nối, trả `token` một lần duy nhất; mã cũ hết hiệu lực |
| POST | `/api/admin/mcp/revoke` | Thu hồi mã |
| POST | `/api/mcp/call` | Cho `scripts/mcp.js`: `Authorization: Bearer <mã>`, `{ name, arguments }` → `{ data }`. Chỉ nhận từ chính máy chạy app. Danh sách công cụ: `lib/mcp-tools.js` |

### Nhiệm vụ

| Method | Đường dẫn | Mô tả |
|---|---|---|
| GET | `/api/admin/missions` | `{ missions, data, actions, freq, bots, stats }`; `missions[].last` là kết quả lần gần nhất |
| POST | `/api/admin/missions` | Tạo, hoặc sửa một phần nếu có `id`: `{ id?, name, goal, steps[], output, data[], actions[], freq, hour, weekday, botId, model }`. `freq`: `h6`, `h12`, `day`, `week`; `weekday`: 0 = chủ nhật; `model` trống = model của kết nối |
| POST | `/api/admin/missions/run` | `{ id }` → `{ mission }`, đợi AI xong mới trả về; BOT đang bận thì 409 |
| POST | `/api/admin/missions/enabled` | `{ id, enabled }`: bật/tắt lịch |
| POST | `/api/admin/missions/reset`, `/delete` | `{ id }`: về kịch bản gốc (nhiệm vụ có sẵn), xóa (nhiệm vụ tự tạo) |
| GET | `/api/admin/missions/runs?id=` | 20 lần chạy gần nhất |

### Doanh thu
`from`, `to`: mốc thời gian (ms), bỏ trống = không giới hạn.

| Method | Đường dẫn | Mô tả |
|---|---|---|
| GET | `/api/admin/revenue?from=&to=` | `{ totals, series[], top[], unmatched, payouts, demo, sync }`; `sync`: `{ available, live, enabled, every, days, last: { lastAt, added, updated, matched, unmatched, lastError?, lastErrorAt? } }` |
| POST | `/api/admin/orders/sync` | Đồng bộ đơn từ Shopee Open API ngay → `{ sync }`. `429` nếu lần trước cách chưa tới 1 phút; `400` nếu chưa có key; `502` kèm lỗi Shopee |
| GET | `/api/admin/orders?from=&to=&status=&q=` | `status`: `pending`, `completed`, `cancelled`, `unpaid`. Mới nhất trước, phân trang |
| POST | `/api/admin/orders/import` | `{ csv: "<nội dung file>" }` (tối đa ~8MB) → `{ rows, orders, added, updated, matched, unmatched, skipped, columns }` |
| GET | `/api/admin/refunds?q=&filter=` | Quản lý hoàn trả. `filter`: `owed` (mặc định), `ready`, `partial`, `unpaid`, `paid`, `all`. Trả `{ stats, total, items, methods }`; mỗi khách `{ phone, email, note, earned, pending, paid, owed, credit, state, unpaidOrders, since, lastPaidAt, payments, ready }`, `state`: `unpaid`, `partial`, `paid`, `over`, `none` |
| GET | `/api/admin/payments?phone=&q=` | Sổ chi trả (mới nhất trước, gồm cả dòng đã hủy): `[{ id, phone, amount, paidAt, method, methodLabel, ref, note, createdAt, voidedAt?, voidReason? }]` |
| POST | `/api/admin/payout` | Ghi nhận chuyển tiền: `{ phone, orderId?, amount?, paidAt?, method?, ref?, note? }`. `orderId` đã ghi nhận rồi → `409`; bỏ trống thì server tự cấp mã mới. Bỏ trống `amount` = trả đủ; `amount` không vượt số còn phải trả; `paidAt` (ms) không ở tương lai; `method`: `bank` hoặc `momo` (danh mục chung `payinfo.CATALOG`; `zalopay`, `shopeepay`, `viettelmoney`, `vietqr`, `vnpayqr` → 400 chưa hỗ trợ). `GET /api/admin/refunds` trả `methods` là danh mục này. Thêm `notify: false` để không gửi email báo khách. Trả `{ payment, amount, owed, paid, full, notified }`, `notified`: `sent`, `mock` (email chế độ thử), `off`, `no-email`, `failed` (lần ghi nhận vẫn được lưu) |
| POST | `/api/admin/payout/new-id` | Cấp mã lệnh chi trả → `{ orderId }`: 15 số = yyMMdd (giờ VN) + 9 số ngẫu nhiên, không trùng trong ngày (mã đã cấp lưu ở `settings._payIds`) |
| GET | `/api/admin/payqr?phone=&amount=&orderId=` | Nội dung chuyển khoản = `LinkDeal hoan tien <5 số cuối orderId>`; trả kèm `orderId`. | Mã VietQR (NAPAS/EMVCo) cho lần chi trả: BIN ngân hàng của khách + số tài khoản + số tiền + nội dung "LinkDeal hoan tien" → `{ ok: true, kind: "bank", scan, svg, payload, bank, bin, account, holder, amount, info }`. Khách nhận qua ví MoMo: mã QR nhận tiền MoMo (`2|99|<sđt>|<tên>||0|0|<số tiền>|<nội dung>|transfer_myqr`) → `{ ok: true, kind: "momo", … }`. `{ ok: false, reason }` khi khách chưa khai / ngân hàng không tra được. Tạo tại máy chủ (`lib/vietqr.js`, thư viện `qrcode`), không gọi dịch vụ ngoài |
| POST | `/api/admin/payout/void` | `{ id, reason? }` → hủy một lần chi trả ghi nhầm (giữ trong sổ) → `{ voided, owed }` |
| POST | `/api/admin/orders/demo` | Tạo 60 đơn mẫu |
| POST | `/api/admin/orders/clear-demo` | Xóa đơn mẫu |

### Sao lưu
| Method | Đường dẫn | Mô tả |
|---|---|---|
| GET | `/api/admin/backups` | `{ dir, storage, items: [{ name, size, at }], last, enabled, hour, keep }` |
| POST | `/api/admin/backups` | Sao lưu ngay → như trên; lỗi → `500` kèm `error` |
| GET | `/api/admin/backups/file?name=` | Tải một bản (`linkdeal-YYYYMMDD-HHMMSS.dump` hoặc `.json`); tên khác → `404` |

### Định dạng CSV được hỗ trợ
Nhận cả tiêu đề tiếng Việt và tiếng Anh của báo cáo Shopee Affiliate, phân cách `,` `;` hoặc tab, có/không BOM. Cột bắt buộc: **mã đơn** (`ID đơn hàng` / `Order ID`) và **hoa hồng** (`Hoa hồng ròng tiếp thị liên kết` / `Net Commission` / `Tổng hoa hồng`…). Cột nên có: `Sub_id1`, `Trạng thái đặt hàng`, `Thời gian đặt hàng`, `Item id`, `Tên Item`, `Giá trị đơn hàng`. Số tiền nhận `1.234.567`, `1,234,567`, `12345.5`; ngày nhận `YYYY-MM-DD HH:mm:ss` hoặc `DD/MM/YYYY HH:mm` (giờ Việt Nam).
