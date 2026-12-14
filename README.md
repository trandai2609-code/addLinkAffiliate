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
- **Đăng ký**: số điện thoại VN + mật khẩu (ít nhất 5 ký tự). **Đăng nhập**: số + mật khẩu. Không dùng OTP.
- Mật khẩu lưu dạng băm scrypt có salt, không lưu mật khẩu gốc.
- Sai mật khẩu 5 lần liên tiếp thì số đó bị khóa đăng nhập 15 phút.
- **Đổi mật khẩu**: bấm số điện thoại ở góc trên, mở hộp Tài khoản. Đổi xong thì thiết bị còn lại bị đăng xuất.
  Tài khoản tạo từ trước khi có mật khẩu sẽ thấy "Đặt mật khẩu" (không cần mật khẩu cũ), hoặc vào tab Đăng ký.
- **Quên mật khẩu** (quản trị viên làm, phải dừng server trước):
  ```
  node scripts/reset-password.js 0912345678             # xóa mật khẩu, người dùng vào "Đăng ký" đặt lại
  node scripts/reset-password.js 0912345678 matkhautam  # đặt mật khẩu tạm
  ```
  Lịch sử link được giữ nguyên.
- **Mỗi tài khoản tối đa 4 thiết bị cùng lúc**, loại nào cũng được (máy tính, điện thoại, máy tính bảng).
  Đăng nhập thiết bị thứ 5 trở đi thì thiết bị đăng nhập lâu nhất bị đăng xuất và được báo lý do. Đổi số lượng bằng
  `MAX_DEVICES` trong `.env`.
- Hộp Tài khoản liệt kê các thiết bị đang đăng nhập (vd "iPhone · Safari", "Windows · Chrome") và cho đăng xuất
  thiết bị kia từ xa. Đổi mật khẩu thì mọi thiết bị khác bị đăng xuất.
- Phiên được lưu (cookie HttpOnly) nên tắt mở lại trình duyệt vẫn còn đăng nhập, nhưng **mỗi ngày lúc 04:00 sáng
  (giờ VN) mọi phiên hết hạn**, phải đăng nhập lại. Đổi giờ bằng `SESSION_RESET_HOUR` trong `.env`.
  Nếu đang mở web lúc 04:00, trang tự chuyển về màn đăng nhập và báo lý do.
- Lịch sử link lưu trên server theo từng số (tối đa 1000 link/số), xem và xóa được ở nút "Lịch sử link".

## Cấu trúc
- `server.js`: server HTTP, API `/api/search`, `/api/link`, cache 5 phút, giới hạn 30 request/phút/IP
- `lib/shopee.js`: gọi Shopee Affiliate GraphQL, ký request SHA256
- `lib/mock.js`: dữ liệu giả, cùng giao diện hàm
- `lib/auth.js`: đăng ký/đăng nhập/đổi mật khẩu, phiên theo loại thiết bị, reset 04:00, cookie
- `scripts/reset-password.js`: đặt lại mật khẩu khi người dùng quên
- `lib/db.js`: lưu người dùng, phiên, lịch sử link vào `data/db.json` (không đưa lên git)
- `public/`: giao diện (tìm kiếm, lưới sản phẩm, popup xác nhận, lịch sử link)
