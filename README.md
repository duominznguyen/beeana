# Beeana

Nền tảng cho thuê chỗ ở ngắn hạn theo mô hình Airbnb, gồm 3 phía: khách, chủ nhà (host) và admin.
Đặc tả tính năng: [docs/FEATURES.md](docs/FEATURES.md). Lộ trình: [docs/ROADMAP.md](docs/ROADMAP.md).

## Cấu trúc

Monorepo dùng pnpm workspaces + Turborepo:

| Thư mục | Nội dung |
|---|---|
| `apps/web` | Frontend: Next.js 16 (App Router) + shadcn/ui + Tailwind CSS 4 |
| `apps/api` | Backend: NestJS 12 + Prisma 7 + PostgreSQL |
| `packages/shared` | Type và hằng số dùng chung cho web và api |
| `docker-compose.yml` | Hạ tầng dev: PostgreSQL, MinIO (S3), Mailpit |
| `deploy/` | Stack production: Docker Compose (PostgreSQL, MinIO, API, web, Caddy). Xem [docs/DEPLOY.md](docs/DEPLOY.md) |

## Yêu cầu

- Node.js 24 (xem `.nvmrc`)
- pnpm 12
- Docker

## Chạy lần đầu

```bash
pnpm install
pnpm infra:up                               # PostgreSQL, MinIO, Mailpit
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env.local
pnpm --filter @beeana/api db:migrate        # tạo bảng
pnpm --filter @beeana/api db:seed           # cấu hình hệ thống + tiện nghi
pnpm --filter @beeana/api admin:create --email you@example.com --first-name An --last-name "Nguyễn"
pnpm dev                                    # chạy web + api + shared ở chế độ watch
```

`admin:create` tạo tài khoản admin đầu tiên (email đã xác minh) và in mật khẩu ngẫu nhiên ra một lần; đặt sẵn biến `ADMIN_PASSWORD` nếu muốn tự chọn mật khẩu. Email đã có tài khoản thì chỉ được nâng lên admin.

### Dữ liệu demo (tùy chọn)

Để thử tìm kiếm, bản đồ, trang chi tiết và wishlist mà không phải tự đăng listing:

```bash
pnpm --filter @beeana/api db:seed:demo            # tạo (hoặc tạo lại) dữ liệu demo
pnpm --filter @beeana/api db:seed:demo --remove   # gỡ hết dữ liệu demo
```

Lệnh tạo vài host và khách demo (email `@demo.beeana.local`, không có mật khẩu nên không đăng nhập được) và khoảng 16 listing đã xuất bản ở Đà Lạt, Hội An, Hà Nội, TP.HCM, Nha Trang, Sa Pa, kèm giá cuối tuần, ngày bị chặn và giảm giá tuần/tháng. Mỗi listing có 3–6 chuyến đã hoàn tất trong 12 tháng qua, với đánh giá hai chiều đã công bố (vài bài có lời trả lời của host), payout đã chi và một tin hỏi host đã trả lời, nên trang chỗ ở, hồ sơ và tỷ lệ phản hồi có sẵn dữ liệu. Ảnh là hình vẽ tự sinh, upload lên MinIO. Cần chạy `db:seed` trước; chạy lại thì dữ liệu demo cũ (kể cả mọi booking trên listing demo) bị thay bằng bộ mới. Không chạy được khi `NODE_ENV=production`.

Host demo "Minh" được gắn sẵn huy hiệu Chủ nhà siêu cấp; lần xét đầu quý tiếp theo sẽ giữ hoặc gỡ huy hiệu theo số liệu thật của host này.

### Đăng nhập Google (tùy chọn)

Chưa cấu hình thì web ẩn nút "Tiếp tục với Google", mọi thứ khác vẫn chạy. Để bật:

1. Google Cloud Console → APIs & Services → Credentials → tạo OAuth client ID loại **Web application**.
2. Authorized redirect URI: `http://localhost:3100/api/auth/oidc/google/callback` (khi deploy: `<WEB_ORIGIN>/api/auth/oidc/google/callback`).
3. Điền `GOOGLE_CLIENT_ID` và `GOOGLE_CLIENT_SECRET` trong `apps/api/.env` rồi chạy lại API.

### Bản đồ (OpenStreetMap)

Bước "Vị trí" khi đăng chỗ ở, trang tìm kiếm và trang chi tiết dùng bản đồ OpenStreetMap, không cần API key:

- **Bản đồ:** MapLibre GL với tile vector của [OpenFreeMap](https://openfreemap.org). Nhãn hiển thị tên tiếng Việt khi OSM có, đường biên giới đang tranh chấp bị ẩn; ở Hoàng Sa và Trường Sa, nhãn gốc của OSM (có tên theo cách gọi nước khác) được thay bằng "Quần đảo Hoàng Sa/Trường Sa (Việt Nam)". Đổi nguồn tile bằng `NEXT_PUBLIC_MAP_STYLE_URL` trong `apps/web/.env.local`.
- **Gợi ý địa chỉ:** [Photon](https://photon.komoot.io), gọi qua API (`GET /geocoding/search`, công khai để khách chưa đăng nhập cũng tìm được). Ô tìm điểm đến hiện sẵn các điểm đến phổ biến, nên vẫn dùng được khi Photon lỗi.
- **Ghim → địa chỉ:** [Nominatim](https://nominatim.org), gọi qua API (`GET /geocoding/reverse`).

API cache kết quả (gợi ý 1 ngày, reverse 7 ngày) và giới hạn tốc độ: Nominatim tối đa 1 request/giây theo [chính sách sử dụng](https://operations.osmfoundation.org/policies/nominatim/), Photon 5 request/giây. Khi dịch vụ bận hoặc lỗi, host vẫn nhập địa chỉ và tọa độ bằng tay.

Các server công cộng này hợp với dev và lượng truy cập nhỏ. Khi chạy thật nên tự host Photon/Nominatim (hoặc dùng nhà cung cấp trả phí) rồi đổi `GEOCODING_PHOTON_URL`, `GEOCODING_NOMINATIM_URL` trong `apps/api/.env`, và đặt `GEOCODING_USER_AGENT` có thông tin liên hệ. Bản đồ phải giữ dòng ghi công "© OpenStreetMap contributors".

### Đặt phòng và thanh toán giả lập

Chưa nối cổng thanh toán thật, không có tiền thật nào được chuyển. Khi khách bấm nút cuối ở trang đặt phòng, API tạo booking `AWAITING_PAYMENT` (giữ lịch 15 phút) rồi chuyển khách tới trang cổng giả lập `/payments/mock/<paymentId>`, không có ô nhập số thẻ, chỉ có ba nút:

- **Thanh toán thành công:** Instant Book thì thu tiền và xác nhận ngay. Request to Book thì chỉ giữ tiền và gửi yêu cầu tới host; host có 24 giờ để chấp nhận (thu tiền) hoặc từ chối (nhả khoản giữ).
- **Mô phỏng thất bại:** booking vẫn giữ lịch, khách thử lại được cho tới khi hết hạn.
- **Hủy:** booking hết hạn ngay, lịch được nhả.

Khách cần email đã xác minh và danh tính đã được duyệt mới đặt được. Mọi lệnh gửi tới cổng (giữ, thu, nhả, hoàn tiền) đi qua interface `PaymentProvider` (`apps/api/src/payments/`); hiện chỉ có `MockPaymentProvider`. Thời hạn giữ lịch, thời hạn host trả lời, phí host và bảng chính sách hủy đọc từ bảng `SystemSetting` (`booking.*`, `cancellation.policies`), giá trị mặc định nằm ở `apps/api/src/settings/setting-defaults.ts`. Admin sửa phí host, hạn trả lời, hạn viết đánh giá và 4 chính sách hủy ở `/admin/settings`. Quy tắc hủy được chép vào booking lúc đặt (`Booking.cancellationRule`), nên sửa chính sách không làm đổi số tiền hoàn của booking cũ. Câu chữ chính sách hủy trên web dựng từ quy tắc (`apps/web/src/lib/cancellation/describe.ts`), không viết cứng.

### Đánh giá

Khi chuyến đi chuyển sang `COMPLETED`, booking được đặt hạn viết đánh giá `reviewDeadlineAt` (`review.windowDays`, mặc định 14 ngày, cố định lúc hoàn tất) và cả hai bên nhận lời nhắc. Khách chấm điểm tổng, 6 tiêu chí và viết nhận xét (`PUT /trips/:id/review`); host chấm điểm tổng và nhận xét về khách (`PUT /host/reservations/:id/review`).

- **Ẩn tới khi công bố:** mỗi bên sửa được bài của mình cho tới khi công bố, chỉ biết bên kia "đã viết". Bên thứ hai gửi bài thì cả hai bài được công bố ngay trong cùng transaction; hết hạn thì cron công bố bài nào có. Công bố rồi thì không sửa được (`REVIEW_ALREADY_PUBLISHED`).
- **Nhắc:** lúc chuyến hoàn tất, lúc bên kia viết lần đầu, và một lần 3 ngày trước hạn cho bên chưa viết.
- **Điểm listing** (`ratingAvg`, `reviewCount`) tính lại từ các bài khách viết đã công bố mỗi khi có bài mới được công bố; điểm 6 tiêu chí tính lúc xem. Host trả lời công khai được một lần dưới mỗi bài của khách (`POST /host/reviews/:id/response`), không sửa.
- Trang chỗ ở và hồ sơ chỉ đọc bài đã công bố và không bị admin ẩn (`PUBLIC_REVIEW_WHERE`; `GET /listings/:id/reviews`, `GET /users/:id/reviews?about=host|guest`).

### Thu nhập và payout giả lập

Không có tiền thật nào được chuyển. `payout.delayHoursAfterCheckIn` giờ (mặc định 24) sau giờ nhận phòng, cron tạo một `Payout` `SCHEDULED` cho booking đã xác nhận, đã ở, hoặc khách hủy mà host vẫn được giữ một phần (số tiền là `hostPayout` đã chốt, vì sau giờ nhận phòng không hủy được nữa). Khoản tới hạn được chi (`PAID`) vào tài khoản nhận tiền mặc định của host, kèm thông báo và email; tên ngân hàng và 4 số cuối được chụp lại vào payout để lịch sử còn nguyên khi tài khoản bị xóa.

- **Chưa có tài khoản nhận tiền:** khoản tới hạn được giữ ở `SCHEDULED`; trang Thu nhập và trang Hôm nay nhắc host. Thêm tài khoản đầu tiên thì các khoản đang giữ được chi ngay.
- **Tài khoản nhận tiền** (`/host/payout-methods`): chỉ lưu tên ngân hàng, chủ tài khoản và 4 số cuối; tối đa 5; tài khoản đầu tiên là mặc định; xóa tài khoản mặc định thì tài khoản mới nhất còn lại thành mặc định.
- **Báo cáo** (`GET /host/earnings?year=`): đã nhận nhóm theo ngày chi, sắp nhận theo ngày dự kiến chi, cùng theo giờ Việt Nam; kèm theo listing, các khoản sắp nhận và lịch sử chi (`GET /host/payouts`).

### Chủ nhà siêu cấp và tỷ lệ phản hồi

- **Tỷ lệ và thời gian phản hồi** tính từ bảng `HostResponse` (ghi từ GĐ 5): chỉ tính lượt đã ngã ngũ (host đã trả lời, hoặc đã quá 24 giờ), bỏ yêu cầu đặt mà khách rút trước khi tròn 24 giờ; "đã phản hồi" là trả lời trong 24 giờ; thời gian là trung vị, chia 4 mức (trong một giờ, vài giờ, một ngày, vài ngày). Trang chỗ ở và hồ sơ hiện số liệu 30 ngày gần nhất, không có lượt nào thì ẩn.
- **Xét Chủ nhà siêu cấp** lúc 00:00 ngày đầu mỗi quý (giờ Việt Nam) trên 12 tháng trước đó, với tiêu chí `superhost.criteria`: điểm trung bình bài khách viết được công bố trong kỳ, số chuyến hoàn tất (theo ngày trả phòng) và số đêm, tỷ lệ host hủy trên số booking được xác nhận trong kỳ, tỷ lệ phản hồi (không có lượt nào thì coi như đạt). Mỗi kỳ ghi một `SuperhostEvaluation` cho mỗi host (unique `[hostId, periodEnd]`, chạy lại không ghi trùng), cập nhật huy hiệu và báo host khi trạng thái đổi. Trang Hôm nay hiện tiến độ theo số liệu 12 tháng tới hôm nay (`GET /host/superhost`).
- **Chạy tay:** `pnpm --filter @beeana/api build` rồi `pnpm --filter @beeana/api superhost:evaluate [--date=2027-01-01] [--host=<user id>]`. Script chạy trên bản build (không dùng `tsx`) vì DI của Nest cần decorator metadata mà `tsx` không sinh.

### Việc định kỳ (cron)

API chạy cron ngay trong tiến trình (`@nestjs/schedule`, các file `*.jobs.ts` trong `apps/api/src`):

- **Mỗi phút:** hết hạn booking chưa thanh toán đã quá hạn giữ lịch, và yêu cầu đặt phòng host chưa trả lời quá 24 giờ (nhả khoản giữ, báo cho cả hai bên).
- **Mỗi phút:** gửi email tin nhắn đã tới hạn mà người nhận vẫn chưa đọc (xem [Nhắn tin và realtime](#nhắn-tin-và-realtime)).
- **Mỗi giờ:** chuyển đặt phòng đã qua giờ trả phòng sang `COMPLETED` (đặt hạn đánh giá, nhắc hai bên viết đánh giá).
- **Mỗi giờ:** công bố đánh giá của các chuyến đã hết hạn viết, và nhắc lần cuối 3 ngày trước hạn (xem [Đánh giá](#đánh-giá)).
- **Mỗi 10 phút:** lên lịch và chi payout tới hạn (xem [Thu nhập và payout giả lập](#thu-nhập-và-payout-giả-lập)).
- **00:00 ngày đầu mỗi quý** (giờ Việt Nam): xét Chủ nhà siêu cấp.

Mỗi job chọn dòng bằng `FOR UPDATE SKIP LOCKED`, nên chạy nhiều instance API cũng không xử lý trùng. Tắt bằng `CRON_ENABLED=false` trong `apps/api/.env`; test e2e tắt sẵn và gọi thẳng các hàm của job.

### Thông báo

Sự kiện đặt phòng (đặt mới, yêu cầu mới, chấp nhận, từ chối, hết hạn, hủy), kết quả xác minh danh tính, kết quả duyệt listing, nhắc viết đánh giá, đánh giá được công bố, payout đã chi và kết quả xét Chủ nhà siêu cấp tạo thông báo trong app (chuông ở header, trang `/notifications`) kèm email. Thông báo được ghi trong cùng transaction với thay đổi trạng thái; email gửi sau khi commit, gửi lỗi thì chỉ ghi log, không làm hỏng thao tác. Web dựng câu chữ và đường dẫn từ `type` + `data` (namespace `Notifications`), nên đổi lời văn không cần sửa dữ liệu đã lưu. Chuông cập nhật realtime (sự kiện `notifications.changed`), và vẫn tải lại số chưa đọc mỗi 5 phút, khi tab được focus và khi kết nối lại, phòng khi realtime không tới.

### Nhắn tin và realtime

Mỗi hội thoại gồm một khách, một host và một listing, dùng chung trước và sau khi đặt (`/messages` của khách, `/host/inbox` của host). Khách cần đăng nhập và đã xác minh email mới mở được hội thoại mới; tin nhắn chỉ là văn bản, tối đa 2000 ký tự, không tự tạo link. Tám sự kiện đặt phòng (gửi yêu cầu, xác nhận, chấp nhận, từ chối, hết hạn, rút yêu cầu, khách hủy, host hủy) được ghi thành tin nhắn hệ thống trong cùng transaction với thay đổi trạng thái; web dựng câu theo người xem từ `data` của tin. Lời nhắn khách gửi kèm yêu cầu đặt phòng cũng thành một tin trong hội thoại.

- **Realtime:** socket.io gắn vào API ở đường dẫn `/socket.io` (`apps/api/src/realtime/`). Trình duyệt kết nối `/api/socket.io` trên chính trang web, đi qua rewrite `/api` như mọi request khác (Next 16 chuyển tiếp cả WebSocket, cả `next dev` lẫn `next start`). Bắt tay được xác thực bằng cookie phiên; origin lạ thì cookie bị bỏ qua và kết nối bị từ chối. Socket chỉ nhận sự kiện (`message.created`, `conversation.read`, `notifications.changed`), mọi thao tác ghi đi qua REST. Đăng xuất, đăng xuất mọi thiết bị, đặt lại mật khẩu và khóa tài khoản ngắt socket ngay.
- **Khi mất kết nối:** client tự kết nối lại và tải lại dữ liệu qua REST; trong lúc mất kết nối, trang hội thoại hỏi tin mới mỗi 15 giây. Proxy không chuyển được WebSocket thì client dùng long-polling.
- **Email tin nhắn:** tin mới tạo một thông báo `NEW_MESSAGE` cho mỗi hội thoại (gộp số tin cho tới khi đọc). Email chỉ gửi khi thông báo vẫn chưa đọc sau `message.emailDelayMinutes` phút (mặc định 5, bảng `SystemSetting`), và mỗi chuỗi tin chưa đọc chỉ gửi một email; đang trò chuyện trực tiếp thì không có email nào.
- **Ghi nhận phản hồi của host** (bảng `HostResponse`, dùng để tính tỷ lệ và thời gian phản hồi, xem [Chủ nhà siêu cấp và tỷ lệ phản hồi](#chủ-nhà-siêu-cấp-và-tỷ-lệ-phản-hồi)): tin hỏi đầu tiên của khách trong hội thoại, đóng khi host nhắn lại hoặc trả lời một yêu cầu đặt; và mỗi yêu cầu đặt phòng, đóng khi host chấp nhận hoặc từ chối.
- **Khi deploy:** stack trong `deploy/` dùng Caddy, tự chuyển WebSocket. Dùng reverse proxy khác thì phải chuyển header `Upgrade` cho `/api/socket.io`, ví dụ với nginx:

  ```nginx
  map $http_upgrade $connection_upgrade {
    default upgrade;
    ''      close;
  }

  location /api/ {
    proxy_pass http://127.0.0.1:4100/;   # bỏ tiền tố /api
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection $connection_upgrade;
    proxy_set_header Host $host;
    proxy_read_timeout 1h;
  }
  ```

- **Một instance API:** sự kiện realtime được phát trong tiến trình (giới hạn tần suất và cache cấu hình cũng nằm trong bộ nhớ), nên production chạy một instance. Muốn chạy nhiều instance thì cần adapter của socket.io (vd `@socket.io/postgres-adapter`), sticky session cho long-polling và chuyển giới hạn tần suất sang Redis.

### Quản trị và báo cáo vi phạm

Khu vực `/admin` (chỉ tài khoản `ADMIN`, kiểm tra bằng `AdminPolicy` ở API): tổng quan, duyệt chỗ ở, xác minh danh tính, booking, người dùng, báo cáo vi phạm, tiện nghi, cấu hình và nhật ký. Mọi thao tác của admin được ghi vào `AuditLog`.

- **Tổng quan** (`GET /admin/dashboard?year=`): số user, listing, booking, việc đang chờ xử lý, và doanh thu phí theo tháng. Doanh thu là tổng `hostFeeAmount` của booking đã xác nhận, nhóm theo tháng của ngày nhận phòng (giờ Việt Nam). Tháng đã tới ngày nhận phòng tính là đã thu, còn lại là dự kiến.
- **Báo cáo vi phạm:** người dùng đã đăng nhập báo cáo listing, người dùng khác, đánh giá hoặc tin nhắn (`POST /reports`, tối đa 10 lần/giờ). Mỗi người chỉ có một báo cáo đang mở cho mỗi đối tượng (partial unique index). Admin xử lý bằng một trong ba cách:
  - **bỏ qua** (`dismiss`);
  - **ẩn nội dung** (`hide-content`): listing bị đình chỉ; đánh giá và tin nhắn được đánh dấu `hiddenAt`;
  - **khóa chủ nội dung** (`suspend-user`).

  Xử lý một báo cáo là đóng mọi báo cáo đang mở của cùng đối tượng, trong một transaction có khóa dòng. Ẩn đánh giá thì điểm listing được tính lại. Ẩn tin nhắn thì hai bên thấy ngay qua sự kiện `message.updated`. Đánh giá và tin nhắn đã ẩn có thể hiện lại.
- **Tiện nghi** (`/admin/amenities`): thêm, sửa (tên tiếng Việt và tiếng Anh, icon lucide), sắp xếp, ẩn, xóa. Chỉ xóa được tiện nghi chưa listing nào dùng (`AMENITY_IN_USE`) và nhóm đã rỗng. `db:seed` chỉ tạo tiện nghi còn thiếu, không ghi đè sửa đổi của admin.
- **Nhật ký** (`GET /admin/audit-logs`): lọc theo hành động, loại đối tượng, người thực hiện, id đối tượng và khoảng ngày. Danh sách hành động là `AUDIT_ACTIONS` trong `packages/shared`; thêm hành động mới mà thiếu nhãn ở web thì TypeScript báo lỗi.

### Log, giám sát và bảo mật

- **Log:** khi `NODE_ENV=production`, API ghi log JSON và che các trường như mật khẩu, token, cookie. Mỗi request (trừ `/health`) ghi một dòng gồm method, đường dẫn không kèm query, status, thời gian, user, IP và `requestId`. Request id lấy từ header `X-Request-Id` của proxy hoặc tự sinh, và được trả lại trong response. Lỗi 5xx ghi kèm stack. Web ghi lỗi server dạng JSON (`apps/web/src/instrumentation.ts`).
- **`/health`** kiểm tra PostgreSQL và kho ảnh (tối đa 3 giây), một phần hỏng thì trả 503.
- **NestJS Observe:** chỉ bật khi có `OBSERVE_APP_KEY` và `OBSERVE_APP_SECRET` (chạy `npx @nestjs/observe link` trong `apps/api`). Không có khóa hoặc khi chạy test thì không gửi gì ra ngoài.
- **Header bảo mật:**
  - API: `app.useSecurityHeaders()`;
  - web: `headers()` trong `next.config.ts` (`nosniff`, `Referrer-Policy`, chống nhúng iframe, `Permissions-Policy`);
  - HSTS do reverse proxy đặt khi chạy HTTPS.
- **Giới hạn tần suất theo IP thật:** Server Component chuyển tiếp `X-Forwarded-For` của request gốc khi gọi API, nên mỗi khách có lượt riêng thay vì dùng chung IP của server web. API chỉ tin proxy khai báo trong `TRUST_PROXY`.
- **SEO:** `SITE_URL` (đọc lúc build) cho `metadataBase` và Open Graph. Có `robots.txt` chặn các trang riêng tư, và `sitemap.xml` gồm trang chủ, trang tìm kiếm và listing đang hiển thị (`GET /listings/sitemap`). Các trang riêng tư và trang đăng nhập có `noindex`.

## Cổng dịch vụ

| Dịch vụ | Địa chỉ |
|---|---|
| Web | http://localhost:3100 (tự chuyển sang `/vi`) |
| API | http://localhost:4100 (kiểm tra: `/health`). Trình duyệt gọi qua http://localhost:3100/api |
| Tài liệu API (Swagger, không bật ở production) | http://localhost:4100/docs |
| PostgreSQL | `localhost:5433` (user / mật khẩu / database: `beeana`) |
| MinIO S3 API | http://localhost:9000 |
| MinIO console | http://localhost:9001 (`beeana` / `beeana-secret`) |
| Mailpit (xem email gửi đi) | http://localhost:8025 |

Cổng được chọn lệch khỏi 3000 / 4000 / 5432 để không trùng dự án khác đang chạy trên máy.

## Lệnh thường dùng

Chạy ở gốc repo:

| Lệnh | Việc |
|---|---|
| `pnpm dev` | Chạy tất cả ở chế độ dev |
| `pnpm build` | Build tất cả |
| `pnpm check-types` | Kiểm tra kiểu TypeScript |
| `pnpm lint` | Lint |
| `pnpm test` | Unit test (không cần Docker) |
| `pnpm test:e2e` | Test e2e của API với Postgres, MinIO, Mailpit thật (cần `pnpm infra:up` và đã migrate) |
| `pnpm infra:up` / `pnpm infra:down` | Bật / tắt hạ tầng Docker |

CI (`.github/workflows/ci.yml`) chạy lint, check-types, test, build và test e2e cho mỗi pull request và mỗi lần push lên `main`. Job `docker` chạy song song: build ba image production và kiểm tra file compose.

Database (`pnpm --filter @beeana/api <lệnh>`):

| Lệnh | Việc |
|---|---|
| `db:migrate` | Tạo và áp dụng migration khi sửa `prisma/schema.prisma` |
| `db:generate` | Sinh lại Prisma Client (Turborepo tự chạy trước `dev` / `build`) |
| `db:seed` | Nạp dữ liệu khởi tạo (chạy lại nhiều lần vẫn an toàn) |
| `db:seed:demo` | Tạo dữ liệu demo cho dev; thêm `--remove` để gỡ |
| `db:reset` | Xóa sạch database, chạy lại migration và seed |
| `db:studio` | Mở Prisma Studio |
| `admin:create` | Tạo tài khoản admin hoặc nâng một tài khoản có sẵn lên admin |
| `superhost:evaluate` | Xét Chủ nhà siêu cấp ngay (sau `build`); `--date=` chọn ngày xét, `--host=` chỉ xét vài host |

## Triển khai

- **Image:**
  - API: `apps/api/Dockerfile`, gồm target `runtime` và `tools` (migration, seed, `admin:create`);
  - web: `apps/web/Dockerfile`, Next `standalone`.
- **Stack production:** `deploy/docker-compose.prod.yml` (PostgreSQL, MinIO, migrate, API, web, Caddy với HTTPS tự động).
- **Hướng dẫn:** cấu hình, chạy lần đầu, cập nhật, sao lưu và giám sát ở [docs/DEPLOY.md](docs/DEPLOY.md). Cả stack chạy thử được trên máy dev tại http://localhost:8080.

## Ghi chú kỹ thuật

- **Prisma 7:** generator `prisma-client` sinh code vào `apps/api/src/generated/prisma` (không commit; được sinh lại tự động). URL kết nối nằm trong `apps/api/prisma.config.ts`, không nằm trong schema. Client bắt buộc dùng driver adapter `@prisma/adapter-pg`.
- **Ràng buộc viết tay:** exclusion constraint chống đặt trùng (`Booking_no_overlap`) và các CHECK nằm ở cuối migration `*_init/migration.sql`, vì Prisma schema không biểu diễn được. Prisma không coi chúng là lệch schema, nên `db:migrate` sau này không xóa chúng.
- **Partial unique index** (mỗi user chỉ có một hồ sơ xác minh đang chờ duyệt, một phương thức nhận tiền mặc định) khai báo ngay trong schema, dùng preview feature `partialIndexes`.
- **MinIO:** Docker Hub đã gỡ image chính thức `minio/minio`. Bản cộng đồng ngừng phát hành từ 10/2025 và kho mã đã lưu trữ. Môi trường dev dùng bản build lại của Chainguard (`cgr.dev/chainguard/minio`). Code chỉ dùng API S3, nên đổi sang dịch vụ S3 khác chỉ cần đổi biến `S3_*`.
- **Gọi API từ web:** trình duyệt gọi `<web>/api/*`, Next chuyển tiếp tới `API_URL` (rewrite trong `apps/web/next.config.ts`; khi deploy do reverse proxy làm). Nhờ vậy cookie phiên là cookie của chính trang web và không cần CORS. Server Component gọi thẳng `API_URL` và tự chuyển cookie phiên cùng `X-Forwarded-For` (`apps/web/src/lib/api/server.ts`).
- **Đăng nhập:** `@nestjs/authentication` với phiên lưu ở server (bảng `Session`, cookie `__Host-sid`), không dùng JWT, nên khóa tài khoản hay "đăng xuất khỏi mọi thiết bị" có hiệu lực ngay. Mọi route API mặc định phải đăng nhập (`@nestjs/authorization`); route công khai đánh dấu `@Public()`, route admin dùng `@Can(AdminPolicy, 'manageUsers')`.
- **Trang cần đăng nhập ở web:** đọc phiên bằng `getCurrentUser()` / `requireUser()` (`apps/web/src/lib/auth/session.ts`) trong một component đặt dưới `<Suspense>`, vì Cache Components không cho đọc cookie ngoài `<Suspense>`.
- **Lỗi API** luôn có dạng `{ "error": { "code", "message", "issues"? } }`. Mã lỗi (`ErrorCode`) nằm trong `packages/shared`, web dịch theo mã (`Errors` trong `apps/web/messages/vi.json`). Body được kiểm tra bằng schema zod: `@Body({ schema })`. Message lỗi của schema dùng chung là key dịch (`ValidationMessage`), web dịch qua namespace `Validation`.
- **Tiền** lưu bằng `BigInt` (VND). Khi trả JSON, API đổi sang số; nếu vượt quá `Number.MAX_SAFE_INTEGER` thì báo lỗi, không làm tròn ngầm.
- **Upload file:** trình duyệt PUT thẳng lên MinIO bằng URL ký sẵn (`signedUpload`), không đi qua API. Bucket `beeana-public` cho phép đọc công khai (production chỉ cho đọc từng ảnh, không liệt kê được bucket), còn bucket `beeana-private` chỉ đọc được qua URL ký có hạn (`signedUrl`).
- **Tìm kiếm và riêng tư vị trí:** API công khai (`/listings/search`, `/listings/:id`, lịch trống, báo giá, wishlist chia sẻ) chỉ trả listing `PUBLISHED` của host còn hoạt động, và không bao giờ trả tọa độ thật, địa chỉ hay `osmPlaceId`. Lọc theo khung bản đồ chạy trên tọa độ gần đúng (lệch 150–400 m) để không dò được vị trí thật. Lịch công khai chỉ cho biết ngày còn trống hay không, không phân biệt ngày host chặn với ngày đã có khách.
- **Tính giá** (`apps/api/src/pricing/`): tổng giá từng đêm (giá riêng của ngày nếu có, không thì giá cơ bản), trừ đi **một** mức giảm cao nhất trong các mức đủ điều kiện (tuần, tháng, khai trương). Tìm kiếm, trang chi tiết và đặt phòng (GĐ 4) dùng chung module này. Ngưỡng và tỷ lệ đọc từ bảng `SystemSetting`, cache 60 giây.
- **Hội thoại và đã đọc:** mỗi cặp (listing, khách) có đúng một hội thoại (unique `[listingId, guestId]`, tạo bằng `INSERT … ON CONFLICT DO NOTHING` rồi khóa dòng). Gửi tin và đánh dấu đã đọc đều khóa dòng `Conversation` rồi mới lấy thời điểm, nên thứ tự tin và mốc "đã đọc" không bị lệch khi hai bên thao tác cùng lúc; luồng đặt phòng khóa `Booking` trước rồi mới tới `Conversation`. Chưa đọc là tin cuối của bên kia (`lastGuestMessageAt` / `lastHostMessageAt`) mới hơn mốc đọc của mình. Giai đoạn của hội thoại (đang hỏi, chờ duyệt, sắp tới, đang ở, đã qua, đã hủy) tính lúc truy vấn từ booking liên quan nhất, không lưu, vì nó đổi theo thời gian mà không có sự kiện nào.
- **Chống đặt trùng:** `POST /bookings` khóa dòng listing (`FOR UPDATE`) rồi mới kiểm tra lịch, nên hai khách đặt cùng ngày thì chỉ một người thành công, người kia nhận `LISTING_DATES_UNAVAILABLE`. Exclusion constraint `Booking_no_overlap` là lưới an toàn cuối cùng. Mọi chuyển trạng thái booking (host chấp nhận, cron hết hạn, khách hủy...) khóa dòng `Booking` rồi đọc lại trạng thái; bên đến sau nhận `BOOKING_STATUS_CONFLICT`. Mỗi chuyển trạng thái ghi một dòng `AuditLog` (`entityType: 'Booking'`), dùng làm dòng thời gian ở trang admin.
- **Đánh giá và payout không lệch khi chạy song song:** viết đánh giá và cron công bố đều khóa dòng `Booking` trước, nên hai bên gửi cùng lúc hay cron chạy cùng lúc với người viết thì vẫn công bố đúng một lần; tính lại điểm listing khóa thêm dòng `Listing` (thứ tự Booking → Listing). Payout có `bookingId` unique, cron chọn dòng bằng `FOR UPDATE SKIP LOCKED` và chỉ đổi `SCHEDULED → PAID` có điều kiện, nên không chi trùng.
- **URL trang tìm kiếm** là nguồn sự thật: đổi bộ lọc hay trang thì thêm một mục lịch sử (nút Back quay lại được), kéo bản đồ thì chỉ thay URL hiện tại. Bản đồ phân biệt lần di chuyển do code (fit theo điểm đến) với lần do người dùng kéo, và chờ người dùng dừng tay 350 ms mới tải lại kết quả.
- **Xuất bản listing:** listing chỉ `PUBLISHED` khi admin đã duyệt **và** host đã xác minh danh tính; duyệt cái nào sau thì thao tác đó chuyển listing sang `PUBLISHED`. Mọi transaction có thể xuất bản đều khóa dòng `User` của host trước rồi mới khóa listing (`apps/api/src/listings/listing-locks.ts`), nên hai admin duyệt song song không bỏ sót listing nào. Listing đã duyệt thì host sửa được ngay, không phải duyệt lại; đang chờ duyệt hoặc bị đình chỉ thì không sửa được.
- **Ảnh xác minh danh tính** nằm trong bucket riêng tư. Mỗi lần admin mở một hồ sơ, API ghi `identity.document.viewed` (kèm IP) vào `AuditLog` trước khi ký URL ảnh có hạn 5 phút.
- **Email:** mỗi loại email có một template HTML và một template text trong `apps/api/src/mail/templates/`, cùng bọc trong `layout`. Khi dev, email được gửi vào Mailpit.
- **i18n:** mọi trang nằm dưới `/[locale]` (hiện chỉ có `vi`). Muốn thêm ngôn ngữ thì thêm locale vào `SUPPORTED_LOCALES` (`packages/shared`) và tạo file `apps/web/messages/<locale>.json`.
- **pnpm 12** chặn package phát hành chưa đủ 1 ngày (`minimumReleaseAge`) và chỉ cho chạy build script của các package khai báo trong `allowBuilds` (`pnpm-workspace.yaml`).
- **Next.js 16** và **NestJS 12** mới hơn dữ liệu huấn luyện của nhiều AI coding agent. Xem `AGENTS.md` trong từng app.
