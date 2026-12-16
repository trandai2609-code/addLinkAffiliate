# LinkDeal – Mua sắm Shopee được hoàn tiền

Web giúp người mua **tìm sản phẩm Shopee, tạo link mua hàng và được hoàn tiền**. Chủ web nhận hoa hồng Shopee Affiliate, chia lại một phần cho người mua, quản lý mọi thứ ở trang quản trị riêng.

- **Trang mua sắm**: tìm sản phẩm, xem giá gốc / giá giảm / tiền hoàn / giá sau hoàn, tạo link, lịch sử, yêu thích, tài khoản bằng số điện thoại.
- **Trang quản trị** (`/admin`): doanh thu & hoa hồng, nhập báo cáo đơn hàng Shopee, quản lý hoàn trả (trả đủ / một phần, sổ chi trả), quản lý khách hàng, cài đặt (Shopee API, email, tỉ lệ hoàn…).
- **Công nghệ**: Node.js (không framework), PostgreSQL, HTML/CSS/JS thuần (không cần build).

## Chạy nhanh

Cần Node.js 18+ và PostgreSQL 14+ (cài trực tiếp hoặc qua Docker). Chưa có PostgreSQL thì bỏ trống `DATABASE_URL`: app lưu tạm vào file, tự chuyển sang PostgreSQL khi bạn bật sau.

```bash
npm install
cp .env.example .env          # điền POSTGRES_PASSWORD, DATABASE_URL, ADMIN_SETUP_CODE
docker compose up -d db       # chạy PostgreSQL 17
npm start
```

- Trang mua sắm: http://localhost:3000
- Trang quản trị: http://localhost:3000/admin (lần đầu nhập `ADMIN_SETUP_CODE` và đặt mật khẩu)
- Chưa có Shopee API key thì web chạy bằng **dữ liệu giả** (90 sản phẩm mẫu). Nhập key ở trang quản trị → Cài đặt → Shopee API.

## Tài liệu

| | |
|---|---|
| [Cài đặt & triển khai](docs/cai-dat.md) | Biến môi trường, PostgreSQL, đưa lên mạng, sao lưu, lỗi thường gặp |
| [Hướng dẫn quản trị](docs/huong-dan-quan-tri.md) | Doanh thu, nhập báo cáo Shopee, chi trả hoàn tiền, khách hàng, cài đặt |
| [Hướng dẫn người mua](docs/huong-dan-nguoi-dung.md) | Đăng ký, tạo link, điều kiện được hoàn tiền |
| [Kiến trúc & mã nguồn](docs/kien-truc.md) | Cấu trúc thư mục, các bảng PostgreSQL, bảo mật, mô hình hoàn tiền |
| [API](docs/api.md) | API khách và API quản trị |

## Giấy phép

Apache 2.0 – xem [LICENSE](LICENSE).
