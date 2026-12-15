# Tìm sản phẩm & tạo link affiliate Shopee

Không cần cài thư viện, chỉ cần Node 18+.

```
node server.js
```
Mở http://localhost:3000

## Trang quản trị (`/admin`)
Trang riêng cho chủ web, địa chỉ khác trang mua sắm: http://localhost:3000/admin (đổi đường dẫn bằng `ADMIN_PATH` trong `.env`).
Mọi cấu hình dưới đây **lưu trong DB** (`data/db.json`), không còn để trong `.env`, và áp dụng ngay, không cần khởi động lại:
- **Shopee Affiliate Open API**: App ID, Secret, endpoint, công tắc "Dùng dữ liệu giả". Nút **Kiểm tra kết nối** gọi thử Shopee bằng key đã lưu.
- **Tỉ lệ hoàn tiền** cho người mua (% của hoa hồng, mặc định 50%).
- **Email đặt lại mật khẩu**: Resend API key, địa chỉ gửi, địa chỉ web dùng trong link email.
- Đổi mật khẩu quản trị; xem số người dùng và số link đã tạo.

Lần đầu mở `/admin`: nhập **mã thiết lập** in trong cửa sổ chạy server (8 ký tự, đổi mỗi lần khởi động) rồi đặt mật khẩu
quản trị (ít nhất 8 ký tự). Sau đó chỉ cần mật khẩu. Muốn dùng mã cố định thì đặt `ADMIN_SETUP_CODE` trong `.env`. Tài khoản quản trị tách riêng tài khoản người dùng.

Bảo mật: Secret và API key không bao giờ gửi ngược về trình duyệt (chỉ hiện 4 ký tự cuối); để trống ô = giữ nguyên, bấm "Xóa" để xóa.
Phiên quản trị 12 giờ (cookie HttpOnly, SameSite=Strict); sai mật khẩu 5 lần thì khóa 15 phút theo IP.
Key lưu dạng chữ thường trong `data/db.json`, nên giữ kín thư mục `data/` (đã nằm trong `.gitignore`).
Quên mật khẩu quản trị: dừng server, xóa mục `"admin"` trong `data/db.json`, chạy lại và thiết lập bằng mã mới.

Nếu `.env` cũ còn `SHOPEE_APP_ID`, `SHOPEE_SECRET`, `CASHBACK_SHARE`, `RESEND_API_KEY`, `MAIL_FROM`, `APP_URL`... thì lần chạy
đầu tiên tự chuyển vào DB một lần; sau đó sửa ở trang quản trị.

## Chế độ
- **Dữ liệu giả** (mặc định khi chưa có key): 90 sản phẩm mẫu, link trả về dạng `https://s.shopee.vn/MOCK...` (không dùng được thật).
- **API thật**: nhập App ID và Secret ở trang quản trị. Ảnh, giá, % giảm, lượt bán lấy trực tiếp từ Shopee.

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
  - Gửi thật qua [Resend](https://resend.com) (miễn phí 3.000 email/tháng): nhập Resend API key, địa chỉ gửi
    (trên tên miền đã xác minh ở Resend) và địa chỉ web (vd `https://linkdeal.vn`) ở trang quản trị.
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

## Mô hình hoàn tiền
- App dành cho **người mua**: tìm sản phẩm, tạo link mua hàng, mua qua link để được hoàn tiền.
- Người dùng **không thấy % hoa hồng**, chỉ thấy số tiền được hoàn và giá thực trả sau hoàn.
  Server bỏ `commissionRate` khỏi mọi dữ liệu gửi ra trình duyệt.
- Tiền hoàn = giá × % hoa hồng × tỉ lệ hoàn (mặc định 50% hoa hồng, đổi ở trang quản trị), làm tròn xuống 100₫.
  Ví dụ hoa hồng 5% của đơn 200.000₫ là 10.000₫ → hoàn cho người mua 5.000₫.
- Mỗi tài khoản có một mã riêng (vd `u3fa9c...`) tự gắn vào **Sub ID** của link. Trong báo cáo đơn hàng của
  Shopee Affiliate, cột Sub ID cho biết đơn thuộc tài khoản nào để chuyển tiền hoàn. Mã giữ nguyên khi đổi số.
- Việc đối soát đơn và chuyển tiền hoàn hiện làm thủ công; app chỉ hiện số tiền hoàn **dự kiến**.

## Giao diện & tính năng giữ chân người dùng
- 3 mục: **Khám phá**, **Yêu thích**, **Lịch sử** (thanh trên ở máy tính, thanh dưới ở điện thoại). Có chế độ tối
  theo máy, cài được như app (PWA) qua "Thêm vào màn hình chính".
- **Khám phá**: gợi ý sản phẩm hoàn tiền nhiều ngay khi mở, danh mục nhanh, lịch sử tìm kiếm gần đây, phím `/` để tìm.
  Mỗi thẻ hiện số tiền hoàn, giá sau hoàn, nhãn "Hoàn tiền cao" và "Đã tạo link".
- **Bảng thống kê**: link hôm nay, 7 ngày, tổng, tiền hoàn dự kiến; **chuỗi ngày liên tiếp** 🔥 nhắc quay lại mỗi ngày.
- **Yêu thích** ♥: lưu sản phẩm để mua sau, đồng bộ mọi thiết bị.
- **Tạo link**: popup hiện số tiền hoàn và 3 bước để được hoàn; sau khi tạo có nút "Mua ngay trên Shopee",
  copy link, "Gửi cho bạn bè" và "Copy kèm nội dung".
- **Lịch sử**: nhóm theo ngày, lọc theo tên, copy link, hiện tiền hoàn của từng link.

## Cấu trúc
- `server.js`: server HTTP và API (đăng nhập, tìm kiếm, tạo link, yêu thích, thống kê), cache 5 phút,
  giới hạn 120 request/phút/IP (`RATE_LIMIT_PER_MIN`)
- `lib/settings.js`: cấu hình hệ thống lưu trong DB (Shopee key, email, tỉ lệ hoàn)
- `lib/admin.js`: tài khoản và phiên quản trị
- `admin/`: giao diện trang quản trị (`index.html`, `admin.css`, `admin.js`)
- `lib/mail.js`: gửi email đặt lại mật khẩu (chế độ thử hoặc Resend)
- `lib/shopee.js`: gọi Shopee Affiliate GraphQL, ký request SHA256
- `lib/mock.js`: dữ liệu giả, cùng giao diện hàm
- `lib/auth.js`: đăng ký/đăng nhập/đổi mật khẩu, phiên theo loại thiết bị, reset 04:00, cookie
- `scripts/reset-password.js`: đặt lại mật khẩu khi người dùng quên
- `lib/db.js`: lưu người dùng, phiên, lịch sử link vào `data/db.json` (không đưa lên git)
- `lib/db.js` cũng lưu danh sách yêu thích
- `public/`: giao diện (`index.html`, `style.css`, `app.js`, `icon.svg`, `manifest.webmanifest`)
