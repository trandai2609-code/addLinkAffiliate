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

Từ lần sau chỉ cần mật khẩu (và mã 6 số nếu đã bật xác thực 2 bước, xem mục 8 → Bảo mật). Mã thiết lập hết tác dụng khi đã có mật khẩu; bạn nên xóa `ADMIN_SETUP_CODE` khỏi `.env`.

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

### Tự đồng bộ đơn hàng từ Shopee

Khi đã nhập **App ID + Secret** (Cài đặt → Shopee API) và tắt "Dùng dữ liệu giả", LinkDeal tự lấy đơn qua Shopee Open API (báo cáo `conversionReport`):

- Mặc định **mỗi 60 phút** (đổi ở Cài đặt → Shopee API, 15–1440 phút). Mỗi lần lấy đơn đặt trong **60 ngày gần nhất**, nên đơn cũ cũng được cập nhật trạng thái (chờ duyệt → hoàn thành / hủy).
- Bấm **Đồng bộ Shopee** ở đầu trang Doanh thu để lấy ngay. Hai lần đồng bộ phải cách nhau ít nhất 1 phút (Shopee yêu cầu giãn cách).
- Dòng dưới tiêu đề trang cho biết lần đồng bộ cuối: bao nhiêu đơn mới, bao nhiêu cập nhật, bao nhiêu không khớp khách, và lỗi nếu có.
- Đơn bị Shopee đánh dấu gian lận (`FRAUD`) được tính là **đã hủy** (không hoàn tiền).
- Đồng bộ và nhập CSV dùng chung mã dòng, nên làm cả hai cũng **không bị trùng**.
- Tên trường lấy theo tài liệu Open API; khi có key thật, bấm **Đồng bộ Shopee** một lần và xem dòng trạng thái. Nếu Shopee báo lỗi (ví dụ tên trường đổi), lỗi hiện nguyên văn ở đó, và bạn vẫn nhập CSV được như cũ.

### Nhập báo cáo đơn hàng bằng file CSV

Dùng khi chưa có Open API key, hoặc muốn nhập đơn cũ hơn 60 ngày:

1. Vào **affiliate.shopee.vn → Báo cáo → Báo cáo đơn hàng** (Conversion report).
2. Chọn khoảng thời gian, **tải file CSV**.
3. Ở trang quản trị bấm **Nhập file CSV** và chọn file vừa tải.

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

Bấm vào một khách để mở **trang chi tiết khách** (trang riêng, địa chỉ `#customer/84…` nên lưu dấu trang hoặc gửi link được). Bấm **Quay lại** hoặc nút Back của trình duyệt để về đúng trang trước (danh sách khách giữ nguyên bộ lọc và vị trí cuộn; mở từ Doanh thu / Quản lý hoàn trả thì về lại đó). Trang gồm:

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

Bấm **Thanh toán** ở cột Việc cần làm (hoặc ở khung trang Doanh thu). Cần ghi nhận cho khách chưa đủ mức (ví dụ ghi bù lần đã chuyển) thì mở trang chi tiết khách và bấm **Thanh toán (còn …)** ở phần Thao tác.

Đầu hộp là 3 ô: **Tổng tiền hoàn**, **Đã chuyển trước đây**, **Còn phải trả**. Sau đó là 2 bước:

**Bước 1: Chuyển tiền cho khách.** Nhập **Số tiền trả lần này** (mặc định là toàn bộ số còn phải trả; bấm *Trả đủ* hoặc *50%*, hoặc gõ số khác). Khung **Chuyển vào tài khoản** hiện ngân hàng, số tài khoản, chủ tài khoản (có nút chép), số tiền và **mã VietQR**. Mở app ngân hàng, quét mã: người nhận, số tiền và nội dung được điền sẵn. Mỗi lần mở hộp Thanh toán, hệ thống cấp một **mã lệnh** 15 số: 6 số ngày cấp (yyMMdd, ví dụ `261221` = 21/12/2026) + 9 số ngẫu nhiên, không trùng trong ngày. Nội dung chuyển khoản là `LinkDeal hoan tien` + **5 số cuối mã lệnh** (ví dụ `LinkDeal hoan tien 40978`), nên khi đối soát sao kê bạn tìm lại đúng lần chi trả. Mã lệnh được lưu cùng lần ghi nhận, hiện trong Lịch sử đã chuyển, file CSV và email báo khách; ô tìm kiếm sổ chi trả nhận cả mã lệnh. Một mã lệnh chỉ ghi nhận được một lần (chống bấm ghi nhận hai lần). **Luôn kiểm tra tên người nhận app hiện ra khớp tên chủ tài khoản** trước khi xác nhận. Mã vẽ lại theo số tiền đang nhập. Khách nhận qua **ví MoMo**: khung **Chuyển vào ví MoMo** hiện số ví, tên và **mã QR MoMo** kèm số tiền; mở app MoMo → Quét mã (nếu MoMo không điền sẵn số tiền thì nhập đúng số hiện trong hộp). Không có mã khi: khách gõ tên ngân hàng lạ không tra được mã BIN, hoặc số tiền vượt số còn phải trả. Khách chưa khai tài khoản thì hộp nhắc liên hệ khách trước. Mã được tạo ngay trên máy chủ, không gửi số tài khoản ra dịch vụ ngoài.

**Bước 2: Chuyển xong thì bấm nút để ghi nhận.** Bước này tự lấy thông tin ở trên và hiện thành một dòng, ví dụ *Ghi nhận 100.000₫ · Ngân hàng Techcombank 1903… · hôm nay*. Thường chỉ cần bấm **Đã chuyển · Ghi nhận…**, không phải nhập gì thêm. Bấm **Sửa ngày / hình thức / mã GD** khi cần đổi (phần này tự mở nếu khách chưa khai phương thức nhận tiền, hoặc ngày không hợp lệ).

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

## 5. Mã khuyến mãi

Nhập các mã giảm giá Shopee tốt để khách dùng. Khách xem ở mục **Mã khuyến mãi** của trang mua sắm (cần đăng nhập), bấm **Copy mã** hoặc **Dùng ngay**.

- **Thêm mã**: nhập mã, loại ưu đãi (giảm tiền, giảm %, miễn phí vận chuyển, hoàn xu), mức giảm, giảm tối đa, đơn tối thiểu và **ngày áp dụng** (mặc định hôm nay). Có thể thêm số lượt dùng, phạm vi áp dụng, ghi chú và link Shopee (chỉ nhận link của Shopee).
- **Ngày áp dụng**: mã đi theo ngày như Shopee, dùng được từ 0h đến hết 24h ngày đó (giờ Việt Nam). Thêm mã lúc 15h thì mã còn dùng được 9 giờ. Chọn ngày sau để đặt trước (tối đa 60 ngày); cùng một mã có thể đăng cho nhiều ngày khác nhau.
- **Số lượt dùng** (để trống = không giới hạn): mỗi khách lấy mã tính 1 lượt, lấy lại không tính thêm. Mã có giới hạn thì khách phải bấm **Lấy mã** mới thấy mã; đủ số lượt thì mã báo **Hết lượt**, chỉ khách đã lấy còn xem được. Mã hết lượt không bị xóa cho đến khi hết hạn; muốn mở thêm thì tăng số lượt. Cột **Lượt dùng** hiện số khách đã lấy mã. Đây là lượt lấy mã trên LinkDeal, không phải lượt dùng thật trên Shopee (Shopee không cung cấp).
- **Nổi bật**: đưa mã lên đầu danh sách. Các mã còn lại xếp theo mã sắp hết hạn trước.
- **Ẩn / Hiện**: tạm ngưng một mã mà không xóa.
- **Tự xóa khi hết ngày**: đúng 24h, khách không thấy mã nữa ngay lập tức; trong vòng khoảng 30 giây mã bị **xóa hẳn khỏi cơ sở dữ liệu**. Server đang tắt lúc đó thì mã bị xóa khi bật lại. Muốn dùng tiếp hôm sau thì thêm mã cho ngày mới.
- Hệ thống không tự lấy mã từ Shopee và không kiểm tra mã còn lượt dùng hay không: bạn nhập và kiểm tra trên Shopee.

## 6. Nhiệm vụ

Mỗi nhiệm vụ là một kịch bản AI làm theo từng bước, có dữ liệu được xem, việc được đề xuất, lịch chạy, AI và **model riêng**. Cần kết nối ít nhất một AI ở trang BOT.

| Nhiệm vụ có sẵn | Làm gì | Lịch gợi ý | Có thể đề xuất |
|---|---|---|---|
| Bảo vệ dữ liệu | Kiểm tra sao lưu, kết nối Shopee, email; xếp việc gấp | 7:00 mỗi ngày | Sao lưu, đồng bộ đơn |
| Báo cáo kinh doanh | So sánh 7 ngày qua với tuần trước, gợi ý việc hôm nay | 8:00 mỗi ngày | – |
| Chăm sóc mã khuyến mãi | Ẩn mã hết lượt, chọn mã nổi bật | 9:00 mỗi ngày | Nổi bật, ẩn/hiện mã |
| Nhắc trả tiền hoàn | Bao nhiêu khách chờ, chờ bao lâu, soạn tin nhắn mẫu | 10:00 mỗi ngày | – |
| Đối soát đơn hàng | Đơn không khớp khách, chờ duyệt lâu, tỉ lệ hủy | 11:00 mỗi ngày | Đồng bộ đơn |
| Thông báo cho khách | Xem lại và viết thông báo đầu trang | 9:00 thứ hai | Đăng thông báo |
| Giữ chân khách hàng | Chọn nhóm khách nên chăm sóc, soạn tin nhắn | 9:00 thứ ba | – |
| Viết bài quảng bá | Bài Facebook và bài ngắn cho Zalo | 10:00 thứ năm | – |

- Lịch của nhiệm vụ có sẵn đều **tắt** lúc đầu. Bấm **Chạy ngay** để thử, ưng ý thì bật **Chạy theo lịch**.
- **Chọn model**: mở nhiệm vụ, chọn Kết nối AI rồi chọn Model, bấm Lưu cài đặt. "Tự chọn" dùng AI đang bật đầu tiên và tự chuyển AI khi lỗi; đã chọn AI cụ thể thì không tự chuyển. AI đã chọn bị tắt hoặc xóa thì nhiệm vụ quay về "Tự chọn".
- **Sửa kịch bản**: mỗi dòng là một bước (tối đa 10). Nhiệm vụ có sẵn có nút **Về kịch bản gốc**. **Tạo nhiệm vụ** để viết kịch bản riêng (tối đa 30 nhiệm vụ).
- Việc AI đề xuất vẫn theo quyền ở BOT → Điều hành, có hạn mức và hoàn tác. Nhiệm vụ không gửi tin nhắn cho khách và không chuyển tiền.
- Server phải đang bật. Nếu tắt đúng lúc tới giờ thì khi bật lại sẽ chạy bù một lần.

## 7. BOT

Kết nối nhiều AI (Claude, Grok, ChatGPT, Gemini), giao việc cho chúng, hoặc để BOT tự điều hành app theo quyền bạn đặt. Trang có 5 mục: **Điều hành**, **Giao việc**, **Kết nối AI**, **Claude MCP**, **Nhật ký AI**.

### Tự điều hành
Bật công tắc **Tự điều hành** (cần ít nhất một AI đang bật). BOT kiểm tra app theo chu kỳ bạn chọn (1–24 giờ), nhận xét tình hình và đề xuất việc nên làm. **Kiểm tra ngay** để chạy tức thì.

Mỗi việc có 3 mức quyền: **Tắt**, **Hỏi trước** (chờ bạn duyệt), **Tự làm**.

| Việc | Mặc định |
|---|---|
| Sao lưu dữ liệu, đồng bộ đơn Shopee | Tự làm |
| Đánh dấu mã nổi bật, ẩn/hiện mã, thêm mã (chỉ mã có trong lệnh của bạn), đăng thông báo | Hỏi trước |

- Khi tắt tự điều hành, mọi việc đều chờ duyệt, kể cả việc để "Tự làm".
- Có hạn mức số việc tự làm mỗi ngày; vượt thì chuyển sang chờ duyệt.
- Thông báo để "Tự làm": tối đa 1 lần/ngày; có link, số tiền, số điện thoại hoặc % thì vẫn phải duyệt.
- **Hoàn tác** được với thông báo và mã khuyến mãi, ở mục "BOT đã làm gì". Đề xuất không duyệt sau 2 ngày thì tự bỏ.
- BOT không bao giờ: chuyển tiền hay ghi nhận thanh toán, sửa/khóa tài khoản khách, đổi tỉ lệ hoàn tiền, xem/đổi mật khẩu và API key, xóa dữ liệu.
- **Ra lệnh cho BOT**: gõ điều bạn muốn, ví dụ "Ẩn các mã đã hết lượt". BOT làm hoặc chờ duyệt theo quyền ở trên.
- **Tình trạng app** là kiểm tra cố định của hệ thống, không cần AI và không tốn phí.

### Thêm AI
1. Bấm **Thêm AI**, chọn hãng, bấm link dưới ô API key để tạo key ở trang của hãng (cần tài khoản API có nạp tiền; gói trò chuyện hằng tháng thường không gồm API).
2. Dán key, bấm **Tải danh sách model** (cũng là bước kiểm tra key), chọn model rồi **Lưu kết nối**.
3. Bấm **Kiểm tra** ở danh sách để AI trả lời thử.

Thêm được tối đa 20 kết nối, kể cả nhiều key của cùng một hãng. Key được mã hóa trong cơ sở dữ liệu, màn hình chỉ hiện 4 ký tự cuối.

### Giao việc
- **Báo cáo kinh doanh**: đọc số liệu tổng 7 và 30 ngày qua, viết nhận xét và gợi ý việc nên làm.
- **Đọc mã khuyến mãi từ văn bản**: dán bài đăng có mã, AI tách từng mã; bạn bỏ chọn mã không cần rồi bấm lưu. Mã không có trong văn bản gốc bị loại tự động, nhưng mức giảm và điều kiện thì bạn nên đối chiếu lại.
- **Viết thông báo cho khách**: xem lại rồi bấm **Đăng lên trang mua sắm**.
- **Soạn trả lời khách**: dán câu hỏi, AI soạn theo quy định hoàn tiền đang cài đặt; bạn đọc lại rồi tự gửi.
- **Yêu cầu tự do**: việc bất kỳ.

**AI thực hiện = Tự chọn**: dùng AI đang bật được thêm trước; nếu lỗi (hết tiền, quá tải…) thì tự chuyển sang AI kế tiếp.

### Claude MCP
Hỏi số liệu và giao việc cho app ngay trong app Claude trên máy này. Dùng gói Claude của bạn, không cần API key.

1. Mở **BOT → Claude MCP**, bấm **Tạo mã kết nối** rồi copy mã.
2. Chạy lệnh hiện ở bước 2 trong PowerShell, dán mã khi được hỏi. Lệnh kiểm tra mã rồi ghi vào cấu hình của Claude, giữ nguyên các mục khác và lưu bản cũ thành `.bak-linkdeal`.
3. Thoát hẳn Claude (cả ở khay hệ thống) rồi mở lại. Hỏi thử: "Tình hình LinkDeal hôm nay thế nào?", "Chạy nhiệm vụ Báo cáo kinh doanh".

- Claude xem được số liệu tổng, mã khuyến mãi, kịch bản nhiệm vụ. Với quyền **Xem và đề xuất**, Claude lưu được kết quả nhiệm vụ và đề xuất việc; việc đó vẫn theo quyền và hạn mức ở mục Điều hành.
- Claude không chuyển tiền, không xem thông tin riêng của khách, không tự duyệt đề xuất, không xóa dữ liệu.
- Chỉ dùng được trên máy đang chạy app, khi app đang bật. Chưa dùng được với Claude trên web hay điện thoại.
- Mã nằm trong file cấu hình Claude trên máy bạn. Lộ mã hoặc đổi máy thì bấm **Ngắt kết nối**. Gỡ khỏi Claude: `node scripts/connect-claude.js --remove`.
- Dùng Claude Code bản dòng lệnh: `claude mcp add --env LINKDEAL_TOKEN=<mã> --transport stdio --scope user linkdeal -- node <thư mục app>/scripts/mcp.js`.

### Lưu ý
- Ở mục Giao việc, AI chỉ soạn nội dung, bạn bấm mới đăng/lưu. Chỉ mục Điều hành mới có việc BOT tự làm.
- Báo cáo và kiểm tra app chỉ gửi số liệu tổng, thông báo đang hiện và danh sách mã khuyến mãi, không gửi thông tin khách. Nội dung bạn tự dán thì được gửi nguyên văn cho hãng AI, nên đừng dán thông tin riêng của khách.
- Mỗi lần chạy tính phí theo giá của hãng. Nên đặt mức chi tối đa ở trang của hãng.
- AI có thể sai, hãy đọc lại trước khi dùng.

## 8. Cài đặt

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
- **Dùng dữ liệu giả**: bật để thử giao diện bằng 90 sản phẩm mẫu, kể cả khi đã có key. Đang bật thì không tự đồng bộ đơn.
- **Tự đồng bộ đơn hàng từ Shopee** và **Đồng bộ mỗi (phút)**: xem mục 2 → Tự đồng bộ đơn hàng.

### Hoàn tiền
- **Tỉ lệ hoàn** (% của hoa hồng, mặc định 50%). Ví dụ: hoa hồng 30.000₫, tỉ lệ 50% → khách được hoàn 15.000₫.
- **Mức tối thiểu để chi trả** (mặc định 50.000₫).
- Đổi tỉ lệ chỉ ảnh hưởng **đơn nhập sau đó** và số tiền hoàn hiển thị trên sản phẩm; đơn đã nhập giữ nguyên số tiền hoàn cũ.

### Email
Email dùng để gửi link đặt lại mật khẩu khi khách quên, và thư báo khách khi được trả tiền hoàn.
- Chưa nhập: **chế độ thử**, email không gửi thật; link đặt lại được in ra cửa sổ chạy server. Link chỉ hiện trên màn hình khi bạn mở web **ngay trên máy chạy server** (`localhost`); người truy cập từ máy khác chỉ thấy câu báo chung, không lấy được link. Trước khi mở web cho khách, hãy cấu hình gửi thật để khách tự lấy lại mật khẩu được.
- Ô **Cách gửi** chọn một trong hai: **Gmail (SMTP)** hoặc **Resend**. Chỉ cách đang chọn được dùng; cấu hình của cách kia vẫn được giữ.
- **Gmail (SMTP)**: gửi bằng chính hộp Gmail của bạn, tới bất kỳ ai, không cần tên miền.
  1. Bật **Xác minh 2 bước** cho tài khoản Google.
  2. Mở `myaccount.google.com/apppasswords`, đặt tên (ví dụ `LinkDeal`) và bấm Tạo; Google hiện **Mật khẩu ứng dụng** 16 ký tự (chép cả dấu cách cũng được).
  3. Ở trang quản trị nhập **Địa chỉ Gmail** và **Mật khẩu ứng dụng**. Máy chủ SMTP `smtp.gmail.com`, cổng `465` (SSL) đã điền sẵn; mạng chặn cổng 465 thì đổi sang `587` (STARTTLS). **Địa chỉ gửi** để trống (dùng chính Gmail) hoặc thêm tên hiển thị: `LinkDeal <ban@gmail.com>`.
  4. Lưu ý: dùng mật khẩu ứng dụng, **không** dùng mật khẩu Gmail; Gmail giới hạn khoảng 500 thư/ngày; mật khẩu ứng dụng được mã hoá trong database, trang chỉ hiện 4 ký tự cuối. Đổi mật khẩu Google thì mật khẩu ứng dụng bị hủy, phải tạo lại. Máy chủ SMTP khác (Zoho, mail hosting…) cũng dùng được: nhập máy chủ, cổng, tài khoản và mật khẩu của dịch vụ đó.
- **Resend** ([resend.com](https://resend.com), miễn phí 3.000 email/tháng): nhập **Resend API key**, **Địa chỉ gửi** (thuộc tên miền đã xác minh ở Resend) và **Địa chỉ web** (ví dụ `https://linkdeal.vn`, dùng làm link trong email).
- **Với Resend, địa chỉ gửi không dùng được Gmail/Yahoo/Outlook…**: Resend chỉ gửi từ tên miền bạn sở hữu và đã xác minh (resend.com/domains); trang quản trị từ chối lưu các địa chỉ đó. Để thử ngay khi chưa có tên miền: `onboarding@resend.dev` (chỉ gửi tới email đăng ký tài khoản Resend).
- **Gửi thư thử**: nhập email ở ô *Gửi thư thử tới*, bấm **Gửi thử** (dùng cấu hình đã lưu). Lỗi thì hiện lý do cụ thể (Gmail từ chối mật khẩu, không kết nối được cổng SMTP, key Resend sai, tên miền chưa xác minh…). Lỗi khi gửi thư báo trả tiền cũng hiện lý do trong thông báo sau khi ghi nhận.
- **Email báo khách khi được trả tiền hoàn** (mặc định bật): bấm "Đã chuyển · Ghi nhận…" trong hộp Thanh toán xong, khách có email nhận thư "Bạn vừa nhận X₫ tiền hoàn" gồm số tiền, ngày chuyển, tài khoản nhận (chỉ hiện 4 số cuối), mã giao dịch và số tiền còn chờ. Trong hộp Thanh toán có ô **Gửi email báo cho khách** để bỏ chọn từng lần; khách chưa có email thì ô này mờ đi. Gửi lỗi thì lần ghi nhận vẫn được lưu, trang báo đỏ để bạn biết.

### Sao lưu
LinkDeal tự sao lưu toàn bộ dữ liệu **mỗi ngày một lần** (khách, đơn, lịch sử chi trả, cài đặt):
- **Sao lưu sau (giờ)**: mặc định 3 giờ sáng (giờ Việt Nam). Máy tắt lúc đó thì sao lưu ngay khi bật lại trong ngày.
- **Giữ lại**: mặc định 14 bản mới nhất, bản cũ hơn tự xóa.
- **Sao lưu ngay**: tạo một bản ngay lập tức (nên bấm trước khi làm việc lớn như xóa dữ liệu mẫu, nâng cấp).
- Danh sách các bản có nút **Tải về**. File nằm trong `data/backups` trên máy chủ (PostgreSQL: file `.dump`; chế độ file: `.json`). Hãy tải về và cất thêm một nơi khác (ổ ngoài, Google Drive) **kèm file `.env`**: thiếu `.env` thì không đọc được số tài khoản của khách trong bản sao lưu.
- Cách khôi phục: [cai-dat.md → Sao lưu và khôi phục](cai-dat.md#sao-lưu-và-khôi-phục).

### Bảo mật
**Mật khẩu quản trị**: đổi xong thì các phiên quản trị khác bị đăng xuất.

**Xác thực 2 bước** (nên bật): đăng nhập cần thêm mã 6 số trong app trên điện thoại, nên lộ mật khẩu cũng không vào được trang quản trị.
1. Cài **Google Authenticator** hoặc **Microsoft Authenticator** trên điện thoại.
2. Bấm **Bật xác thực 2 bước**, quét mã QR bằng app (hoặc gõ khóa thiết lập hiện dưới mã).
3. Nhập mã 6 số app đang hiện, bấm **Xác nhận & bật**.
4. Màn hình hiện **10 mã dự phòng** (dạng `ABCD-EFGH`), **chỉ hiện một lần**: bấm Chép hoặc Tải file .txt và cất nơi an toàn, không lưu chung với mật khẩu.

Từ đó mỗi lần đăng nhập: nhập mật khẩu → nhập mã 6 số. Mất điện thoại thì nhập một mã dự phòng thay cho mã 6 số (mỗi mã dùng 1 lần). Đăng nhập xong vào lại đây bấm **Tạo mã mới** để có bộ mã dự phòng mới (bộ cũ hết hiệu lực), hoặc tắt rồi bật lại với điện thoại mới.

Bật xong, các phiên quản trị khác bị đăng xuất. Tắt cần nhập mật khẩu và mã. Nhập sai mã 5 lần thì phải nhập lại mật khẩu; sai nhiều lần thì IP bị khóa 15 phút như khi sai mật khẩu.

> **Mất cả điện thoại lẫn mã dự phòng**: trên máy chủ, dừng server rồi chạy `npm run admin:2fa-off`. Lệnh tắt xác thực 2 bước (mật khẩu giữ nguyên) và đăng xuất mọi phiên. Lệnh chỉ chạy được trên máy chủ (cần `.env` và quyền vào database), nên người ngoài không dùng được.

---

## 9. Quy trình gợi ý hằng tháng

1. **Hằng tuần**: xem dòng "Lần cuối" ở trang Doanh thu để chắc đồng bộ Shopee vẫn chạy (chưa có Open API key thì tải báo cáo CSV từ Shopee Affiliate và nhập vào).
2. **Sau khi Shopee thanh toán hoa hồng** (thường vào tháng sau khi đơn hoàn thành): mở **Quản lý hoàn trả**, chọn nhóm "Cần trả ngay", xuất CSV làm danh sách chuyển khoản. Chuyển xong thì **ghi nhận** từng khách (ghi cả mã giao dịch). Trả chưa hết thì nhập đúng số đã chuyển, phần còn lại tự nằm lại trong danh sách.
3. Xem **Khách mang lại nhiều hoa hồng** để chăm sóc khách tốt; dùng **Thông báo cho người dùng** để báo chương trình khuyến mãi.
4. **Hằng tháng**: vào Cài đặt → Sao lưu, tải bản mới nhất về cất ở nơi khác cùng file `.env`.
