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

Lệnh tạo vài host demo (email `@demo.beeana.local`, không có mật khẩu nên không đăng nhập được) và khoảng 16 listing đã xuất bản ở Đà Lạt, Hội An, Hà Nội, TP.HCM, Nha Trang, Sa Pa, kèm giá cuối tuần, ngày bị chặn và giảm giá tuần/tháng. Ảnh là hình vẽ tự sinh, upload lên MinIO. Cần chạy `db:seed` trước; chạy lại thì dữ liệu demo cũ bị thay bằng bộ mới. Không chạy được khi `NODE_ENV=production`.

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

CI (`.github/workflows/ci.yml`) chạy lint, check-types, test, build và test e2e cho mỗi pull request và mỗi lần push lên `main`.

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

## Ghi chú kỹ thuật

- **Prisma 7:** generator `prisma-client` sinh code vào `apps/api/src/generated/prisma` (không commit; được sinh lại tự động). URL kết nối nằm trong `apps/api/prisma.config.ts`, không nằm trong schema. Client bắt buộc dùng driver adapter `@prisma/adapter-pg`.
- **Ràng buộc viết tay:** exclusion constraint chống đặt trùng (`Booking_no_overlap`) và các CHECK nằm ở cuối migration `*_init/migration.sql`, vì Prisma schema không biểu diễn được. Prisma không coi chúng là lệch schema, nên `db:migrate` sau này không xóa chúng.
- **Partial unique index** (mỗi user chỉ có một hồ sơ xác minh đang chờ duyệt, một phương thức nhận tiền mặc định) khai báo ngay trong schema, dùng preview feature `partialIndexes`.
- **MinIO:** Docker Hub đã gỡ image chính thức `minio/minio`. Bản cộng đồng ngừng phát hành từ 10/2025 và kho mã đã lưu trữ. Môi trường dev dùng bản build lại của Chainguard (`cgr.dev/chainguard/minio`). Code chỉ dùng API S3, nên đổi sang dịch vụ S3 khác chỉ cần đổi biến `S3_*`.
- **Gọi API từ web:** trình duyệt gọi `<web>/api/*`, Next chuyển tiếp tới `API_URL` (rewrite trong `apps/web/next.config.ts`; khi deploy do reverse proxy làm). Nhờ vậy cookie phiên là cookie của chính trang web và không cần CORS. Server Component gọi thẳng `API_URL` và tự chuyển cookie phiên (`apps/web/src/lib/api/server.ts`).
- **Đăng nhập:** `@nestjs/authentication` với phiên lưu ở server (bảng `Session`, cookie `__Host-sid`), không dùng JWT, nên khóa tài khoản hay "đăng xuất khỏi mọi thiết bị" có hiệu lực ngay. Mọi route API mặc định phải đăng nhập (`@nestjs/authorization`); route công khai đánh dấu `@Public()`, route admin dùng `@Can(AdminPolicy, 'manageUsers')`.
- **Trang cần đăng nhập ở web:** đọc phiên bằng `getCurrentUser()` / `requireUser()` (`apps/web/src/lib/auth/session.ts`) trong một component đặt dưới `<Suspense>`, vì Cache Components không cho đọc cookie ngoài `<Suspense>`.
- **Lỗi API** luôn có dạng `{ "error": { "code", "message", "issues"? } }`. Mã lỗi (`ErrorCode`) nằm trong `packages/shared`, web dịch theo mã (`Errors` trong `apps/web/messages/vi.json`). Body được kiểm tra bằng schema zod: `@Body({ schema })`. Message lỗi của schema dùng chung là key dịch (`ValidationMessage`), web dịch qua namespace `Validation`.
- **Tiền** lưu bằng `BigInt` (VND). Khi trả JSON, API đổi sang số; nếu vượt quá `Number.MAX_SAFE_INTEGER` thì báo lỗi, không làm tròn ngầm.
- **Upload file:** trình duyệt PUT thẳng lên MinIO bằng URL ký sẵn (`signedUpload`), không đi qua API. Bucket `beeana-public` cho phép đọc công khai, còn bucket `beeana-private` chỉ đọc được qua URL ký có hạn (`signedUrl`).
- **Tìm kiếm và riêng tư vị trí:** API công khai (`/listings/search`, `/listings/:id`, lịch trống, báo giá, wishlist chia sẻ) chỉ trả listing `PUBLISHED` của host còn hoạt động, và không bao giờ trả tọa độ thật, địa chỉ hay `osmPlaceId`. Lọc theo khung bản đồ chạy trên tọa độ gần đúng (lệch 150–400 m) để không dò được vị trí thật. Lịch công khai chỉ cho biết ngày còn trống hay không, không phân biệt ngày host chặn với ngày đã có khách.
- **Tính giá** (`apps/api/src/pricing/`): tổng giá từng đêm (giá riêng của ngày nếu có, không thì giá cơ bản), trừ đi **một** mức giảm cao nhất trong các mức đủ điều kiện (tuần, tháng, khai trương). Tìm kiếm, trang chi tiết và đặt phòng (GĐ 4) dùng chung module này. Ngưỡng và tỷ lệ đọc từ bảng `SystemSetting`, cache 60 giây.
- **URL trang tìm kiếm** là nguồn sự thật: đổi bộ lọc hay trang thì thêm một mục lịch sử (nút Back quay lại được), kéo bản đồ thì chỉ thay URL hiện tại. Bản đồ phân biệt lần di chuyển do code (fit theo điểm đến) với lần do người dùng kéo, và chờ người dùng dừng tay 350 ms mới tải lại kết quả.
- **Xuất bản listing:** listing chỉ `PUBLISHED` khi admin đã duyệt **và** host đã xác minh danh tính; duyệt cái nào sau thì thao tác đó chuyển listing sang `PUBLISHED`. Mọi transaction có thể xuất bản đều khóa dòng `User` của host trước rồi mới khóa listing (`apps/api/src/listings/listing-locks.ts`), nên hai admin duyệt song song không bỏ sót listing nào. Listing đã duyệt thì host sửa được ngay, không phải duyệt lại; đang chờ duyệt hoặc bị đình chỉ thì không sửa được.
- **Ảnh xác minh danh tính** nằm trong bucket riêng tư. Mỗi lần admin mở một hồ sơ, API ghi `identity.document.viewed` (kèm IP) vào `AuditLog` trước khi ký URL ảnh có hạn 5 phút.
- **Email:** mỗi loại email có một template HTML và một template text trong `apps/api/src/mail/templates/`, cùng bọc trong `layout`. Khi dev, email được gửi vào Mailpit.
- **i18n:** mọi trang nằm dưới `/[locale]` (hiện chỉ có `vi`). Muốn thêm ngôn ngữ thì thêm locale vào `SUPPORTED_LOCALES` (`packages/shared`) và tạo file `apps/web/messages/<locale>.json`.
- **pnpm 12** chặn package phát hành chưa đủ 1 ngày (`minimumReleaseAge`) và chỉ cho chạy build script của các package khai báo trong `allowBuilds` (`pnpm-workspace.yaml`).
- **Next.js 16** và **NestJS 12** mới hơn dữ liệu huấn luyện của nhiều AI coding agent. Xem `AGENTS.md` trong từng app.
