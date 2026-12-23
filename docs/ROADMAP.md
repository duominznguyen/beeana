# Beeana — Lộ trình MVP

> Cập nhật: 2026-12-23 · Đặc tả tính năng: [FEATURES.md](FEATURES.md). Các mã C/G/H/A tham chiếu tới file đó.

## Nguyên tắc

- Mỗi giai đoạn là một **lát cắt dọc chạy được**: gồm API, giao diện, phần admin cần thiết và test, để demo được khi xong.
- Thứ tự đi theo phụ thuộc: tài khoản → listing → tìm kiếm → đặt phòng → nhắn tin → sau chuyến đi → vận hành.
- Logic dính đến tiền (tính giá, hoàn tiền, phí, payout) luôn có unit test đầy đủ.
- Khối lượng ghi tương đối: S = nhỏ, M = vừa, L = lớn.

## Tổng quan

| GĐ | Nội dung | Tính năng | Khối lượng | Trạng thái |
|---|---|---|---|---|
| 0 | Nền móng | — | S | Xong |
| 1 | Tài khoản | C1, C2, C3, A2 cơ bản | M | Xong |
| 2 | Host đăng listing | C5, C8, H1, H2, H3, A3, A8 | L | Xong |
| 3 | Khách tìm và xem | G1, G2, G3, G6 | M | Xong |
| 4 | Đặt phòng & thanh toán giả lập | G4, G5, H4, C4, A5 | L | Xong. Mốc **MVP lõi** |
| 5 | Nhắn tin | G7, H5 | M | Xong |
| 6 | Sau chuyến đi & thu nhập | G8, H6, H7, H8 | M | Xong. Mốc **MVP đầy đủ** |
| 7 | Quản trị & sẵn sàng ra mắt | A1, A4, A6, A7, A9, C7 | M | Xong, chờ review |

Monorepo, Prisma schema và hạ tầng dev đã xong ở bước scaffold, trước GĐ 0.

---

## GĐ 0 — Nền móng (S)

- **API:**
  - Validation chung bằng zod. Schema đặt trong `packages/shared` để form ở web và API dùng chung một bộ.
  - Lỗi trả về theo mã để frontend dịch (C6).
  - Chuyển BigInt sang JSON, phân trang, tài liệu OpenAPI.
- **Module dùng chung:**
  - Upload file lên MinIO bằng presigned URL.
  - Gửi email qua SMTP (Mailpit khi dev), có template.
  - Bộ chạy cron.
- **Web:**
  - Cấu hình i18n (`/vi`).
  - Font hiển thị đủ tiếng Việt, màu thương hiệu.
  - Khung layout (header, footer) và API client.
- **CI:** GitHub Actions chạy lint, check-types và test mỗi khi có PR.

**Xong khi:**
- Trang chủ có header tiếng Việt.
- Upload thử một file lên MinIO được.
- Gửi thử một email thì thấy trong Mailpit.
- CI xanh.

## GĐ 1 — Tài khoản: C1, C2, C3, A2 cơ bản (M)

- Đăng ký, đăng nhập bằng email; đăng nhập Google, gộp tài khoản; phiên đăng nhập lưu ở server (thu hồi được ngay); đăng xuất.
- Xác minh email, quên mật khẩu.
- Hồ sơ người dùng: sửa thông tin, upload avatar.
- Chuyển chế độ khách/host; phân quyền theo role `ADMIN`; lệnh tạo tài khoản admin đầu tiên.
- Khung trang `/admin` và danh sách user (xem, khóa/mở khóa).

**Xong khi:**
- Một người đăng ký, xác minh email, sau đó đăng nhập Google bằng cùng email vẫn vào đúng tài khoản cũ.
- Admin khóa user nào thì user đó bị đăng xuất.

## GĐ 2 — Host đăng listing: C5, C8, H1, H2, H3, A3, A8 (L)

- **Xác minh danh tính:**
  - Luồng 5 bước, chụp selfie bằng camera, ảnh lưu vào bucket riêng tư.
  - Hàng đợi duyệt cho admin; mỗi lần admin xem ảnh đều ghi log.
- **Wizard 10 bước, tự lưu nháp:**
  - Nhập địa chỉ với gợi ý từ Photon (dữ liệu OpenStreetMap).
  - Kéo ghim trên bản đồ MapLibre, Nominatim cập nhật lại phường/xã và tỉnh/thành.
  - Upload và sắp xếp ảnh, chọn tiện nghi.
- **Quản lý listing:** xem trạng thái, sửa, tạm ẩn.
- **Lịch & giá:** chặn ngày, giá theo ngày, số đêm tối thiểu/tối đa.
- **Admin duyệt listing.** Listing chỉ xuất bản khi đã được duyệt **và** host đã xác minh danh tính.

**Xong khi:** host tạo listing từ đầu và gửi duyệt; admin duyệt listing và hồ sơ danh tính theo thứ tự nào cũng được; listing tự chuyển sang `PUBLISHED` khi đủ cả hai điều kiện.

## GĐ 3 — Khách tìm và xem: G1, G2, G3, G6 (M)

- **API tìm kiếm:**
  - Tìm theo khung bản đồ, ngày, số khách, kèm đủ bộ lọc.
  - Loại listing kín lịch hoặc không thỏa số đêm tối thiểu/tối đa.
  - Trả về tổng giá cho cả khoảng ngày.
- **Module tính giá dùng chung:** giá theo đêm, giá riêng từng ngày, chỉ áp dụng mức giảm cao nhất. GĐ 4 dùng lại module này.
- **Trang kết quả và bản đồ (MapLibre + OpenStreetMap):** marker hiện giá, kéo bản đồ thì tải lại kết quả.
- **Trang chi tiết listing:** vị trí gần đúng, lịch trống. Phần đánh giá để trống cho đến GĐ 6.
- **Wishlist** và link chia sẻ.

**Xong khi:**
- Tìm "Đà Lạt", chọn ngày, lọc "Hồ bơi" ra đúng listing với đúng tổng giá.
- Kéo bản đồ thì kết quả đổi theo.

## GĐ 4 — Đặt phòng & thanh toán giả lập: G4, G5, H4, C4, A5 (L)

- **Hai luồng đặt:**
  - Instant Book: giữ lịch 15 phút trong lúc thanh toán.
  - Request to Book: host có 24h để trả lời.
- **`MockPaymentProvider`:** giữ tiền, thu tiền, hủy giữ tiền, hoàn tiền.
- **Chặn khách chưa xác minh** ở bước cuối; sau khi được duyệt có link quay lại trang đặt dở.
- **Cron job:** hủy booking quá hạn thanh toán, quá hạn host trả lời; chuyển `COMPLETED` sau check-out.
- **Trang Chuyến đi:** hủy booking, có xem trước tiền hoàn theo 4 chính sách.
- **Phía host:** chấp nhận, từ chối, hủy booking; thiết lập yêu cầu với khách.
- **Thông báo** trong app và qua email cho các sự kiện đặt phòng.
- **Admin** xem booking và giao dịch.

**Xong khi:**
- Cả hai luồng đặt chạy trọn từ đầu tới cuối.
- Hai người đặt cùng ngày thì chỉ một người thành công.

**Mốc "MVP lõi":** vòng chính của marketplace (đăng → duyệt → tìm → đặt) chạy được, đủ để demo nội bộ.

## GĐ 5 — Nhắn tin: G7, H5 (M)

Làm sau đặt phòng vì tin nhắn hệ thống phải gắn vào các sự kiện booking.

- Mỗi hội thoại gắn với một listing; realtime qua WebSocket; có trạng thái đã đọc.
- Tin nhắn hệ thống tự gửi khi có sự kiện booking.
- Hộp thư host lọc theo trạng thái hoặc listing; thông báo khi có tin mới.
- Ghi nhận thời gian host trả lời, dùng để tính tỷ lệ phản hồi khi xét Superhost. GĐ 5 chỉ ghi nhận; tính và hiển thị tỷ lệ, thời gian phản hồi làm ở GĐ 6 cùng Superhost.

**Xong khi:**
- Khách hỏi trước khi đặt và host trả lời realtime.
- Khi booking được xác nhận, hội thoại có tin nhắn hệ thống.

## GĐ 6 — Sau chuyến đi & thu nhập: G8, H6, H7, H8 (M)

- **Đánh giá hai chiều:**
  - Đánh giá bị ẩn cho đến khi cả hai bên đã viết hoặc hết 14 ngày.
  - Có nhắc viết đánh giá; điểm listing tự cập nhật.
- **Today / Dashboard** của host.
- **Thu nhập:** payout giả lập do cron tạo 24h sau check-in, phương thức nhận tiền, báo cáo doanh thu.
- **Superhost:** cron xét mỗi quý, hiển thị huy hiệu.
- **Tỷ lệ và thời gian phản hồi** của host, tính từ bảng `HostResponse` (ghi nhận từ GĐ 5), hiện ở trang listing và hồ sơ host.

**Xong khi:**
- Sau check-out cả hai bên đánh giá, và hai đánh giá hiện ra cùng lúc.
- Host thấy khoản payout chuyển sang `PAID`.

**Đã chốt khi làm:** đánh giá sửa được cho tới khi công bố; host trả lời công khai một lần dưới bài của khách; payout tới hạn mà host chưa có tài khoản nhận tiền thì giữ lại, thêm tài khoản là chi ngay; tỷ lệ và thời gian phản hồi hiển thị tính trên 30 ngày gần nhất (xét Superhost vẫn dùng 12 tháng).

**Mốc "MVP đầy đủ":** có đủ toàn bộ tính năng phía khách và phía host trong FEATURES.md.

## GĐ 7 — Quản trị & sẵn sàng ra mắt: A1, A4, A6, A7, A9, C7 (M)

- **Admin:** dashboard, giao diện quản lý tiện nghi, giao diện cấu hình hệ thống, xử lý báo cáo vi phạm, xem audit log.
- **Người dùng:** gửi báo cáo vi phạm.
- **Hoàn thiện:** SEO, hiệu năng, accessibility, rate limiting, logging và giám sát.
- **Lên production:** chốt dịch vụ lưu trữ (giữ MinIO hay đổi), dựng hạ tầng production và deploy.

**Xong khi:** admin vận hành được mà không phải đụng vào database, và bản production chạy được.

Tiện nghi và cấu hình hệ thống để giao diện admin đến GĐ 7, vì seed đã nạp sẵn dữ liệu nên các giai đoạn trước vẫn chạy được.

**Đã chốt khi làm:**
- **Lưu trữ:** giữ MinIO tự host (bản Chainguard).
- **Production:** chưa chọn nơi chạy. Đã có image, stack Docker Compose + Caddy và hướng dẫn trong [DEPLOY.md](DEPLOY.md), và cả stack đã chạy thử trên máy dev. Deploy thật làm khi chọn xong máy chủ và tên miền.
- **Quy tắc hủy:** chép vào từng booking lúc đặt, nên admin sửa chính sách chỉ áp cho booking mới.
- **Giám sát:** log JSON và NestJS Observe (chỉ gửi dữ liệu khi có khóa).
- **Quy mô:** chạy một instance API.
- **Báo cáo vi phạm:** xử lý một báo cáo là đóng mọi báo cáo đang mở của cùng đối tượng.
