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

Khung **Khách cần trả tiền hoàn** cho xem nhanh 8 khách còn phải trả nhiều nhất. Khách đủ mức tối thiểu có nút **Thanh toán**; khách chưa đủ ghi *Chưa đủ mức*. Mở mục **Quản lý hoàn trả** để xem đầy đủ (mục 4).

### Dữ liệu mẫu

Khi chưa có báo cáo thật, nút **Dữ liệu mẫu → Tạo 60 đơn mẫu** sinh đơn giả từ các link khách đã tạo để xem thử trang. **Xóa toàn bộ đơn mẫu** chỉ xóa các đơn này và các lần chi trả mẫu (nhãn "Mẫu" trong lịch sử chi trả), không đụng đến đơn nhập từ Shopee hay lần chi trả thật.

---

## 3. Khách hàng


- Các ô phía trên: tổng khách, khách mới 7 ngày, khách hoạt động 7 ngày, khách đang bị khóa.
- **Tìm kiếm** theo số điện thoại (gõ `0912…` hoặc `912…` đều được), email, mã Sub ID hoặc ghi chú.
- **Lọc**: đang đăng nhập, cần chi trả hoàn, đang bị khóa. **Sắp xếp**: mới tham gia, đăng nhập gần đây, nhiều link, hoa hồng nhiều, cần trả nhiều.
- **Xuất CSV**: tải danh sách đang hiển thị (mở được bằng Excel).

Bấm vào một khách để mở **ngăn chi tiết**:

| Phần | Nội dung |
|---|---|
| Số liệu | Hoa hồng mang lại, **Đã chuyển** (tiền hoàn đã trả khách), **Còn phải trả**. |
| Thông tin | Email, mã Sub ID, ngày tham gia, đăng nhập gần nhất, số link / yêu thích, thiết bị đang đăng nhập. |
| Tài khoản nhận tiền hoàn | Tài khoản do khách tự khai ở màn *Thông tin thanh toán* (ngân hàng / MoMo / ZaloPay, số tài khoản, tên chủ tài khoản) và thời điểm khách cập nhật. Bấm biểu tượng chép cạnh số tài khoản hoặc tên để dán vào ứng dụng ngân hàng. Mỗi lần khách đổi được ghi vào lịch sử truy cập ("Đổi thông tin nhận tiền"). |
| Ghi chú nội bộ | Chỉ quản trị viên thấy. Khách chưa tự khai thì có thể ghi tạm số tài khoản ở đây. |
| Đơn hàng / Link đã tạo / Đã chuyển / Truy cập | Các tab: đơn hàng, link của khách, các lần chuyển tiền hoàn và **lịch sử truy cập**. |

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

## 4. Quản lý hoàn trả

Nơi theo dõi và chuyển tiền hoàn cho khách. Dòng giải thích đầu trang nhắc lại quy tắc: tiền hoàn chỉ **phải trả** khi đơn Shopee đã **hoàn thành**, và được **cộng dồn** đến khi đủ mức tối thiểu (Cài đặt → Hoàn tiền) mới trả. Cách trả: bấm **Thanh toán** → quét mã QR để chuyển → bấm **Ghi nhận**.

### Các con số

| Ô | Ý nghĩa |
|---|---|
| **Cần trả ngay** | Tổng tiền của những khách đã đủ mức tối thiểu: đây là việc bạn cần làm. Số trên menu bên trái cũng là số khách này. |
| **Chưa đủ mức trả** | Khách có tiền hoàn nhưng chưa tới mức tối thiểu. Chưa cần trả, tiền cộng dồn với các đơn sau. |
| **Chờ Shopee duyệt** | Tiền hoàn của đơn chưa hoàn thành. Chưa tính là nợ (đơn có thể bị hủy). |
| **Đã chuyển tháng này** | Tổng đã chuyển trong tháng (theo **ngày chuyển** bạn ghi), kèm tổng đã chuyển từ trước tới nay. |

### Tab "Khách cần trả tiền"

Hàng nút lọc, mỗi nút kèm số khách, bên dưới có một câu giải thích nhóm đang xem:
- **Cần trả ngay** (mặc định): khách đủ mức, có nút **Thanh toán**.
- **Chưa đủ mức**: khách chưa tới mức tối thiểu, ghi rõ còn thiếu bao nhiêu.
- **Đã trả đủ**: khách đã nhận hết tiền hoàn.
- **Tất cả còn nợ**: cả hai nhóm đầu.

Mỗi dòng là một khách:
- **Khách hàng**, kèm "Chờ trả từ" ngày của đơn cũ nhất chưa được trả (hoặc ngày chuyển lần cuối nếu đã trả đủ).
- **Tài khoản nhận tiền**: thông tin khách tự khai (có nút chép). Khách chưa khai thì hiện Ghi chú nội bộ, hoặc nhãn *Khách chưa khai tài khoản*.
- **Còn phải trả**: số tiền cần chuyển; dòng nhỏ bên dưới là **tổng tiền hoàn** và số **đã chuyển** (bấm vào để xem các lần chuyển).
- **Việc cần làm**: nút **Thanh toán** khi khách đủ mức (khách đã được trả một phần thì ghi thêm "trả tiếp phần còn lại"); *Chưa đủ mức · thiếu …* khi chưa tới mức; *Đã trả đủ* hoặc *Trả dư* khi không còn nợ.

**Xuất CSV** để làm danh sách chuyển khoản. Trên điện thoại, mỗi khách hiện thành một thẻ để luôn thấy số tiền và nút Thanh toán.

### Thanh toán cho khách

Bấm **Thanh toán** ở cột Việc cần làm (hoặc ở khung trang Doanh thu). Cần ghi nhận cho khách chưa đủ mức (ví dụ ghi bù lần đã chuyển) thì mở ngăn chi tiết khách và bấm **Thanh toán (còn …)** ở phần Thao tác.

Đầu hộp là 3 ô: **Tổng tiền hoàn**, **Đã chuyển trước đây**, **Còn phải trả**. Sau đó là 2 bước:

**Bước 1: Chuyển tiền cho khách.** Nhập **Số tiền trả lần này** (mặc định là toàn bộ số còn phải trả; bấm *Trả đủ* hoặc *50%*, hoặc gõ số khác). Khung **Chuyển vào tài khoản** hiện ngân hàng, số tài khoản, chủ tài khoản (có nút chép), số tiền và **mã VietQR**. Mở app ngân hàng, quét mã: người nhận, số tiền và nội dung "LinkDeal hoan tien" được điền sẵn. **Luôn kiểm tra tên người nhận app hiện ra khớp tên chủ tài khoản** trước khi xác nhận. Mã vẽ lại theo số tiền đang nhập. Không có mã khi: khách nhận qua ví MoMo (chuyển theo số điện thoại ví), khách gõ tên ngân hàng lạ không tra được mã BIN, hoặc số tiền vượt số còn phải trả. Khách chưa khai tài khoản thì hộp nhắc liên hệ khách trước. Mã được tạo ngay trên máy chủ, không gửi số tài khoản ra dịch vụ ngoài.

**Bước 2: Ghi nhận sau khi đã chuyển xong.**

1. Số tiền đã nhập ở bước 1:
   - Bằng số còn lại: khách chuyển sang nhóm **Đã trả đủ**.
   - Nhỏ hơn: phần còn lại vẫn chờ trả. Nếu phần còn lại dưới mức tối thiểu, hộp báo trước là sẽ trả cùng các đơn sau.
   - Không được lớn hơn số còn phải trả.
2. **Ngày chuyển**: mặc định hôm nay. **Đã chuyển từ trước mà quên ghi nhận** thì chọn đúng ngày đã chuyển (không chọn được ngày tương lai).
3. **Hình thức**: cùng danh sách với màn *Thông tin thanh toán* của khách. Chọn được **Ngân hàng** hoặc **Ví MoMo**, mặc định là phương thức khách đã khai; ZaloPay, ShopeePay, Viettel Money, VietQR, VNPAY-QR hiện mờ "(chưa hỗ trợ)". Các lần chi trả cũ ghi "Tiền mặt"/"Khác" vẫn giữ nhãn trong lịch sử. **Mã giao dịch** và **ghi chú**: không bắt buộc nhưng nên ghi để đối soát.

Dòng dưới cùng của hộp cho biết sau khi ghi nhận khách còn chờ bao nhiêu. Nút xác nhận ghi rõ *Đã chuyển · Ghi nhận trả đủ* hoặc *… trả một phần*: chỉ bấm **sau khi** đã chuyển tiền thật.

Số đã trả được tính vào **các đơn cũ nhất trước**. Vì vậy trong danh sách đơn, mỗi đơn hiện *Đã trả khách*, *Đã trả khách một phần* hoặc chưa trả. Đơn đã được trả (đủ hoặc một phần) giữ nguyên số tiền hoàn đã chốt, kể cả khi bạn đổi tỉ lệ hoàn.

### Tab "Lịch sử đã chuyển"

Mọi lần chuyển tiền: ngày chuyển, khách, số tiền, hình thức, mã giao dịch. Tìm được theo số điện thoại, mã giao dịch hoặc ghi chú.

**Ghi nhầm** (sai số tiền, nhầm khách): bấm **Hủy ghi nhận** ở dòng đó, nhập lý do, bấm **Hủy ghi nhận** (hoặc **Giữ lại** nếu bấm nhầm), rồi ghi nhận lại cho đúng. Việc này chỉ sửa sổ sách, không lấy lại tiền đã chuyển thật. Dòng đã hủy vẫn nằm trong lịch sử (mờ đi, nhãn "Đã hủy") để đối soát nhưng không còn được tính; số còn phải trả của khách tăng lại tương ứng.

> Dữ liệu từ trước khi có sổ chi trả: các đơn đã bấm "Đã chuyển" ở phiên bản cũ được tự chuyển thành dòng chi trả với ghi chú "Ghi nhận trước khi có sổ chi trả".

---

## 5. Cài đặt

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
- Chưa nhập: **chế độ thử**, email không gửi thật; link đặt lại được in ra cửa sổ chạy server. Link chỉ hiện trên màn hình khi bạn mở web **ngay trên máy chạy server** (`localhost`); người truy cập từ máy khác chỉ thấy câu báo chung, không lấy được link. Trước khi mở web cho khách, hãy nhập Resend để khách tự lấy lại mật khẩu được.
- Gửi thật qua [Resend](https://resend.com) (miễn phí 3.000 email/tháng): nhập **Resend API key**, **Địa chỉ gửi** (thuộc tên miền đã xác minh ở Resend) và **Địa chỉ web** (ví dụ `https://linkdeal.vn`, dùng làm link trong email).

### Bảo mật
Đổi mật khẩu quản trị. Đổi xong thì các phiên quản trị khác bị đăng xuất.

---

## 6. Quy trình gợi ý hằng tháng

1. **Hằng tuần**: tải báo cáo đơn hàng từ Shopee Affiliate, nhập vào trang quản trị.
2. **Sau khi Shopee thanh toán hoa hồng** (thường vào tháng sau khi đơn hoàn thành): mở **Quản lý hoàn trả**, chọn nhóm "Cần trả ngay", xuất CSV làm danh sách chuyển khoản. Chuyển xong thì **ghi nhận** từng khách (ghi cả mã giao dịch). Trả chưa hết thì nhập đúng số đã chuyển, phần còn lại tự nằm lại trong danh sách.
3. Xem **Khách mang lại nhiều hoa hồng** để chăm sóc khách tốt; dùng **Thông báo cho người dùng** để báo chương trình khuyến mãi.
4. Sao lưu cơ sở dữ liệu (xem [cai-dat.md](cai-dat.md#sao-lưu-và-khôi-phục)).
