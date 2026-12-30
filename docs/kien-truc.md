# Kiến trúc và mã nguồn

## Tổng quan

```
Trình duyệt (khách)        Trình duyệt (quản trị)
  public/ (SPA)               admin/ (SPA)
        │  /api/*                 │  /api/admin/*
        └──────────┬──────────────┘
                   ▼
        Node.js HTTP server (app.js)
        ├─ lib/auth.js      đăng nhập khách, phiên, thiết bị
        ├─ lib/admin.js     tài khoản & phiên quản trị
        ├─ lib/settings.js  cấu hình hệ thống (Shopee key, email, hoàn tiền…)
        ├─ lib/orders.js    đơn hàng, doanh thu, chi trả hoàn tiền
        ├─ lib/shopee.js ── Shopee Affiliate Open API (GraphQL)
        ├─ lib/mock.js      dữ liệu sản phẩm giả
        ├─ lib/mail.js ──── Resend (email đặt lại mật khẩu)
        └─ lib/db.js   ──── PostgreSQL
```

- **Không dùng framework**: server viết bằng module `http` của Node; thư viện ngoài duy nhất là `pg` (driver PostgreSQL).
- Giao diện là HTML/CSS/JS thuần, không cần bước build.

## Cấu trúc thư mục

| Đường dẫn | Nội dung |
|---|---|
| `server.js` | Điểm khởi động: đọc `.env`, kết nối PostgreSQL, nạp dữ liệu, chạy `app.js`, tắt êm khi nhận Ctrl+C |
| `app.js` | Định tuyến HTTP: API khách, API quản trị, phục vụ file tĩnh, giới hạn tốc độ |
| `lib/db.js` | Lưu trữ PostgreSQL: lược đồ, nạp dữ liệu, ghi thay đổi, chuyển dữ liệu từ `db.json` cũ |
| `lib/auth.js` | Đăng ký/đăng nhập khách, băm mật khẩu scrypt, phiên & giới hạn thiết bị, quên mật khẩu, khóa tài khoản |
| `lib/admin.js` | Thiết lập lần đầu, đăng nhập, xác thực 2 bước, phiên quản trị (cookie `adm`) |
| `lib/totp.js` | Mã 6 số TOTP (RFC 6238) cho xác thực 2 bước, không dùng thư viện ngoài |
| `lib/sync.js` | Tự đồng bộ đơn từ Shopee Open API (`conversionReport`) theo lịch |
| `lib/backup.js` | Sao lưu DB mỗi ngày (`pg_dump` / chép `db.json`), giữ N bản, tải về |
| `lib/notify.js` | Email báo khách khi được trả tiền hoàn |
| `lib/settings.js` | Đọc/ghi/kiểm tra cấu hình; ẩn khóa bí mật khi trả về trình duyệt |
| `lib/access.js` | Lịch sử truy cập của khách: lấy IP, nhận dạng thiết bị, tra vị trí, giữ 10 bản ghi |
| `lib/orders.js` | Đọc CSV báo cáo Shopee, tính doanh thu, biểu đồ, chi trả hoàn tiền, dữ liệu mẫu |
| `lib/shopee.js` | Gọi Shopee Affiliate API (tìm sản phẩm, tạo link, báo cáo đơn), ký request SHA256 |
| `lib/mock.js` | 90 sản phẩm giả, cùng giao diện hàm với `shopee.js` |
| `lib/mail.js` | Gửi email qua Resend hoặc chế độ thử |
| `lib/bots.js` | BOT: kết nối AI, việc giao cho AI, nhật ký |
| `lib/ai.js` | Gọi API Claude, Grok, ChatGPT, Gemini theo cùng một giao diện |
| `lib/autopilot.js` | BOT tự điều hành: danh sách việc được phép, quyền, duyệt, hoàn tác, kiểm tra định kỳ |
| `lib/missions.js` | Nhiệm vụ: 8 kịch bản có sẵn, dữ liệu cho AI, lịch chạy, chọn model |
| `lib/mcp.js`, `lib/mcp-tools.js` | Claude gọi vào app (MCP): mã kết nối, quyền, các công cụ xem số liệu và đề xuất việc |
| `scripts/mcp.js`, `scripts/connect-claude.js` | Cầu nối MCP do Claude chạy (stdio); lệnh thêm LinkDeal vào cấu hình Claude |
| `public/` | Trang mua sắm (`index.html`, `app.js`, `style.css`, PWA manifest) |
| `admin/` | Trang quản trị (`index.html`, `admin.js`, `admin.css`) |
| `scripts/reset-password.js` | Đặt lại mật khẩu khách từ dòng lệnh (khi server đã dừng) |
| `scripts/admin-2fa-off.js` | Tắt xác thực 2 bước của quản trị khi mất điện thoại và mã dự phòng (`npm run admin:2fa-off`, khi server đã dừng) |
| `docker-compose.yml` | PostgreSQL 17 cho máy phát triển / máy chủ |
| `docs/` | Tài liệu này |

## Lưu trữ PostgreSQL

### Cách hoạt động
1. **Khởi động**: `db.init()` tạo bảng nếu chưa có (`CREATE TABLE IF NOT EXISTS`), đọc toàn bộ dữ liệu vào bộ nhớ.
2. **Đọc**: các module đọc thẳng từ bộ nhớ, nhanh và đồng bộ.
3. **Ghi**: mỗi thay đổi đánh dấu phần bị đổi (vd `links:+84912…`). Sau 200ms, các thay đổi được so với bản đã ghi và ghi xuống PostgreSQL trong **một transaction** (`INSERT … ON CONFLICT DO UPDATE` / `DELETE`).
4. **Mất kết nối**: transaction bị hủy, thay đổi được giữ lại và tự ghi lại sau 5 giây.
5. **Tắt server**: ghi nốt mọi thay đổi còn chờ rồi mới thoát.

**Chế độ dự phòng**: khi không có `DATABASE_URL`, cùng cấu trúc dữ liệu được ghi nguyên khối vào `data/db.json` (qua file tạm rồi đổi tên). Khi bật PostgreSQL với database trống, file này được chuyển vào các bảng.

Thiết kế này phù hợp với **một tiến trình server** (vài chục nghìn khách). Khi cần chạy nhiều tiến trình song song, các hàm trong `lib/db.js` là chỗ duy nhất cần đổi sang truy vấn trực tiếp.

### Các bảng

| Bảng | Khóa chính | Nội dung |
|---|---|---|
| `users` | `phone` | Khách hàng: email (duy nhất), `code` = mã Sub ID (duy nhất), `password_hash`, mốc thời gian, `disabled`, `note`; `extra.bankInfo` = thông tin nhận tiền hoàn `{ method, bank, account, holder, updatedAt }` (`method` lấy từ danh mục `CATALOG` trong `lib/payinfo.js`: nguồn duy nhất cho màn chọn của khách, hộp Ghi nhận trả của admin và kiểm tra ở server; bật một phương thức = đổi `supported: true`); `extra.access` = 10 lần truy cập gần nhất (IP, thiết bị, vị trí) |
| `sessions` | `(phone, id)` | Phiên đăng nhập của khách: `token_hash` (SHA-256), hạn, thiết bị |
| `links` | `id` | Link affiliate khách đã tạo: link rút gọn, sản phẩm, giá, tiền hoàn dự kiến, `sub_id` |
| `favorites` | `(phone, id)` | Sản phẩm yêu thích |
| `orders` | `id` | Dòng đơn hàng từ báo cáo Shopee: mã đơn, sản phẩm, `sub_id`, khách, trạng thái, giá trị, hoa hồng, tiền hoàn, trạng thái chi trả (`paid` / `partial` / `unpaid`, tính lại từ sổ chi trả) |
| `payments` | `id` | Sổ chi trả hoàn tiền: khách, số tiền, ngày chuyển, hình thức, mã giao dịch, ghi chú; `voided_at` khi hủy (không xóa) |
| `vouchers` | `id` | Mã khuyến mãi Shopee: mã, loại, mức giảm, điều kiện, link, `start_at`, `expires_at`, `hot`, `hidden`. Dòng quá `expires_at` bị xóa khi khởi động và mỗi 30 giây (`lib/vouchers.js`) |
| `voucher_claims` | `(voucher_id, user_code)` | Lượt lấy mã khuyến mãi: mỗi khách (`users.code`) một dòng mỗi mã; xóa cùng với mã |
| `bots` | `id` | Kết nối AI của trang BOT: hãng, model, `api_key` (đã mã hóa), bật/tắt |
| `bot_runs` | `id` | Nhật ký việc giao cho AI (giữ 200 lần gần nhất) |
| `bot_actions` | `id` | Việc BOT đề xuất / đã làm khi tự điều hành: loại việc, trạng thái, lý do, dữ liệu hoàn tác (giữ 300 việc) |
| `missions` | `id` | Nhiệm vụ: kịch bản, lịch, AI/model, kết quả lần gần nhất (trong `extra`) |
| `settings` | `key` | Cấu hình hệ thống dạng `jsonb` |
| `admin_account` | `id = 1` | Mật khẩu quản trị (scrypt) |
| `admin_sessions` | `token_hash` | Phiên quản trị |

- `sessions`, `links`, `favorites` có khóa ngoại tới `users(phone)` với `ON DELETE CASCADE ON UPDATE CASCADE`: xóa/đổi số khách thì dữ liệu con đi theo.
- `orders` **không** có khóa ngoại: xóa khách vẫn giữ đơn để đối soát.
- Mốc thời gian lưu dạng `bigint` (mili giây, giống `Date.now()`); tiền lưu `bigint` (đồng).
- Cột `extra jsonb` giữ các trường không có cột riêng (tương thích dữ liệu cũ).

## Bảo mật

| Vấn đề | Cách xử lý |
|---|---|
| Mã hoá đường truyền | HTTPS: qua Caddy/Nginx (`TRUST_PROXY=1`, `FORCE_HTTPS=1`) hoặc server tự chạy HTTPS (`TLS_CERT_FILE`, `TLS_KEY_FILE`, TLS 1.2+). Khi là HTTPS: HSTS 180 ngày, cookie tự thêm `Secure` |
| Mật khẩu khách & quản trị | scrypt + salt ngẫu nhiên, so sánh thời gian hằng. Mật khẩu mới: ít nhất 8 ký tự, không nằm trong danh sách mật khẩu phổ biến, không chứa số điện thoại (mật khẩu cũ ngắn hơn vẫn đăng nhập được) |
| Phiên | Token ngẫu nhiên 32 byte; DB chỉ lưu SHA-256 của token; cookie `HttpOnly`, `SameSite` (Lax cho khách, Strict cho quản trị), `Secure` khi `COOKIE_SECURE=1` |
| Dò mật khẩu | Khóa 15 phút sau 5 lần sai (khách: theo số; quản trị: theo IP). Mỗi IP sai tối đa 20 lần / 15 phút cho đăng nhập, đăng ký, đặt lại mật khẩu (chặn kiểu thử một mật khẩu trên nhiều số). Giới hạn 120 request API/phút/IP (cửa sổ trượt, O(1)) |
| CSRF | Mọi POST phải là `application/json` + SameSite cookie + chặn POST/DELETE có `Origin` khác tên miền hoặc `Sec-Fetch-Site: cross-site` (403) |
| Header bảo mật | Mọi trang: CSP (`script-src 'self'`, ảnh chỉ từ máy chủ ảnh Shopee), `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy` (`lib/security.js`) |
| Mã hoá dữ liệu trong DB | Thông tin nhận tiền của khách (số tài khoản, tên chủ TK) và khóa Shopee/Resend được mã hoá AES-256-GCM (`lib/secretbox.js`), khóa `DATA_ENCRYPTION_KEY` nằm trong `.env`. Bản sao database bị lộ cũng không đọc được nếu không có `.env`. Khóa sai: server từ chối khởi động |
| Lỗi máy chủ | Không trả chi tiết lỗi nội bộ (database…) cho trình duyệt, chỉ ghi log |
| Khóa bí mật (Shopee Secret, Resend key) | Mã hoá trong DB, không bao giờ trả về trình duyệt, chỉ hiện 4 ký tự cuối |
| Trang quản trị | Đường dẫn riêng, CSP chặt (`default-src 'self'`), `X-Frame-Options: DENY`, `noindex` |
| Xác thực 2 bước (quản trị) | TOTP 6 số / 30 giây, chấp nhận lệch ±30 giây, không dùng lại được mã đã dùng. Khóa TOTP mã hoá AES-256-GCM trong DB; 10 mã dự phòng chỉ lưu SHA-256, mỗi mã dùng 1 lần. Đúng mật khẩu chỉ nhận "vé" 5 phút (không phải phiên); sai mã 5 lần hủy vé, sai tính chung bộ khóa IP với mật khẩu |
| Sao lưu | Hằng ngày vào `data/backups` (ngoài git). `pg_dump` nhận mật khẩu qua biến môi trường, không đưa lên dòng lệnh. Dữ liệu nhạy cảm trong bản sao lưu vẫn mã hoá. Chỉ quản trị viên đã đăng nhập tải được, tên file được kiểm tra chặt |
| % hoa hồng | Server bỏ `commissionRate` khỏi mọi dữ liệu gửi cho khách; tiền hoàn do server tính, không tin số trình duyệt gửi |
| Quên mật khẩu | Chỉ nhận email. Token 32 byte ngẫu nhiên, DB chỉ lưu hash SHA-256 (ở hồ sơ khách, nên server khởi động lại link vẫn dùng được). 30 phút, dùng 1 lần, chỉ link mới nhất có hiệu lực, tối đa 3 yêu cầu/giờ. Đổi mật khẩu hoặc đổi email thì link đang chờ hết hiệu lực. Câu trả lời giống nhau dù email có thuộc tài khoản nào hay không |
| SQL injection | Mọi truy vấn dùng tham số (`$1, $2…`) |
| IP thật của khách | Chỉ đọc `X-Forwarded-For` khi `TRUST_PROXY=1` (chống giả IP). Vị trí tra qua ipwho.is, lưu đệm 1 ngày, tắt được ở Cài đặt; chỉ lưu 10 bản ghi/khách |
| Dữ liệu nhạy cảm | `.env` và `data/` nằm trong `.gitignore`; PostgreSQL chỉ mở cổng cho `127.0.0.1` |

## Mô hình hoàn tiền

**Chi trả**: mỗi lần chuyển tiền là một dòng trong `payments`. Số khách còn phải trả = tổng tiền hoàn các đơn **hoàn thành** − tổng các dòng chi trả chưa hủy. Tổng đã trả được phân bổ vào các đơn hoàn thành **cũ nhất trước** để ra trạng thái từng đơn; mỗi lần ghi nhận, hủy, nhập báo cáo đều phân bổ lại.

```
Tiền hoàn hiển thị = floor(giá × %hoa hồng × tỉ lệ hoàn / 100) × 100      (làm tròn xuống 100₫)
Tiền hoàn của đơn   = floor(hoa hồng thực tế × tỉ lệ hoàn / 100) × 100   (chốt lúc nhập báo cáo)
Lợi nhuận           = hoa hồng − tiền hoàn
```

- Mỗi khách có mã `code` (`u` + 10 ký tự hex), gắn vào **Sub ID** của mọi link khách tạo. Báo cáo Shopee trả lại Sub ID → biết đơn của ai.
- Mã không chứa số điện thoại và giữ nguyên khi khách đổi số.

## Nguồn sản phẩm

`provider()` trong `app.js` chọn `lib/shopee.js` khi đã có App ID + Secret và không bật "Dùng dữ liệu giả", ngược lại dùng `lib/mock.js`. Hai module có cùng hàm:

- `searchProducts({ keyword, page, limit, sort })` → `{ items, page, hasNextPage }`
- `generateShortLink({ originUrl, subIds })` → link rút gọn

Shopee API không có kiểu sắp xếp theo % giảm giá: "Ưu đãi nhiều" lấy theo bán chạy rồi sắp lại trong từng trang.

## Hiệu năng

- **Cache tìm kiếm** (`lib/ttlcache.js`): mỗi trang kết quả giữ 5 phút, tối đa `SEARCH_CACHE_MAX` trang (bỏ trang lâu không dùng). Nhiều người tìm cùng từ khóa cùng lúc chỉ gọi Shopee **một lần**. Shopee lỗi thì trả tạm kết quả cũ (tối đa thêm 30 phút). Kết quả được giữ sẵn dạng JSON đã nén gzip. Đổi cấu hình ở trang quản trị thì xóa cache.
- **File tĩnh** (`lib/static.js`): giữ trong bộ nhớ, nén gzip sẵn (trang khách ~110 KB → ~30 KB), có `ETag`: tải lại trang chỉ nhận 304 rỗng. File sửa trên đĩa thì tự đọc lại (so thời gian sửa).
- **JSON API** trên 1 KB được nén gzip.
- **Giới hạn request**: đếm theo cửa sổ 1 phút, mỗi request tốn O(1) (bản cũ lọc lại mọi mốc thời gian của IP nên IP gửi càng nhiều server càng chậm).

### Kết quả chạy thử tải (12/2026)

Máy i5-1135G7 (4 nhân / 8 luồng), một tiến trình Node, PostgreSQL cùng máy, công cụ đo chạy chung máy (`load.cjs`, 10 giây mỗi kịch bản):

| Kịch bản | Kết nối | Trước tối ưu | Sau tối ưu | p95 sau |
|---|---|---|---|---|
| Trang chủ + JS + CSS (gzip) | 50 | – | ~6.000 req/s | 13 ms |
| Tải lại trang (304) | 200 | – | ~7.500 req/s | 36 ms |
| Tìm kiếm (đã cache) | 50 | 2.440 req/s | ~9.000 req/s | 8 ms |
| Tìm kiếm (đã cache) | 200 | 1.225 req/s | ~6.700 req/s | 46 ms |
| Đọc tài khoản | 200 | 826 req/s | ~4.700–6.500 req/s | 61–81 ms |
| Ghi DB (yêu thích) | 100 | 710 req/s | ~4.900–6.300 req/s | 25 ms |
| Đăng nhập (scrypt) | 20 | 40 req/s | 40 req/s | 570 ms |

Số "trước" đo khi giới hạn request còn là bản O(n). Đăng nhập chậm là cố ý: băm mật khẩu scrypt tốn CPU để chống dò mật khẩu (~2.400 lượt đăng nhập/phút vẫn đủ). Với dữ liệu hiện tại (file ~90 KB), chế độ file cũng nhanh tương đương; PostgreSQL cần khi dữ liệu lớn và để an toàn dữ liệu.

Muốn chịu tải hơn nữa: chạy nhiều tiến trình (cần chuyển phiên đăng nhập và cache vào PostgreSQL/Redis vì hiện giữ trong bộ nhớ của một tiến trình) và đặt CDN trước file tĩnh.
