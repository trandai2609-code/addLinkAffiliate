# Tìm sản phẩm & tạo link affiliate Shopee

Không cần cài thư viện, chỉ cần Node 18+.

```
node server.js
```
Mở http://localhost:3000

## Chế độ
- **Dữ liệu giả** (mặc định): 90 sản phẩm mẫu, link trả về dạng `https://s.shopee.vn/MOCK...` (không dùng được thật).
- **API thật**: copy `.env.example` thành `.env`, điền `SHOPEE_APP_ID` và `SHOPEE_SECRET`, chạy lại server.
  Khi có key, đối chiếu tên field trong `lib/shopee.js` với tài liệu Open API trong trang affiliate.

## Đăng nhập bằng số điện thoại
- Chỉ cần nhập số điện thoại VN, **không OTP, không mật khẩu**.
- **Mỗi số tối đa 1 điện thoại + 1 máy tính** cùng lúc (phân biệt theo User-Agent của trình duyệt; máy tính bảng tính là
  điện thoại). Đăng nhập trên điện thoại mới thì điện thoại cũ bị đăng xuất, máy tính vẫn giữ (và ngược lại).
- Lưu ý: vì không có OTP, ai biết số điện thoại cũng đăng nhập được và đá chủ số ra.
- Phiên được lưu (cookie HttpOnly) nên tắt mở lại trình duyệt vẫn còn đăng nhập, nhưng **mỗi ngày lúc 04:00 sáng
  (giờ VN) mọi phiên hết hạn**, phải đăng nhập lại. Đổi giờ bằng `SESSION_RESET_HOUR` trong `.env`.
  Nếu đang mở web lúc 04:00, trang tự chuyển về màn đăng nhập và báo lý do.
- Lịch sử link lưu trên server theo từng số (tối đa 1000 link/số), xem và xóa được ở nút "Lịch sử link".

## Cấu trúc
- `server.js`: server HTTP, API `/api/search`, `/api/link`, cache 5 phút, giới hạn 30 request/phút/IP
- `lib/shopee.js`: gọi Shopee Affiliate GraphQL, ký request SHA256
- `lib/mock.js`: dữ liệu giả, cùng giao diện hàm
- `lib/auth.js`: đăng nhập bằng số, phiên theo loại thiết bị, reset 04:00, cookie
- `lib/db.js`: lưu người dùng, phiên, lịch sử link vào `data/db.json` (không đưa lên git)
- `public/`: giao diện (tìm kiếm, lưới sản phẩm, popup xác nhận, lịch sử link)
