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

## Cấu trúc
- `server.js`: server HTTP, API `/api/search`, `/api/link`, cache 5 phút, giới hạn 30 request/phút/IP
- `lib/shopee.js`: gọi Shopee Affiliate GraphQL, ký request SHA256
- `lib/mock.js`: dữ liệu giả, cùng giao diện hàm
- `public/`: giao diện (tìm kiếm, lưới sản phẩm, popup xác nhận, lịch sử link)
