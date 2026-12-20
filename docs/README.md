# Tài liệu LinkDeal

LinkDeal là web giúp người mua **tìm sản phẩm Shopee, tạo link mua hàng và được hoàn tiền**. Chủ web nhận hoa hồng từ Shopee Affiliate rồi chia lại một phần cho người mua.

| Tài liệu | Dành cho | Nội dung |
|---|---|---|
| [Cài đặt & triển khai](cai-dat.md) | Người cài đặt | Yêu cầu, chạy trên máy với PostgreSQL (Docker), biến môi trường, đưa lên mạng, sao lưu, lỗi thường gặp |
| [Hướng dẫn quản trị](huong-dan-quan-tri.md) | Chủ web | Trang `/admin`: doanh thu, nhập báo cáo Shopee, chi trả hoàn tiền, quản lý khách hàng, cài đặt |
| [Hướng dẫn người mua](huong-dan-nguoi-dung.md) | Khách hàng | Đăng ký, tìm sản phẩm, tạo link, điều kiện được hoàn tiền |
| [Kiến trúc & mã nguồn](kien-truc.md) | Lập trình viên | Cấu trúc thư mục, lưu trữ PostgreSQL & các bảng, bảo mật, mô hình hoàn tiền |
| [API](api.md) | Lập trình viên | Toàn bộ API khách và API quản trị, định dạng CSV báo cáo |

## Bắt đầu nhanh

```bash
npm install
cp .env.example .env          # điền POSTGRES_PASSWORD, DATABASE_URL, ADMIN_SETUP_CODE
docker compose up -d db       # chạy PostgreSQL
npm start                     # http://localhost:3000  ·  quản trị: http://localhost:3000/admin
```

## Tính năng chính

**Người mua**
- Đăng ký/đăng nhập bằng số điện thoại + mật khẩu, tối đa 4 thiết bị, phiên hết hạn 04:00 mỗi ngày.
- Tìm sản phẩm, sắp xếp theo ưu đãi / hoàn tiền / bán chạy / giá; xem giá gốc, giá giảm, tiền hoàn, giá sau hoàn.
- Tạo link mua hàng (gắn mã khách vào Sub ID), copy / chia sẻ; lịch sử link; yêu thích; thống kê và chuỗi ngày.
- Quên mật khẩu qua email; đổi số điện thoại, email, mật khẩu; quản lý thiết bị.
- Giao diện điện thoại, chế độ tối, cài như ứng dụng (PWA).

**Chủ web (trang quản trị)**
- **Doanh thu**: tự đồng bộ đơn hàng từ Shopee Open API mỗi giờ (hoặc nhập báo cáo CSV), hoa hồng / lợi nhuận / tiền hoàn theo khoảng thời gian, biểu đồ theo ngày, khách mang lại nhiều hoa hồng.
- **Quản lý hoàn trả**: khách còn phải trả (chưa trả / trả một phần), ghi nhận chuyển tiền đủ hoặc một phần, ghi bù lần đã chuyển trước đây (chọn ngày), sổ chi trả có hủy dòng ghi nhầm, xuất CSV, mã VietQR, email báo khách khi được trả tiền.
- **Khách hàng**: tìm kiếm, lọc, sắp xếp, xuất CSV; chi tiết từng khách (đơn, link, thiết bị, ghi chú); khóa/mở khóa, đăng xuất mọi thiết bị, đặt mật khẩu tạm, xóa tài khoản.
- **Cài đặt**: Shopee API key, tỉ lệ hoàn tiền, mức chi trả tối thiểu, email Resend, cho phép đăng ký, số thiết bị tối đa, thông báo cho người dùng, sao lưu tự động mỗi ngày (tải về được), xác thực 2 bước cho quản trị. Lưu trong PostgreSQL, áp dụng ngay.
