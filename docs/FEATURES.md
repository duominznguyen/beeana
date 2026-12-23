# Beeana — Đặc tả tính năng

> Cập nhật: 2026-12-17 · Trạng thái: đã chốt phạm vi, chưa bắt đầu code

Beeana là nền tảng cho thuê chỗ ở ngắn hạn theo mô hình Airbnb, gồm 3 vai trò:

- **Khách (Guest):** tìm, đặt chỗ, nhắn tin, đánh giá.
- **Chủ nhà (Host):** đăng và quản lý chỗ ở, đặt phòng, thu nhập.
- **Quản trị (Admin):** vận hành và kiểm duyệt nền tảng.

Một tài khoản dùng được cả hai chế độ Khách và Host. `ADMIN` là role riêng.

**Tech stack:** monorepo pnpm workspaces + Turborepo

| Thư mục | Nội dung |
|---|---|
| `apps/web` | Next.js + shadcn/ui |
| `apps/api` | NestJS + Prisma + PostgreSQL |
| `packages/shared` | type và schema validate dùng chung |

Ảnh lưu trên MinIO.

Mỗi tính năng có mã để tiện trao đổi: **C** = chung, **G** = khách, **H** = host, **A** = admin.

---

## 1. Nền tảng chung

### C1. Đăng ký và đăng nhập
- Email + mật khẩu, Google OAuth, đăng xuất.
- Đăng nhập Google bằng email đã có tài khoản thì gộp vào tài khoản đó (một user có nhiều cách đăng nhập).
- Xác minh email bằng link, hết hạn sau 24h. Chưa xác minh email thì không đặt phòng và không đăng listing được.
- Mật khẩu tối thiểu 8 ký tự.
- Quên mật khẩu: link đặt lại dùng một lần, hết hạn sau 1h. Đặt lại xong thì mọi phiên cũ bị thu hồi.
- Phiên đăng nhập lưu ở server, trình duyệt chỉ giữ mã phiên trong cookie `httpOnly`. Phiên hết hạn sau 30 ngày, hoặc sau 14 ngày không dùng.
- Khóa tài khoản, đặt lại mật khẩu và "Đăng xuất khỏi mọi thiết bị" thu hồi phiên ngay lập tức.
- Môi trường dev bắt email bằng Mailpit, không gửi ra ngoài.

### C2. Hồ sơ người dùng
Avatar, tên, giới thiệu, ngày tham gia, huy hiệu "Đã xác minh danh tính", huy hiệu Superhost (với host), đánh giá đã nhận.
- Với người từng làm host: số chỗ ở đang đón khách, điểm trung bình và số đánh giá từ khách, tỷ lệ và thời gian phản hồi 30 ngày gần nhất, danh sách đánh giá từ khách (kèm lời trả lời).
- Đánh giá host viết về người đó khi làm khách.

### C3. Chuyển chế độ
Chuyển qua lại Khách ↔ Host trên cùng một tài khoản.

### C4. Thông báo
Có thông báo trong app (biểu tượng chuông) và qua email. Gửi khi:
- có booking mới, yêu cầu đặt mới, host trả lời yêu cầu, booking bị hủy;
- có tin nhắn mới. Mỗi hội thoại chỉ có một thông báo (gộp số tin) cho tới khi đọc; email chỉ gửi nếu sau 5 phút vẫn chưa đọc, mỗi chuỗi tin chưa đọc một email;
- có kết quả duyệt listing;
- có kết quả xác minh danh tính. Khi được duyệt, thông báo kèm link quay lại trang đặt phòng đang dở, giữ nguyên listing, ngày và số khách;
- cần nhắc viết đánh giá (lúc chuyến kết thúc, lúc bên kia đã viết, 3 ngày trước hạn), và khi đánh giá về mình được công bố;
- payout đã được chi;
- kết quả xét Superhost thay đổi (được cấp hoặc bị gỡ huy hiệu).

### C5. Upload ảnh
Upload thẳng lên MinIO bằng presigned URL.
- Ảnh listing và avatar: bucket công khai.
- Ảnh giấy tờ tùy thân: bucket riêng tư.

### C6. Đa ngôn ngữ
- Hiện chỉ có tiếng Việt, nhưng sẵn sàng thêm ngôn ngữ khác.
- URL có tiền tố ngôn ngữ (`/vi/...`). Chữ trên giao diện nằm trong file messages, không viết cứng trong component.
- Backend trả về mã lỗi; frontend dịch theo mã.
- Dữ liệu do admin quản lý (ví dụ tiện nghi) lưu tên theo từng ngôn ngữ. Nội dung do người dùng viết thì không dịch.
- Định dạng tiền và ngày theo ngôn ngữ đang dùng.

### C7. Báo cáo vi phạm
Người dùng báo cáo được listing, người dùng khác, đánh giá hoặc tin nhắn, kèm lý do. Báo cáo vào hàng đợi của admin (A7).
- **Nút báo cáo ở:**
  - trang chỗ ở, dưới thẻ đặt phòng;
  - hồ sơ người dùng;
  - menu của từng đánh giá;
  - menu của từng tin nhắn bên kia gửi.

  Không báo cáo được nội dung của chính mình. Chưa đăng nhập thì được mời đăng nhập rồi quay lại.
- **Lý do theo loại đối tượng:**
  - chỗ ở: thông tin sai thực tế, lừa đảo, nội dung không phù hợp, lo ngại an toàn, spam;
  - người dùng: lừa đảo, quấy rối, lo ngại an toàn, spam;
  - đánh giá: nội dung không phù hợp, quấy rối, spam;
  - tin nhắn: quấy rối, lừa đảo, nội dung không phù hợp, spam.

  "Lý do khác" bắt buộc ghi chi tiết (tối đa 1000 ký tự).
- Mỗi người chỉ có một báo cáo đang mở cho mỗi đối tượng, tối đa 10 báo cáo mỗi giờ. Người báo cáo không nhận thông báo về kết quả xử lý.

### C8. Xác minh danh tính (giả lập)
1. Chọn loại giấy tờ: CCCD, hộ chiếu hoặc bằng lái xe.
2. Upload ảnh mặt trước, thêm mặt sau nếu là CCCD hoặc bằng lái.
3. Chụp selfie **trực tiếp bằng camera**, không cho chọn ảnh có sẵn.
4. Xác nhận họ tên đầy đủ và ngày sinh theo giấy tờ.
5. Gửi đi. Hồ sơ chuyển sang `PENDING` và chờ admin duyệt (A8).
6. Kết quả là `VERIFIED`, hoặc `REJECTED` kèm lý do. Bị từ chối thì gửi lại được.

**Khi nào bắt buộc:**
- **Host:** phải `VERIFIED` thì listing đầu tiên mới được xuất bản.
- **Khách:** phải `VERIFIED` thì mới hoàn tất được booking đầu tiên (xem G4).

**Bảo mật:**
- Ảnh giấy tờ chỉ admin xem được, qua link tạm thời.
- Mỗi lần admin xem đều được ghi log.
- Ảnh giấy tờ không bao giờ hiện cho người dùng khác.

---

## 2. Phía khách

### G1. Tìm kiếm & lọc
- Tìm theo địa điểm (gợi ý từ Photon/OpenStreetMap, kèm danh sách điểm đến phổ biến), ngày nhận/trả phòng, số khách.
- Bộ lọc:
  - khoảng giá;
  - loại phòng (nguyên căn / phòng riêng / phòng chung);
  - tiện nghi;
  - số phòng ngủ, giường, phòng tắm;
  - Instant Book;
  - Superhost;
  - chính sách hủy.
- Khi đã chọn ngày: ẩn listing bị kín lịch hoặc không thỏa số đêm tối thiểu/tối đa, và hiện tổng giá cho cả khoảng ngày.

### G2. Bản đồ
- Marker trên bản đồ hiển thị giá.
- Chọn điểm đến thì bản đồ zoom vừa với khu vực đó.
- Kéo hoặc zoom bản đồ thì tải lại kết quả theo khu vực đang hiển thị.
- Ẩn/hiện được bản đồ.

### G3. Trang chi tiết listing
- Gallery ảnh, tiêu đề, mô tả.
- Tiện nghi, chi tiết phòng ngủ và giường.
- Lịch trống, nội quy, giờ check-in/out, chính sách hủy.
- Vị trí **gần đúng** (vòng tròn trên bản đồ). Địa chỉ chính xác chỉ hiện sau khi booking được xác nhận.
- Thẻ thông tin host: Superhost, đã xác minh, tỷ lệ và thời gian phản hồi (30 ngày gần nhất, ẩn khi chưa có lượt nào), nút nhắn tin.
- Đánh giá: điểm tổng và điểm trung bình theo 6 tiêu chí (sạch sẽ, chính xác, giao tiếp, vị trí, nhận phòng, giá trị); danh sách bài đã công bố, mới nhất trước, kèm lời trả lời của host.

### G4. Đặt phòng & thanh toán giả lập
- Bảng giá chi tiết: số đêm × giá, mức giảm được áp dụng, tổng tiền. **Không có phí dịch vụ phía khách.**
- **Instant Book:** "Xác nhận và thanh toán" → trang thanh toán giả lập → booking được xác nhận ngay.
- **Request to Book:** nhập lời nhắn cho host → "Gửi yêu cầu đặt phòng" → trang thanh toán giả lập giữ tiền → host có 24h để chấp nhận (thu tiền) hoặc từ chối (trả lại tiền giữ). Quá hạn thì yêu cầu tự hủy.
- **Chặn khi khách chưa xác minh danh tính:**
  - Nút bước cuối bị khóa: "Xác nhận và thanh toán" với Instant Book, "Gửi yêu cầu đặt phòng" với Request to Book.
  - Chưa gửi hồ sơ: hiện nút "Xác minh danh tính để tiếp tục", dẫn sang luồng C8.
  - Đang chờ duyệt: báo hồ sơ đang được xem xét và **ngày chưa được giữ chỗ**. Khi được duyệt sẽ có thông báo kèm link quay lại (C4).
  - Bị từ chối: hiện lý do và nút gửi lại hồ sơ.
  - Khách chưa xác minh vẫn xem listing, lưu wishlist và nhắn tin hỏi host được.

### G5. Chuyến đi (Trips)
- Các tab: sắp tới / đã qua / đã hủy.
- Chi tiết booking: địa chỉ chính xác, hướng dẫn nhận phòng, liên hệ host.
- Hủy booking, có **xem trước số tiền được hoàn** theo chính sách hủy trước khi xác nhận.

### G6. Wishlist
- Tạo nhiều danh sách; thả tim để lưu listing vào danh sách.
- Chia sẻ danh sách bằng link; người có link xem được mà không cần đăng nhập.

### G7. Nhắn tin
- Mỗi hội thoại gồm khách, host và một listing, dùng chung trước và sau khi đặt.
- Hỏi host trước khi đặt: cần đăng nhập và đã xác minh email. Không nhắn được cho listing của chính mình.
- Chỉ văn bản, tối đa 2000 ký tự, không tự tạo link.
- Realtime qua WebSocket, có trạng thái đã đọc: tin của mình hiện "Đã xem" khi bên kia đã đọc.
- Tin nhắn hệ thống cho 8 sự kiện đặt phòng: gửi yêu cầu, xác nhận (Instant Book), chấp nhận, từ chối, hết hạn, rút yêu cầu, khách hủy, host hủy. Lời nhắn gửi kèm yêu cầu đặt phòng cũng là một tin trong hội thoại.
- Listing bị ẩn sau khi đã có hội thoại thì hai bên vẫn nhắn tiếp được.

### G8. Đánh giá hai chiều
- Sau check-out (khi chuyến chuyển sang "đã hoàn thành"), hai bên có 14 ngày để viết đánh giá. Hạn được chốt lúc chuyến hoàn thành.
- Khách chấm điểm tổng, 6 tiêu chí và viết nhận xét; host chấm điểm tổng và viết nhận xét về khách. Tối đa 1000 ký tự.
- Đánh giá **bị ẩn cho đến khi cả hai bên đã viết hoặc hết hạn**. Trong lúc chờ, mỗi bên chỉ biết bên kia đã viết hay chưa.
- Mỗi bên sửa được bài của mình cho tới khi công bố; công bố rồi thì khóa.
- Bên thứ hai gửi bài thì cả hai bài được công bố cùng lúc; hết hạn thì bài nào đã viết được công bố.
- Nhắc viết đánh giá: lúc chuyến kết thúc, khi bên kia vừa viết ("viết để xem đánh giá về bạn"), và một lần 3 ngày trước hạn cho bên chưa viết.
- Host trả lời công khai được một lần dưới bài của khách, không sửa.
- Điểm listing là trung bình điểm tổng các bài khách viết đã công bố, cập nhật mỗi khi có bài mới được công bố.
- Danh sách chuyến đi có nhãn "Viết đánh giá" cho chuyến còn hạn mà khách chưa viết.

---

## 3. Phía host

### H1. Tạo listing từng bước
Mỗi bước tự lưu nháp để quay lại làm tiếp.

1. Loại chỗ ở (nhà, căn hộ, villa…) và loại phòng (nguyên căn / phòng riêng / phòng chung)
2. Vị trí: gõ địa chỉ có gợi ý → kéo ghim để chỉnh vị trí chính xác → hệ thống cập nhật lại địa chỉ
3. Sức chứa: số khách, phòng ngủ, giường (theo từng phòng), phòng tắm
4. Tiện nghi
5. Ảnh: tối thiểu 5, sắp xếp thứ tự, chọn ảnh bìa
6. Tiêu đề, mô tả
7. Giá mỗi đêm; giảm giá theo tuần, theo tháng, khuyến mãi khai trương
8. Hình thức đặt (Instant Book / Request to Book) và yêu cầu với khách
9. Chính sách hủy, nội quy, giờ check-in/out, hướng dẫn nhận phòng (cách vào nhà, mã cửa, wifi…; chỉ khách có booking đã xác nhận mới thấy)
10. Gửi duyệt (cần email đã xác minh)

Listing chỉ được **xuất bản** khi đủ cả hai điều kiện: **admin đã duyệt** và **host đã xác minh danh tính**.

### H2. Quản lý listing
- Danh sách listing kèm trạng thái (nháp / chờ duyệt / đã duyệt, chờ xác minh danh tính / đã xuất bản / bị từ chối / tạm ẩn / bị admin ẩn).
- Xem lý do bị từ chối, sửa listing, tạm ẩn hoặc mở lại.
- Listing đã duyệt thì sửa xong có hiệu lực ngay, không phải duyệt lại. Listing đang chờ duyệt hoặc bị admin ẩn thì không sửa được.

### H3. Lịch & giá
- Lịch theo tháng: chặn/mở ngày, đặt giá riêng theo ngày hoặc khoảng ngày (ghi đè giá gốc).
- Số đêm tối thiểu/tối đa.
- Host tự đặt giá hoàn toàn (Manual Pricing), không có Smart Pricing.

### H4. Quản lý đặt phòng
- Các tab: chờ duyệt / sắp tới / đang ở / đã qua / đã hủy.
- Chấp nhận hoặc từ chối yêu cầu đặt, có hạn 24h.
- Host hủy booking: khách được hoàn 100%. Việc hủy được tính vào tỷ lệ hủy khi xét Superhost.
- **Yêu cầu với khách:**
  - Mọi khách đều phải xác minh danh tính (C8).
  - Host có thể bật thêm "chỉ cho Instant Book với khách có lịch sử tốt": đã có đánh giá từ host khác và không có đánh giá xấu.
  - Khách chưa đạt điều kiện thì phải gửi yêu cầu đặt.

### H5. Hộp thư
Giao diện phía host của hệ thống nhắn tin (G7), lọc theo trạng thái hoặc theo listing.
- Bộ lọc: tất cả, chưa đọc, và theo giai đoạn của hội thoại.
- Giai đoạn tính theo booking liên quan nhất giữa khách và listing (yêu cầu đang chờ, rồi kỳ ở đã xác nhận còn hiệu lực gần nhất, rồi booking mới nhất): **đang hỏi** (chưa có booking), **chờ duyệt**, **sắp tới**, **đang ở**, **đã qua**, **đã hủy** (bị hủy, từ chối hoặc hết hạn).

### H6. Today / Dashboard
- Việc cần làm: nhắc xác minh email/danh tính, nhắc thêm tài khoản nhận tiền (kèm số tiền đang bị giữ), yêu cầu đặt phòng chờ trả lời.
- Đặt phòng theo ngày (giờ Việt Nam), mỗi tab tối đa 10 mục kèm tổng số: trả phòng hôm nay, đang đón khách, sắp đến (nhận phòng hôm nay hoặc ngày mai), sắp tới (30 ngày tới), khách cần đánh giá (còn hạn, hạn gần nhất trước). Mặc định mở tab đầu tiên có việc.
- Tiến độ Superhost theo số liệu 12 tháng tới hôm nay: từng tiêu chí, số hiện tại, mức cần đạt, ngày xét kế tiếp, kết quả lần xét gần nhất.
- Các chỗ ở của host.

### H7. Thu nhập
- Doanh thu theo năm: tổng đã nhận, sắp nhận, đang giữ; biểu đồ theo tháng (đã nhận và sắp nhận, kèm bảng số); theo listing. Đã nhận tính theo ngày chi, sắp nhận theo ngày dự kiến chi, giờ Việt Nam.
- Khoản sắp nhận và lịch sử payout (giả lập).
- Payout tạo khoảng 24h sau giờ nhận phòng cho booking đã xác nhận/đã ở, hoặc khách hủy mà host vẫn được giữ một phần; chi vào tài khoản mặc định. Chưa có tài khoản thì khoản tới hạn được giữ lại, thêm tài khoản là chi ngay.
- Quản lý phương thức nhận tiền (tài khoản ngân hàng): tối đa 5, một tài khoản mặc định. Giả lập nên chỉ lưu tên ngân hàng, chủ tài khoản và 4 số cuối.

### H8. Superhost
Tự xét lúc 00:00 ngày đầu mỗi quý (giờ Việt Nam), dựa trên dữ liệu 12 tháng trước ngày xét. Tiêu chí:
- điểm trung bình các đánh giá khách viết được công bố trong kỳ ≥ 4.8;
- ít nhất 10 chuyến hoàn tất (theo ngày trả phòng), hoặc ít nhất 3 chuyến với tổng 100 đêm;
- tỷ lệ hủy < 1% (booking host hủy trong kỳ trên booking được xác nhận trong kỳ);
- tỷ lệ phản hồi tin nhắn ≥ 90%. Tính trên tin hỏi đầu tiên của khách trong mỗi hội thoại (đã phản hồi khi host nhắn lại, hoặc trả lời một yêu cầu đặt trong hội thoại đó) và trên mỗi yêu cầu đặt phòng (đã phản hồi khi host chấp nhận hoặc từ chối). "Đã phản hồi" là trả lời trong 24 giờ; bỏ qua lượt chưa quá 24 giờ mà chưa trả lời, và yêu cầu đặt khách tự rút trước khi tròn 24 giờ. Không có lượt nào thì coi như đạt.

Đạt đủ thì được cấp huy hiệu, không đạt thì bị gỡ; host được báo khi trạng thái đổi. Mỗi kỳ chỉ xét một lần. Thời gian phản hồi hiển thị là trung vị, chia 4 mức: trong một giờ, vài giờ (≤ 12 giờ), một ngày, vài ngày.

---

## 4. Admin

### A1. Dashboard
Số user, listing, booking; doanh thu phí theo thời gian.
- **Số liệu:**
  - user: tổng và mới trong 30 ngày;
  - listing: đang hiển thị và chờ duyệt;
  - booking: đã xác nhận, tổng và trong 30 ngày.
- **Việc đang chờ** (listing chờ duyệt, hồ sơ danh tính, báo cáo đang mở) kèm link tới hàng đợi.
- **Doanh thu phí:** tổng phí host của booking đã xác nhận, theo tháng của năm đang chọn, nhóm theo tháng của ngày nhận phòng. Tháng đã tới ngày nhận phòng là "đã thu", còn lại là "dự kiến". Hiện bằng biểu đồ cột chồng kèm bảng số.

### A2. Quản lý user
Tìm kiếm, xem chi tiết, khóa/mở khóa, cấp/thu quyền admin.

### A3. Duyệt listing
Hàng chờ duyệt; duyệt hoặc từ chối kèm lý do; ẩn/khôi phục listing đã xuất bản.

### A4. Quản lý tiện nghi
Thêm/sửa/xóa, icon, tên đa ngôn ngữ, nhóm tiện nghi, thứ tự hiển thị.
- **Thông tin:**
  - key cố định sau khi tạo;
  - tên tiếng Việt bắt buộc, tiếng Anh không bắt buộc;
  - icon chọn trong bộ lucide, có ô tìm và xem trước.
- Sắp xếp nhóm và tiện nghi bằng nút lên/xuống.
- **Ẩn tiện nghi:** không còn ở bước Tiện nghi khi đăng chỗ ở, ở bộ lọc tìm kiếm và trên trang chỗ ở. Listing vẫn giữ lựa chọn, hiện lại thì như cũ.
- **Xóa:** chỉ xóa được tiện nghi chưa listing nào dùng (đang dùng thì gợi ý ẩn), và nhóm đã hết tiện nghi.

### A5. Booking
Xem và lọc booking; chi tiết thanh toán, hoàn tiền và payout.

### A6. Cấu hình hệ thống
% phí host, hạn trả lời yêu cầu đặt, hạn viết đánh giá, quy tắc của 4 chính sách hủy.
- **Giới hạn:**
  - phí host: 0–50%;
  - hạn trả lời: 1–72 giờ;
  - hạn viết đánh giá: 1–60 ngày.
- **Mỗi chính sách hủy có 1–5 mức hoàn tiền,** mốc giảm dần và mức cuối là 0 giờ. Tùy chọn:
  - "trừ đêm đầu";
  - thời gian ân hạn sau khi đặt (như Strict).
- Mỗi lần sửa ghi nhật ký kèm giá trị cũ và mới.
- **Chỉ áp cho booking mới:** phí host, hạn trả lời và quy tắc hủy đã chốt vào booking lúc đặt; hạn viết đánh giá chốt lúc chuyến hoàn thành. Câu chữ về chính sách hủy và hạn trả lời trên web đọc từ cấu hình hiện hành.

### A7. Báo cáo vi phạm
Hàng đợi báo cáo. Các cách xử lý: bỏ qua, ẩn nội dung, khóa user.
- Lọc theo trạng thái (đang mở, đã bỏ qua, đã xử lý) và loại đối tượng.
- **Trang chi tiết:**
  - xem trước nội dung bị báo cáo;
  - chủ nội dung và người báo cáo;
  - các báo cáo khác về cùng đối tượng;
  - lịch sử thao tác.
- Xử lý một báo cáo là đóng mọi báo cáo đang mở của cùng đối tượng. Ẩn nội dung hoặc khóa user bắt buộc ghi lý do.
- **Ẩn nội dung:**
  - listing bị đình chỉ (host nhận thông báo);
  - đánh giá bị ẩn và điểm listing được tính lại; tác giả vẫn thấy bài của mình kèm nhãn "đã bị ẩn";
  - tin nhắn hiện "Tin nhắn đã bị ẩn" với cả hai bên ngay lập tức.

  Báo cáo về người dùng thì chỉ khóa được.
- **Khóa user:** khóa chủ nội dung (host của listing, tác giả đánh giá, người gửi tin, hoặc chính người bị báo cáo) và đăng xuất họ khỏi mọi thiết bị. Chủ nội dung là admin thì không khóa được từ báo cáo.
- Đánh giá và tin nhắn đã ẩn hiện lại được. Listing hiện lại ở trang duyệt listing.

### A8. Xác minh danh tính
Hàng đợi hồ sơ; xem ảnh giấy tờ và selfie cạnh nhau; duyệt hoặc từ chối kèm lý do.

### A9. Nhật ký thao tác
Xem mọi thao tác được ghi lại (admin, hệ thống, người dùng), lọc theo hành động, loại đối tượng, người thực hiện, id đối tượng và khoảng ngày; mở được chi tiết và link tới đối tượng.

---

## 5. Quy tắc nghiệp vụ

### Giá trị mặc định (admin chỉnh được)

| Quy tắc | Giá trị |
|---|---|
| Phí host (thu một phía, chỉ ở host) | 15%, lưu cố định vào từng booking |
| Phí dọn dẹp | Không có |
| Hạn host trả lời Request to Book | 24h, quá hạn tự hủy và trả lại tiền giữ |
| Giữ lịch khi khách đang ở bước thanh toán (Instant Book) | 15 phút, quá hạn thì nhả lịch |
| Hạn viết đánh giá | 14 ngày sau check-out |
| Payout giả lập | khoảng 24h sau check-in |
| Tiêu chí Superhost | điểm ≥ 4.8; ≥ 10 chuyến hoặc ≥ 3 chuyến và 100 đêm; hủy < 1%; phản hồi ≥ 90% |
| Giảm giá theo tuần | từ 7 đêm trở lên |
| Giảm giá theo tháng | từ 28 đêm trở lên |
| Khuyến mãi khai trương | giảm 20% cho 3 booking đầu tiên |
| Tiền tệ | VND, lưu dạng số nguyên, kèm mã tiền tệ |

### Cách tính giá

```
tạm tính        = tổng giá các đêm (giá riêng của ngày nếu có, không thì giá gốc)
giảm giá        = MỨC CAO NHẤT trong các mức đủ điều kiện (tuần / tháng / khai trương), không cộng dồn
khách trả       = tạm tính − giảm giá
phí host        = (khách trả − tiền đã hoàn cho khách) × % phí host, làm tròn
host nhận       = khách trả − tiền đã hoàn cho khách − phí host
```

- Phí host tính trên số tiền khách thực trả sau khi hoàn, nên hoàn 100% thì phí host bằng 0 và host nhận 0 (không bao giờ âm). Phí và số host nhận được tính lại mỗi khi booking bị hủy.

- Giá được tính ở server và lưu cố định vào booking lúc đặt.
- Khuyến mãi khai trương: host bật khi tạo listing. Chỉ đếm booking đã xác nhận; booking bị hủy thì trả lại suất khuyến mãi.

### Chính sách hủy (khách hủy trước check-in)

| Chính sách | Hoàn 100% | Hoàn một phần | Không hoàn |
|---|---|---|---|
| Flexible | hủy ≥ 24h trước check-in | < 24h: hoàn tất cả trừ đêm đầu | — |
| Moderate | hủy ≥ 5 ngày trước | < 5 ngày: hoàn 50% | — |
| Firm | hủy ≥ 30 ngày trước | 7–30 ngày: hoàn 50% | < 7 ngày |
| Strict | hủy trong 48h sau khi đặt và còn ≥ 14 ngày đến check-in | ≥ 7 ngày: hoàn 50% | < 7 ngày |

Bảng trên dựa theo Airbnb và được lưu dạng cấu hình (`cancellation.policies`). Đã đối chiếu ngày 20/12/2026 qua các nguồn bên thứ ba (không tìm được trang chính thức của Airbnb): Airbnb hiện dùng Flexible / Moderate / Limited / Firm, còn Strict chỉ dành cho host được mời. Beeana giữ nguyên bảng 4 chính sách trên cho MVP. Bản MVP chỉ cho hủy trước check-in.

- Quy tắc của chính sách được **chép vào booking lúc đặt**. Admin sửa chính sách (A6) chỉ áp cho booking mới.
- Mốc tính là **giờ nhận phòng** theo múi giờ của listing (giờ check-in sớm nhất host đặt, mặc định 14:00). Mốc "48h sau khi đặt" của Strict tính từ lúc khách hoàn tất bước thanh toán.
- Flexible hủy sát giờ: phần không hoàn của đêm đầu = giá đêm đầu × khách trả / tạm tính, để mức giảm giá được chia đều cho các đêm.

### Các quy tắc khác
- **Chống đặt trùng:**
  - Giữa các booking: exclusion constraint `Booking_no_overlap` trong PostgreSQL. Database không cho hai booking đang giữ lịch (chờ thanh toán, chờ host duyệt, đã xác nhận, đã hoàn thành) của cùng listing chồng ngày. Ngày trả phòng không tính, nên booking nối tiếp vẫn hợp lệ.
  - Giữa booking và ngày host chặn: kiểm tra trong transaction có khóa dòng listing (`SELECT … FOR UPDATE`), áp dụng ở cả luồng đặt phòng lẫn luồng chặn lịch.
- **Xác minh danh tính:** host trước khi listing đầu tiên được xuất bản; khách trước khi hoàn tất booking đầu tiên. Trong lúc chờ duyệt, ngày không được giữ chỗ.
- **Vòng đời listing:** nháp → chờ duyệt → đã duyệt → đã xuất bản, hoặc chờ duyệt → bị từ chối → sửa và gửi lại. Listing dừng ở "đã duyệt" cho tới khi host xác minh danh tính; nếu host đã xác minh sẵn thì duyệt xong là xuất bản luôn. Host có thể tạm ẩn; admin có thể ẩn.

---

## 6. Quyết định kỹ thuật đã chốt

- **Thanh toán:** giả lập qua interface `PaymentProvider` (bản cài đặt `MockPaymentProvider`). Các trạng thái: giữ tiền → thu tiền / hủy giữ tiền → hoàn tiền. Payout do cron job tạo. Sau này thay bằng cổng thật mà không phải sửa logic đặt phòng.
- **Bản đồ & địa chỉ:** dữ liệu OpenStreetMap. Google Maps Platform không mở cho tài khoản thanh toán ở Việt Nam nên không dùng.
  - Bản đồ: MapLibre GL + tile vector OpenFreeMap (style `liberty`). Nhãn ưu tiên `name:vi`, ẩn lớp biên giới tranh chấp, ẩn nhãn gốc trong vùng Hoàng Sa/Trường Sa và thay bằng nhãn "Quần đảo … (Việt Nam)".
  - Gợi ý địa chỉ: Photon. Ghim → địa chỉ: Nominatim reverse. Cả hai gọi qua API (`/geocoding/*`) để cache và giới hạn tốc độ (Nominatim ≤ 1 request/giây).
  - Listing lưu `osmPlaceId` (dạng `N123`, `W456`, `R789`) để tham chiếu về OSM.
  - Tìm theo khung bản đồ lọc trên tọa độ **gần đúng** (`approxLatitude`/`approxLongitude`, có index), để không dò ra vị trí thật bằng cách thu nhỏ khung; chưa cần PostGIS. Response công khai không bao giờ có tọa độ thật, địa chỉ hay `osmPlaceId`; vòng tròn vị trí bán kính 500 m (độ lệch tối đa 400 m) nên luôn chứa điểm thật.
- **Đăng nhập:** `@nestjs/authentication` (phiên lưu ở server, mật khẩu băm bằng scrypt, Google qua OIDC) và `@nestjs/authorization` (mọi route mặc định phải đăng nhập, quyền admin kiểm tra bằng policy). Web gọi API cùng origin qua `/api`, nên cookie phiên là cookie của trang web.
- **Nhắn tin realtime:** WebSocket qua NestJS Gateway.
- **Kiểm duyệt:** admin duyệt tay. Luồng duyệt chừa sẵn một bước kiểm tra tự động để sau này gắn quy tắc hoặc AI.
- **Lưu trữ file:** MinIO qua API S3. Bucket `beeana-public` (ảnh listing, avatar) và `beeana-private` (giấy tờ tùy thân). Môi trường dev dùng image MinIO của Chainguard, vì image chính thức `minio/minio` đã bị gỡ khỏi Docker Hub.
- **Cấu hình hệ thống:** các giá trị mặc định ở mục 5 nằm trong bảng `SystemSetting`, được nạp bằng seed. Seed không ghi đè giá trị admin đã chỉnh (A6) và tiện nghi admin đã sửa (A4).
- **Triển khai:** Docker Compose trên một máy chủ: PostgreSQL, MinIO, API, web (Next.js `standalone`), Caddy (HTTPS tự động, tên miền riêng cho kho ảnh). Chạy một instance API. Hướng dẫn: [DEPLOY.md](DEPLOY.md).
- **Giám sát:** log JSON có request id, `/health` kiểm tra database và kho ảnh, NestJS Observe khi có khóa.

---

## 7. Ngoài phạm vi (chưa làm)

Danh mục (Categories), thanh toán và payout thật, Smart Pricing, đồng bộ iCal, Co-host, Experiences/Services, AirCover, phí dọn dẹp, AI duyệt listing và xác minh danh tính tự động, app mobile, hóa đơn/thuế, hủy sau check-in.
