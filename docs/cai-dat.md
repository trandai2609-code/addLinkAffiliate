# Cài đặt, chạy và triển khai

## Yêu cầu

| Thành phần | Phiên bản |
|---|---|
| Node.js | 18 trở lên (khuyên dùng 22) |
| PostgreSQL | 14 trở lên (khuyên dùng 17) |
| Docker Desktop | Tùy chọn, một cách chạy PostgreSQL trên máy |

> **Chưa có PostgreSQL?** Không đặt `DATABASE_URL` thì app chạy ở **chế độ dự phòng**, lưu tạm vào file `data/db.json`, mọi chức năng vẫn dùng được. Khi cài PostgreSQL xong và đặt `DATABASE_URL`, lần chạy đầu tiên sẽ **tự chuyển toàn bộ dữ liệu** (khách hàng, link, đơn hàng, cài đặt, tài khoản quản trị) từ file sang PostgreSQL. Chế độ dự phòng chỉ nên dùng để chạy thử, không dùng cho web thật.

## Chạy trên máy (Windows / macOS / Linux)

### 1. Lấy mã nguồn và cài thư viện
```bash
git clone https://github.com/trandai2609-code/addLinkAffiliate.git
cd addLinkAffiliate
npm install
```

### 2. Tạo file `.env`
Copy `.env.example` thành `.env` rồi điền:

```ini
# Mật khẩu PostgreSQL (tự đặt, chuỗi ngẫu nhiên dài)
POSTGRES_PASSWORD=doi-thanh-chuoi-ngau-nhien
DATABASE_URL=postgres://linkdeal:doi-thanh-chuoi-ngau-nhien@localhost:5432/linkdeal

# Mã thiết lập trang quản trị lần đầu (xóa sau khi đã đặt mật khẩu quản trị)
ADMIN_SETUP_CODE=ma-bi-mat-cua-ban
```

`.env` đã nằm trong `.gitignore`, không bao giờ đưa lên GitHub.

### 3. Chạy PostgreSQL

**Cách A: cài trực tiếp trên Windows** (không cần Docker)
```powershell
winget install PostgreSQL.PostgreSQL.17
```
Hoặc tải bộ cài tại postgresql.org/download/windows. Khi cài, đặt mật khẩu cho user `postgres`. Sau đó mở **SQL Shell (psql)** (đăng nhập user `postgres`) và tạo database cho app:
```sql
CREATE USER linkdeal WITH PASSWORD 'mat-khau-trong-.env';
CREATE DATABASE linkdeal OWNER linkdeal;
```
PostgreSQL chạy thành dịch vụ Windows, tự bật khi khởi động máy.

**Cách B: Docker**
```bash
docker compose up -d db        # hoặc: npm run db:up
```
- Dùng ảnh chính thức `postgres:17-alpine`, dữ liệu lưu trong volume `pgdata` (không mất khi tắt container).
- Cổng 5432 chỉ mở cho chính máy này (`127.0.0.1`), máy khác trong mạng LAN không kết nối được.

**Cách C: cụm riêng trong `data/pg`** (máy phát triển hiện tại dùng cách này)

Dùng chương trình PostgreSQL đã cài (Cách A) nhưng tạo một cụm dữ liệu riêng cho LinkDeal, do chính user `linkdeal` quản lý. Không cần mật khẩu `postgres`, không cần quyền admin, không cần Docker. Cổng 5433 để không đụng PostgreSQL cài sẵn ở 5432.
```powershell
$bin = 'C:\Program Files\PostgreSQL\17\bin'
# pw.txt chứa đúng giá trị POSTGRES_PASSWORD trong .env; xóa file sau khi chạy
& "$bin\initdb.exe" -D data\pg -U linkdeal --pwfile=pw.txt --auth=scram-sha-256 -E UTF8 --no-locale
Add-Content data\pg\postgresql.conf "listen_addresses = 'localhost'`nport = 5433`ntimezone = 'Asia/Ho_Chi_Minh'"
npm run db:start
& "$bin\createdb.exe" -h localhost -p 5433 -U linkdeal linkdeal
```
Trong `.env`: `POSTGRES_PORT=5433` và `DATABASE_URL=postgres://linkdeal:<POSTGRES_PASSWORD>@localhost:5433/linkdeal`.

- `npm run db:start` / `db:stop` / `db:status`: bật, tắt, xem trạng thái cụm (`scripts/pg.js`).
- **Server tự bật cụm** nếu `DATABASE_URL` trỏ đúng cổng của `data/pg` mà cụm chưa chạy (ví dụ sau khi khởi động lại máy), nên chỉ cần `npm start`.
- Cụm chạy độc lập: tắt server web thì PostgreSQL vẫn chạy; tắt bằng `npm run db:stop`.
- Cụm **không phải dịch vụ Windows**, không tự bật khi mở máy (server sẽ bật giúp khi chạy).
- `data/pg` **chính là database**: không xóa thư mục `data/`. Thư mục này nằm ngoài git.

### 4. Chạy server
```bash
npm start
```
Kết quả:
```
Chạy tại http://localhost:3000  (sản phẩm: DỮ LIỆU GIẢ, email: GIẢ)
Trang quản trị: http://localhost:3000/admin
```
- Bảng dữ liệu được **tự tạo** ở lần chạy đầu.
- Nếu còn file `data/db.json` (phiên bản cũ hoặc chế độ dự phòng), dữ liệu được **tự chuyển** sang PostgreSQL, file cũ đổi tên thành `db.json.migrated`. Dòng `Lưu trữ: PostgreSQL` trong log cho biết app đang dùng PostgreSQL.
- Điện thoại trong cùng mạng Wi-Fi mở `http://<IP-máy-tính>:3000`.

### 5. Thiết lập trang quản trị
Mở `/admin`, nhập `ADMIN_SETUP_CODE`, đặt mật khẩu quản trị. Sau đó vào **Cài đặt** nhập Shopee App ID / Secret, email… Xem [huong-dan-quan-tri.md](huong-dan-quan-tri.md).

## Biến môi trường (`.env`)

Chỉ các thiết lập **máy chủ** nằm trong `.env`. Shopee key, email, tỉ lệ hoàn tiền, thông báo… nằm trong **trang quản trị** (lưu ở PostgreSQL).

| Biến | Mặc định | Ý nghĩa |
|---|---|---|
| `DATABASE_URL` | – | Chuỗi kết nối PostgreSQL. Để trống = chế độ dự phòng (file `data/db.json`) |
| `POSTGRES_PASSWORD` | – | Mật khẩu cho container PostgreSQL (docker compose) |
| `POSTGRES_PORT` | `5432` | Cổng PostgreSQL mở trên máy (docker compose) |
| `PGSSL` | – | `1` = kết nối PostgreSQL qua SSL (database trên cloud) |
| `PORT` | `3000` | Cổng web |
| `ADMIN_PATH` | `admin` | Đường dẫn trang quản trị |
| `ADMIN_SETUP_CODE` | ngẫu nhiên | Mã thiết lập quản trị lần đầu |
| `COOKIE_SECURE` | – | `1` khi chạy HTTPS (cookie chỉ gửi qua HTTPS) |
| `SESSION_RESET_HOUR` | `4` | Giờ mọi phiên khách hết hạn mỗi ngày |
| `SESSION_TZ_OFFSET` | `7` | Múi giờ (giờ Việt Nam) |
| `RATE_LIMIT_PER_MIN` | `120` | Số request API tối đa mỗi phút mỗi IP (file tĩnh không tính) |
| `SEARCH_CACHE_MAX` | `2000` | Số trang kết quả tìm kiếm giữ trong bộ nhớ (mỗi trang ~4 KB) |
| `UV_THREADPOOL_SIZE` | số nhân CPU | Số luồng băm mật khẩu khi nhiều người đăng nhập cùng lúc. Server tự đặt trên Linux; trên Windows phải đặt trước khi chạy `node` mới có tác dụng |
| `TRUST_PROXY` | – | `1` khi chạy sau Nginx/Caddy/Cloudflare: lấy IP thật của khách từ `X-Forwarded-For` / `CF-Connecting-IP` (lịch sử truy cập, giới hạn request). **Sau proxy mà không bật thì mọi khách chung một IP của proxy và cả web chỉ được `RATE_LIMIT_PER_MIN` request/phút.** Không bật khi không có proxy, vì khách có thể tự giả header |
| `DATA_ENCRYPTION_KEY` | tự tạo | Khóa mã hoá số tài khoản khách và khóa Shopee/Resend/mật khẩu SMTP trong DB. Chưa có thì server tạo và ghi vào `.env` lần chạy đầu. **Mất khóa = mất các dữ liệu đó**: sao lưu `.env` riêng, ở nơi khác bản sao database |
| `FORCE_HTTPS` | – | `1` = chuyển `http://` sang `https://` (dùng sau proxy HTTPS, cần `TRUST_PROXY=1`); `/api/health` không bị chuyển |
| `TLS_CERT_FILE`, `TLS_KEY_FILE` | – | Server tự chạy HTTPS bằng chứng chỉ PEM (không cần Caddy/Nginx). Chỉ cho TLS 1.2 trở lên |
| `HTTP_REDIRECT_PORT` | – | Khi tự chạy HTTPS: mở thêm cổng HTTP (vd `80`) chỉ để chuyển hướng sang HTTPS |
| `LOGIN_FAILS_PER_IP` | `20` | Số lần đăng nhập / đăng ký / đặt lại mật khẩu sai tối đa mỗi IP trong 15 phút |
| `DATA_DIR` | `./data` | Thư mục file `db.json` (chế độ dự phòng / chuyển dữ liệu) |
| `BACKUP_DIR` | `./data/backups` | Thư mục chứa bản sao lưu tự động (giờ sao lưu, số bản giữ lại: chỉnh ở trang quản trị → Cài đặt → Sao lưu) |
| `PG_BIN` | tự tìm | Thư mục `bin` của PostgreSQL (chứa `pg_ctl`, `pg_dump`); mặc định tìm trong `C:\Program Files\PostgreSQL\<bản mới nhất>\bin` hoặc PATH |
| `SHOPEE_SYNC_DAYS` | `60` | Mỗi lần tự đồng bộ lấy đơn đặt trong bao nhiêu ngày gần nhất (Shopee chỉ cho xem khoảng 3 tháng). Bật/tắt và chu kỳ: Cài đặt → Shopee API |

## Đưa lên mạng (production)

Gợi ý cho một máy chủ VPS (Ubuntu):

1. Cài Node.js 22, Docker; clone mã nguồn, `npm install --omit=dev`.
2. Tạo `.env` như trên, thêm `COOKIE_SECURE=1` và `TRUST_PROXY=1` (vì có Nginx/Caddy ở phía trước, bước 5).
3. `docker compose up -d db` (hoặc dùng PostgreSQL có sẵn / dịch vụ cloud, đặt `PGSSL=1` nếu cần).
4. Chạy app bằng trình quản lý tiến trình để tự khởi động lại, ví dụ **pm2**:
   ```bash
   npm install -g pm2
   pm2 start server.js --name linkdeal
   pm2 save && pm2 startup
   ```
5. Đặt **Caddy** (hoặc Nginx) phía trước làm HTTPS: mật khẩu khách chỉ được mã hoá trên đường truyền khi web chạy HTTPS. Caddy tự xin và gia hạn chứng chỉ Let's Encrypt; `Caddyfile`:
   ```
   ten-mien.vn {
       reverse_proxy 127.0.0.1:3000
   }
   ```
   Trong `.env` đặt `TRUST_PROXY=1` và `FORCE_HTTPS=1`. Dùng Nginx thì nhớ `proxy_set_header Host $host;` và `proxy_set_header X-Forwarded-Proto $scheme;` (thiếu `Host` thì request đổi dữ liệu bị chặn 403 vì trông như từ trang khác).
   Không dùng proxy: đặt `TLS_CERT_FILE`, `TLS_KEY_FILE`, `PORT=443`, `HTTP_REDIRECT_PORT=80`.
6. Vào trang quản trị → Cài đặt → Email: chọn **Gmail (SMTP)** (địa chỉ Gmail + mật khẩu ứng dụng) hoặc **Resend** (API key + địa chỉ gửi), rồi nhập **Địa chỉ web** (`https://ten-mien.vn`). Máy chủ phải mở được kết nối ra cổng 465 hoặc 587 nếu dùng Gmail.

Lưu ý:
- Chỉ chạy **một** tiến trình app cho một database (app giữ bản làm việc trong bộ nhớ). Không chạy pm2 ở chế độ cluster.
- Tắt server bằng `Ctrl+C` / `pm2 stop`: app ghi nốt dữ liệu còn chờ rồi mới thoát.
- `GET /api/health` trả `200` khi app và PostgreSQL hoạt động, dùng cho công cụ giám sát.

## Sao lưu và khôi phục

### Sao lưu tự động (có sẵn)
Server tự sao lưu mỗi ngày (mặc định sau 3 giờ sáng, giữ 14 bản) vào `data/backups`. Xem, tải về hoặc **Sao lưu ngay** ở trang quản trị → **Cài đặt → Sao lưu**. PostgreSQL dùng `pg_dump` định dạng custom (`linkdeal-YYYYMMDD-HHMMSS.dump`); chế độ file chép `data/db.json` (`.json`).

Khôi phục bản `.dump` (dừng server trước; lệnh xóa dữ liệu hiện có trong database rồi nạp lại từ bản sao lưu):
```powershell
& 'C:\Program Files\PostgreSQL\17\bin\pg_restore.exe' -h localhost -p 5433 -U linkdeal -d linkdeal --clean --if-exists --no-owner "data\backups\linkdeal-20261220-030000.dump"
```
Hỏi mật khẩu thì nhập POSTGRES_PASSWORD trong `.env`. Chế độ file: dừng server, chép bản `.json` đè lên `data/db.json`. Khôi phục xong, dùng **đúng file `.env`** của lúc sao lưu (khóa `DATA_ENCRYPTION_KEY`).

### Sao lưu bằng tay (docker compose)
```bash
# Sao lưu (file .sql)
docker compose exec -T db pg_dump -U linkdeal linkdeal > backup-$(date +%F).sql

# Khôi phục vào database trống (dừng app trước)
docker compose exec -T db psql -U linkdeal linkdeal < backup-2026-12-15.sql
```
Trên Windows PowerShell thay `$(date +%F)` bằng `$(Get-Date -Format yyyy-MM-dd)`.

**Sao lưu cả `.env`** (chứa `DATA_ENCRYPTION_KEY`): khôi phục database mà không có đúng khóa thì không đọc được số tài khoản của khách và khóa Shopee/Resend (server báo lỗi và không khởi động). Cất `.env` ở nơi khác với file sao lưu database, ví dụ trình quản lý mật khẩu.

Với Cách C (cụm `data/pg`, cổng 5433), dùng `pg_dump` / `psql` trong thư mục `bin` của PostgreSQL (hỏi mật khẩu thì nhập POSTGRES_PASSWORD trong `.env`):
```powershell
& 'C:\Program Files\PostgreSQL\17\bin\pg_dump.exe' -h localhost -p 5433 -U linkdeal -f "backup-$(Get-Date -Format yyyy-MM-dd).sql" linkdeal
```

Nên sao lưu hằng ngày và giữ bản sao ở nơi khác (Google Drive, máy khác…).

## Xem dữ liệu trực tiếp
```bash
npm run db:psql
```
```sql
\dt                                   -- danh sách bảng
SELECT phone, email, created_at FROM users ORDER BY created_at DESC LIMIT 10;
SELECT status, count(*), sum(commission) FROM orders GROUP BY status;
```
Không sửa dữ liệu bằng SQL khi app đang chạy (app sẽ ghi đè bằng bản trong bộ nhớ). Dừng app trước khi sửa tay.

## Lỗi thường gặp

| Thông báo | Cách xử lý |
|---|---|
| `⚠ Chưa đặt DATABASE_URL: đang lưu tạm…` | App đang ở chế độ dự phòng. Cài PostgreSQL rồi thêm `DATABASE_URL` vào `.env`. |
| `ECONNREFUSED ... 5432` | PostgreSQL chưa chạy: dịch vụ Windows `postgresql-x64-17` (Services) hoặc `docker compose up -d db`. |
| Docker Desktop báo `integration service is already running` | Thoát Docker Desktop, chạy `wsl --shutdown`, khởi động lại máy nếu vẫn lỗi. Hoặc dùng Cách A (cài trực tiếp). |
| `password authentication failed` | Mật khẩu trong `DATABASE_URL` khác `POSTGRES_PASSWORD` lúc tạo container. Volume giữ mật khẩu cũ: sửa `.env` cho khớp, hoặc `docker compose down -v` (**xóa sạch dữ liệu**) rồi tạo lại. |
| `PostgreSQL: chưa ghi được, sẽ thử lại sau 5 giây` | Mất kết nối database trong lúc chạy. App giữ thay đổi và tự ghi bù khi kết nối lại. |
| Trang quản trị báo "Mã thiết lập không đúng" | Kiểm tra `ADMIN_SETUP_CODE` trong `.env` (không phân biệt hoa thường) và đã khởi động lại server sau khi sửa. |
