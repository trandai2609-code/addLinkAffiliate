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
- **Đổi mật khẩu**: bấm số điện thoại ở góc trên, mở hộp Tài khoản. Đổi xong thì các thiết bị còn lại bị đăng xuất.
  Tài khoản tạo từ trước khi có mật khẩu sẽ thấy "Đặt mật khẩu" (không cần mật khẩu cũ), hoặc vào tab Đăng ký.
- **Email**: bắt buộc khi đăng ký (mỗi email chỉ dùng cho 1 tài khoản).
- **Chỉnh sửa thông tin** (hộp Tài khoản → nút "Chỉnh sửa thông tin"): đổi số điện thoại và email, giống form đăng ký,
  không cần nhập lại mật khẩu. Đổi số thì lịch sử link và yêu thích chuyển sang số mới, các thiết bị khác bị đăng xuất.
- **Đổi mật khẩu**: link "Đổi mật khẩu" trong hộp Tài khoản mở popup riêng.
- **Quên mật khẩu**: bấm "Quên mật khẩu?" ở màn đăng nhập, nhập số điện thoại hoặc email. Link đặt lại gửi qua email,
  hiệu lực 30 phút, dùng 1 lần, tối đa 3 lần yêu cầu/giờ/tài khoản. Đặt xong thì mọi thiết bị khác bị đăng xuất.
  Câu trả lời luôn giống nhau dù số/email có tồn tại hay không (không lộ ai đã đăng ký).
  - Chưa cấu hình email (mặc định): **chế độ thử**, không gửi thật, link hiện ngay trên màn hình và trong log server.
  - Gửi thật qua [Resend](https://resend.com) (miễn phí 3.000 email/tháng): điền `RESEND_API_KEY`, `MAIL_FROM`
    (địa chỉ trên tên miền đã xác minh ở Resend) và `APP_URL` (địa chỉ web, vd `https://linkdeal.vn`) trong `.env`.
- **Quản trị viên đặt lại** (khi người dùng không có email, phải dừng server trước):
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

## Giao diện & tính năng giữ chân người dùng
- 3 mục: **Khám phá**, **Yêu thích**, **Lịch sử** (thanh trên ở máy tính, thanh dưới ở điện thoại). Có chế độ tối
  theo máy, cài được như app (PWA) qua "Thêm vào màn hình chính".
- **Khám phá**: gợi ý sản phẩm hoa hồng cao ngay khi mở, danh mục nhanh, lịch sử tìm kiếm gần đây, phím `/` để tìm.
  Mỗi thẻ hiện % hoa hồng, số tiền ước tính/đơn, nhãn "Hoa hồng cao" và "Đã tạo link".
- **Bảng thống kê**: link hôm nay, 7 ngày, tổng, hoa hồng tiềm năng; **chuỗi ngày liên tiếp** 🔥 nhắc quay lại mỗi ngày.
- **Yêu thích** ♥: lưu sản phẩm để tạo link sau, đồng bộ mọi thiết bị.
- **Tạo link**: Sub ID gợi ý sẵn (facebook, tiktok, zalo + các Sub ID đã dùng), tự copy link, nút "Copy kèm nội dung"
  (tên, giá, % giảm, link, dán là đăng bài được) và "Chia sẻ" (menu chia sẻ của điện thoại).
- **Lịch sử**: nhóm theo ngày, lọc theo tên/Sub ID, copy link hoặc copy kèm nội dung.

## Cấu trúc
- `server.js`: server HTTP và API (đăng nhập, tìm kiếm, tạo link, yêu thích, thống kê), cache 5 phút,
  giới hạn 120 request/phút/IP (`RATE_LIMIT_PER_MIN`)
- `lib/mail.js`: gửi email đặt lại mật khẩu (chế độ thử hoặc Resend)
- `lib/shopee.js`: gọi Shopee Affiliate GraphQL, ký request SHA256
- `lib/mock.js`: dữ liệu giả, cùng giao diện hàm
- `lib/auth.js`: đăng ký/đăng nhập/đổi mật khẩu, phiên theo loại thiết bị, reset 04:00, cookie
- `scripts/reset-password.js`: đặt lại mật khẩu khi người dùng quên
- `lib/db.js`: lưu người dùng, phiên, lịch sử link vào `data/db.json` (không đưa lên git)
- `lib/db.js` cũng lưu danh sách yêu thích
- `public/`: giao diện (`index.html`, `style.css`, `app.js`, `icon.svg`, `manifest.webmanifest`)
