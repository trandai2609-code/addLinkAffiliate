# Hướng dẫn sử dụng trang quản trị

Trang quản trị dành riêng cho chủ web, nằm ở địa chỉ khác trang mua sắm:

```
http://<địa-chỉ-server>:3000/admin
```

Đổi đường dẫn bằng biến `ADMIN_PATH` trong `.env` (ví dụ `ADMIN_PATH=quan-tri-bi-mat`).

## 1. Đăng nhập lần đầu

1. Mở `/admin`. Màn **Thiết lập quản trị** hiện ra.
2. Nhập **mã thiết lập**:
   - Nếu `.env` có `ADMIN_SETUP_CODE=...` thì dùng mã đó.
   - Nếu không, server tự tạo mã 8 ký tự và in ra cửa sổ chạy server (đổi mỗi lần khởi động).
3. Đặt **mật khẩu quản trị** (ít nhất 8 ký tự), nhập lại, bấm **Tạo mật khẩu & vào trang quản trị**.

Từ lần sau chỉ cần mật khẩu. Mã thiết lập hết tác dụng khi đã có mật khẩu; bạn nên xóa `ADMIN_SETUP_CODE` khỏi `.env`.

> **Quên mật khẩu quản trị**: dừng server, xóa tài khoản quản trị trong PostgreSQL
> (`DELETE FROM admin_account; DELETE FROM admin_sessions;` trong psql, xem [cai-dat.md](cai-dat.md#xem-dữ-liệu-trực-tiếp))
> rồi khởi động lại và thiết lập bằng mã thiết lập. Dữ liệu khách không bị ảnh hưởng.

Bảo mật: phiên quản trị kéo dài 12 giờ; sai mật khẩu 5 lần thì địa chỉ IP đó bị khóa 15 phút. Tài khoản quản trị tách riêng hoàn toàn với tài khoản khách.

---

## 2. Doanh thu


### Các con số

| Ô | Ý nghĩa |
|---|---|
| **Tổng hoa hồng** | Tiền Shopee trả cho bạn từ các đơn hợp lệ (không tính đơn đã hủy). |
| **Lợi nhuận giữ lại** | Hoa hồng − tiền hoàn cho khách. |
| **Hoàn cho khách** | Phần hoa hồng trả lại cho khách, theo tỉ lệ hoàn **tại thời điểm nhập đơn**. |
| **Doanh số đơn hàng** | Tổng giá trị đơn khách đã mua qua link. |
| **Đơn hoàn thành** | Số đơn đã hoàn thành, kèm số đơn chờ duyệt và đã hủy. |

Chọn khoảng thời gian: **7 ngày, 30 ngày, Tháng này, Tháng trước, Tất cả** (tính theo giờ Việt Nam).

**Biểu đồ "Hoa hồng theo ngày"**: mỗi cột là một ngày, phần dưới (xanh) là lợi nhuận, phần trên (cam) là tiền hoàn cho khách. Rê chuột lên cột để xem số chính xác; bấm **Xem dạng bảng** để xem số liệu dạng bảng.

### Nhập báo cáo đơn hàng từ Shopee

Shopee không gửi đơn hàng về LinkDeal tự động, nên bạn nhập file báo cáo định kỳ (ví dụ mỗi tuần):

1. Vào **affiliate.shopee.vn → Báo cáo → Báo cáo đơn hàng** (Conversion report).
2. Chọn khoảng thời gian, **tải file CSV**.
3. Ở trang quản trị bấm **Nhập báo cáo Shopee** và chọn file vừa tải.

Kết quả hiện ngay: số dòng mới, số dòng cập nhật, số dòng khớp với khách hàng.

- **Nhập lại file nhiều lần cũng không bị trùng.** Đơn đã có sẽ được cập nhật trạng thái (chờ duyệt → hoàn thành / hủy).
- Đơn được gán cho khách nhờ cột **Sub_id1**: mỗi khách có một mã riêng dạng `u3fa9c…`, tự gắn vào mọi link họ tạo.
- Dòng "không khớp" là đơn từ link không tạo qua LinkDeal (ví dụ link bạn tự chia sẻ). Hoa hồng vẫn được tính, nhưng không có ai để hoàn tiền.
- Trạng thái được nhận dạng theo chữ trong cột trạng thái: *Hoàn thành / Completed* → hoàn thành; *Đã hủy / Cancelled* → hủy; còn lại (*Đang chờ, Chưa thanh toán…*) → chờ duyệt.
- File tối đa khoảng 7MB. Báo cáo lớn hơn thì tải theo từng tháng.

### Chi trả tiền hoàn cho khách

Khung **Cần chi trả hoàn tiền** liệt kê khách có đơn **đã hoàn thành** mà chưa được chuyển tiền hoàn.

1. Chuyển khoản cho khách (ngoài hệ thống, ví dụ qua ngân hàng hoặc ví điện tử). Có thể lưu số tài khoản của khách ở phần **Ghi chú nội bộ**.
2. Bấm **Đã chuyển** để ghi nhận. Các đơn đó chuyển sang trạng thái *Đã trả hoàn* và không hiện lại nữa.

Khách chưa đủ **mức tối thiểu để chi trả** (mặc định 50.000₫, đổi ở Cài đặt → Hoàn tiền) vẫn hiện nhưng có ghi chú "chưa đủ mức tối thiểu".

### Dữ liệu mẫu

Khi chưa có báo cáo thật, nút **Dữ liệu mẫu → Tạo 60 đơn mẫu** sinh đơn giả từ các link khách đã tạo để xem thử trang. **Xóa toàn bộ đơn mẫu** chỉ xóa các đơn này, không đụng đến đơn nhập từ Shopee.

---

## 3. Khách hàng


- Các ô phía trên: tổng khách, khách mới 7 ngày, khách hoạt động 7 ngày, khách đang bị khóa.
- **Tìm kiếm** theo số điện thoại (gõ `0912…` hoặc `912…` đều được), email, mã Sub ID hoặc ghi chú.
- **Lọc**: đang đăng nhập, cần chi trả hoàn, đang bị khóa. **Sắp xếp**: mới tham gia, đăng nhập gần đây, nhiều link, hoa hồng nhiều, cần trả nhiều.
- **Xuất CSV**: tải danh sách đang hiển thị (mở được bằng Excel).

Bấm vào một khách để mở **ngăn chi tiết**:

| Phần | Nội dung |
|---|---|
| Số liệu | Hoa hồng mang lại, đã hoàn, cần trả hoàn. |
| Thông tin | Email, mã Sub ID, ngày tham gia, đăng nhập gần nhất, số link / yêu thích, thiết bị đang đăng nhập. |
| Ghi chú nội bộ | Chỉ quản trị viên thấy (ví dụ: số tài khoản nhận hoàn tiền). |
| Đơn hàng / Link đã tạo / Truy cập | Ba tab: đơn hàng, link của khách và **lịch sử truy cập**. |

### Lịch sử truy cập

Mỗi khách lưu **10 lần truy cập gần nhất** (cũ hơn tự xóa). Mỗi dòng gồm:

- **Thời điểm** và **loại**: Đăng ký, Đăng nhập, Đặt lại mật khẩu, Đổi số điện thoại, hoặc **Đổi mạng (IP mới)** khi khách đang đăng nhập mà chuyển sang mạng khác (ví dụ từ Wi-Fi sang 4G).
- **IP** và **vị trí ước tính** (thành phố, tỉnh, quốc gia). Vị trí theo IP chỉ gần đúng, có thể là nơi đặt máy chủ của nhà mạng; IP mạng nội bộ ghi là "Mạng nội bộ".
- **Thiết bị** (ví dụ "iPhone · Safari") và chuỗi trình duyệt đầy đủ (User-Agent).

Danh sách khách hiện IP và vị trí lần gần nhất dưới cột "Đăng nhập gần nhất". Ô tìm kiếm tìm được theo **IP** hoặc **vị trí**, ví dụ để xem những tài khoản nào cùng dùng một IP.

Dùng để phát hiện: một tài khoản đăng nhập từ nhiều nơi lạ, nhiều tài khoản cùng một IP (một người tạo nhiều tài khoản), hoặc để đối chiếu khi khách báo bị mất tài khoản.

**Thao tác:**

- **Đã chuyển …₫**: ghi nhận đã chuyển tiền hoàn (giống nút ở mục Doanh thu).
- **Đăng xuất mọi thiết bị**: khách phải đăng nhập lại; khách thấy thông báo "Phiên đăng nhập đã được quản trị viên kết thúc".
- **Đặt mật khẩu tạm**: dùng khi khách quên mật khẩu mà không có email. Gửi mật khẩu tạm cho khách qua kênh riêng (Zalo, điện thoại) và nhắc khách đổi lại.
- **Khóa / Mở khóa tài khoản**: khách bị khóa bị đăng xuất ngay và không đăng nhập được; lịch sử và tiền hoàn được giữ.
- **Xóa tài khoản**: xóa vĩnh viễn tài khoản, lịch sử link, yêu thích (phải gõ `XOA` để xác nhận). Đơn hàng đã nhập vẫn được giữ để đối soát.

---

## 4. Cài đặt

Mọi cài đặt lưu trong PostgreSQL và **áp dụng ngay**, không cần khởi động lại server.

### Cài đặt chung
- **Cho phép đăng ký tài khoản mới**: tắt thì ẩn tab "Đăng ký" ở trang mua sắm; người đã có tài khoản vẫn đăng nhập bình thường.
- **Số thiết bị đăng nhập cùng lúc** (1–10, mặc định 4): thiết bị vượt số này sẽ đăng xuất thiết bị đăng nhập lâu nhất.
- **Tra vị trí theo IP** (mặc định bật): gửi IP của khách tới dịch vụ miễn phí ipwho.is để ước tính vị trí cho lịch sử truy cập. Tắt thì chỉ lưu IP và thiết bị.
- **Thông báo cho người dùng** (tối đa 300 ký tự): hiện thành dải màu vàng ở đầu trang mua sắm và màn đăng nhập. Để trống để tắt. Khách bấm × thì ẩn, chỉ hiện lại khi bạn đổi nội dung.

### Shopee API
- **App ID** và **Secret** lấy tại affiliate.shopee.vn → Open API (cần được Shopee duyệt).
- Secret không bao giờ hiện lại trên màn hình, chỉ hiện 4 ký tự cuối. Để trống ô = giữ nguyên; bấm **Xóa** để xóa.
- **Kiểm tra kết nối**: gọi thử Shopee bằng key **đã lưu** (lưu trước rồi mới kiểm tra).
- **Dùng dữ liệu giả**: bật để thử giao diện bằng 90 sản phẩm mẫu, kể cả khi đã có key.

### Hoàn tiền
- **Tỉ lệ hoàn** (% của hoa hồng, mặc định 50%). Ví dụ: hoa hồng 30.000₫, tỉ lệ 50% → khách được hoàn 15.000₫.
- **Mức tối thiểu để chi trả** (mặc định 50.000₫).
- Đổi tỉ lệ chỉ ảnh hưởng **đơn nhập sau đó** và số tiền hoàn hiển thị trên sản phẩm; đơn đã nhập giữ nguyên số tiền hoàn cũ.

### Email
Email dùng để gửi link đặt lại mật khẩu khi khách quên.
- Chưa nhập: **chế độ thử**, link đặt lại hiện ngay trên màn hình (chỉ dùng khi thử nghiệm).
- Gửi thật qua [Resend](https://resend.com) (miễn phí 3.000 email/tháng): nhập **Resend API key**, **Địa chỉ gửi** (thuộc tên miền đã xác minh ở Resend) và **Địa chỉ web** (ví dụ `https://linkdeal.vn`, dùng làm link trong email).

### Bảo mật
Đổi mật khẩu quản trị. Đổi xong thì các phiên quản trị khác bị đăng xuất.

---

## 5. Quy trình gợi ý hằng tháng

1. **Hằng tuần**: tải báo cáo đơn hàng từ Shopee Affiliate, nhập vào trang quản trị.
2. **Sau khi Shopee thanh toán hoa hồng** (thường vào tháng sau khi đơn hoàn thành): mở **Doanh thu → Cần chi trả hoàn tiền**, chuyển khoản cho từng khách đủ mức tối thiểu và bấm **Đã chuyển**.
3. Xem **Khách mang lại nhiều hoa hồng** để chăm sóc khách tốt; dùng **Thông báo cho người dùng** để báo chương trình khuyến mãi.
4. Sao lưu cơ sở dữ liệu (xem [cai-dat.md](cai-dat.md#sao-lưu-và-khôi-phục)).
