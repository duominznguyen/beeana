# Triển khai Beeana

Hướng dẫn chạy Beeana trên một máy chủ bằng Docker Compose. Stack nằm trong [`deploy/`](../deploy):

| Dịch vụ | Vai trò |
|---|---|
| `caddy` | Reverse proxy, HTTPS tự động (Let's Encrypt). `/api/*` → API, còn lại → web; tên miền kho ảnh → MinIO |
| `web` | Next.js (bản `standalone`), cổng 3000 trong mạng Docker |
| `api` | NestJS, cổng 4100 trong mạng Docker |
| `migrate` | Chạy một lần mỗi lần khởi động: `prisma migrate deploy` rồi seed dữ liệu nền. Cũng dùng cho lệnh quản trị |
| `postgres` | PostgreSQL 18, không mở cổng ra ngoài |
| `minio`, `minio-init` | Kho ảnh tương thích S3 (bản Chainguard) và lệnh tạo bucket |

Chỉ `caddy` mở cổng ra ngoài. Trình duyệt gọi API cùng origin với web (`<PUBLIC_URL>/api`), nên cookie đăng nhập là cookie của trang web và không cần CORS. Caddy nén phản hồi của web và API (zstd, gzip), và cho ảnh công khai `Cache-Control` một năm vì mỗi lần upload là một key mới.

> **Chỉ chạy một instance API.** Giới hạn tần suất, kết nối WebSocket, cache cấu hình và cron đều nằm trong bộ nhớ của tiến trình. Muốn chạy nhiều instance phải chuyển chúng sang Redis trước.

## Chuẩn bị

- Máy chủ Linux có Docker Engine và Docker Compose v2. Tối thiểu 2 vCPU, 4 GB RAM; build image cần thêm RAM, có thể build ở nơi khác rồi đẩy image lên.
- Hai tên miền trỏ (bản ghi A/AAAA) về máy chủ, ví dụ `beeana.vn` cho web và `storage.beeana.vn` cho kho ảnh. Kho ảnh cần tên miền riêng vì link upload có chữ ký được ký theo tên miền.
- Mở cổng 80 và 443. Caddy dùng cổng 80 để lấy chứng chỉ và chuyển HTTP sang HTTPS.
- Một tài khoản SMTP để gửi email (xác minh email, đặt lại mật khẩu, thông báo đặt phòng).

## Cấu hình

```bash
cp deploy/.env.example deploy/.env
```

| Biến | Ý nghĩa |
|---|---|
| `PUBLIC_URL` | Địa chỉ web, vd `https://beeana.vn`. Dùng làm site address của Caddy, `WEB_ORIGIN` của API (cookie, link trong email, CSRF) và `SITE_URL` của web (Open Graph, sitemap) |
| `STORAGE_URL`, `STORAGE_HOST` | Địa chỉ kho ảnh, vd `https://storage.beeana.vn`, và riêng phần tên miền. API gọi kho ảnh bằng chính địa chỉ này (Caddy có alias trong mạng Docker nên không phải ra Internet) |
| `CADDY_HTTP_PORT`, `CADDY_HTTPS_PORT` | Cổng trên máy chủ, mặc định 80 và 443 |
| `POSTGRES_*` | Tài khoản PostgreSQL. Mật khẩu chỉ dùng chữ và số vì nằm trong URL kết nối (`openssl rand -hex 24`) |
| `MINIO_ROOT_USER`, `MINIO_ROOT_PASSWORD` | Tài khoản MinIO, API dùng để đọc ghi file |
| `S3_PUBLIC_BUCKET`, `S3_PRIVATE_BUCKET` | Tên bucket: public cho ảnh chỗ ở và avatar, private cho giấy tờ tùy thân |
| `SMTP_URL`, `MAIL_FROM` | Gửi email, vd `smtp://user:pass@smtp.example.com:587`. Máy chủ SMTP phải có STARTTLS (cổng 587) hoặc dùng `smtps://` (cổng 465) |
| `SMTP_STARTTLS` | Để trống. Chỉ đặt `opportunistic` cho relay nội bộ tin cậy không có TLS |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Đăng nhập Google (để trống là tắt). Authorized redirect URI: `<PUBLIC_URL>/api/auth/oidc/google/callback` |
| `GEOCODING_*` | Tìm địa chỉ bằng OpenStreetMap. Server công khai giới hạn lượt gọi; lưu lượng lớn nên tự host Photon và Nominatim |
| `NEXT_PUBLIC_MAP_STYLE_URL` | Style bản đồ, đọc lúc build image web. Mặc định OpenFreeMap |
| `OBSERVE_APP_KEY`, `OBSERVE_APP_SECRET` | NestJS Observe (xem [Giám sát](#giám-sát)) |

`PUBLIC_URL` và `NEXT_PUBLIC_MAP_STYLE_URL` được đóng vào image web lúc build. Đổi hai biến này thì build lại (`up -d --build`).

## Chạy lần đầu

Các lệnh chạy từ gốc repo. Đặt alias cho gọn:

```bash
alias dc='docker compose -f deploy/docker-compose.prod.yml --env-file deploy/.env'

dc up -d --build      # build image, chạy migration, khởi động toàn bộ stack
dc ps                 # migrate và minio-init "exited (0)", các dịch vụ khác "running" hoặc "healthy"
```

Tạo tài khoản admin đầu tiên. Mật khẩu ngẫu nhiên được in ra một lần; muốn tự đặt thì thêm `-e ADMIN_PASSWORD=...`:

```bash
dc run --rm migrate pnpm admin:create --email admin@beeana.vn --first-name An --last-name "Nguyễn"
```

Kiểm tra:

```bash
curl -fsS https://beeana.vn/api/health    # {"status":"ok","database":"up","storage":"up"}
curl -fsS https://beeana.vn/robots.txt
```

## Chạy thử trên máy

Stack production chạy được trên máy dev, không HTTPS, ở `http://localhost:8080`. Trình duyệt và curl tự trỏ mọi tên `*.localhost` về máy mình, nên kho ảnh dùng `http://storage.localhost:8080`.

```bash
cp deploy/.env.example deploy/.env.local
# Sửa: PUBLIC_URL=http://localhost:8080, STORAGE_URL=http://storage.localhost:8080,
#      STORAGE_HOST=storage.localhost, CADDY_HTTP_PORT=8080, CADDY_HTTPS_PORT=8443,
#      mật khẩu Postgres và MinIO, SMTP_URL=smtp://host.docker.internal:1025 (Mailpit của `pnpm infra:up`),
#      SMTP_STARTTLS=opportunistic (Mailpit không có TLS)
alias dc='docker compose -f deploy/docker-compose.prod.yml --env-file deploy/.env.local'
dc up -d --build
dc run --rm -e NODE_ENV=development migrate pnpm db:seed:demo   # dữ liệu demo, không chạy trên production
dc down -v                                                       # xong thì xóa cả dữ liệu thử
```

Stack thử có tên `beeana-prod`, tách khỏi hạ tầng dev (`beeana`).

## Cập nhật phiên bản

```bash
git pull
dc up -d --build
```

`migrate` chạy lại trước API: áp migration mới, seed lại dữ liệu nền nhưng không ghi đè tiện nghi và cấu hình admin đã sửa. Trong lúc API khởi động lại, request tới `/api` nhận lỗi 502 vài giây.

## Sao lưu và khôi phục

PostgreSQL (toàn bộ dữ liệu trừ file):

```bash
dc exec -T postgres sh -c 'pg_dump -U "$POSTGRES_USER" -Fc "$POSTGRES_DB"' > beeana-$(date +%F).dump
# Khôi phục (ghi đè dữ liệu hiện có):
dc exec -T postgres sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists' < beeana-2026-12-23.dump
```

File trong MinIO (ảnh và giấy tờ tùy thân), chép ra thư mục `./backup` trên máy chủ:

```bash
dc run --rm -v "$PWD/backup:/backup" --entrypoint sh minio-init -c '
  mc alias set local http://minio:9000 "$MINIO_ROOT_USER" "$MINIO_ROOT_PASSWORD" &&
  mc mirror --overwrite "local/$PUBLIC_BUCKET" "/backup/$PUBLIC_BUCKET" &&
  mc mirror --overwrite "local/$PRIVATE_BUCKET" "/backup/$PRIVATE_BUCKET"'
```

Bucket private chứa giấy tờ tùy thân: mã hóa bản sao lưu và giới hạn người truy cập. Nên sao lưu hằng ngày và thử khôi phục định kỳ.

## Giám sát

- **Log.** API ghi log JSON, mỗi dòng một object: mỗi request một dòng (method, đường dẫn không kèm query, status, thời gian, user, IP, `requestId`), lỗi 5xx kèm stack. Web ghi lỗi server dạng JSON kèm `digest`, cũng là mã lỗi người dùng thấy trên trang lỗi. Xem bằng `dc logs -f api web`.
- **Request id.** Caddy gắn `X-Request-Id` cho mỗi request; API trả lại header này và ghi nó vào log, nên từ một response lỗi tìm được đúng dòng log.
- **Healthcheck.** `GET /api/health` kiểm tra PostgreSQL và kho ảnh, một phần hỏng thì trả 503. Docker dùng nó để đánh dấu `api` healthy, và web chỉ khởi động khi API đã sẵn sàng.
- **NestJS Observe** (trace, lỗi, số liệu). Chạy `npx @nestjs/observe link` trong `apps/api` trên máy dev: lệnh đăng nhập tài khoản Observe của bạn và ghi `OBSERVE_APP_KEY`, `OBSERVE_APP_SECRET` vào `apps/api/.env`. Chép hai giá trị đó sang `deploy/.env` rồi `dc up -d`. Không có khóa thì Observe không chạy và không gửi gì ra ngoài.

## Bảo mật

- Mật khẩu PostgreSQL, MinIO và tài khoản SMTP chỉ nằm trong `deploy/.env` trên máy chủ, không commit.
- PostgreSQL và cổng quản trị MinIO không mở ra ngoài. Cần xem dữ liệu thì dùng `dc exec postgres psql -U beeana`.
- API và web tự đặt header bảo mật (`X-Content-Type-Options`, `Referrer-Policy`, chống nhúng iframe...). HSTS do Caddy đặt khi chạy HTTPS.
- Bucket public: ai cũng tải được từng ảnh nhưng không liệt kê được bucket, nên ảnh của chỗ ở chưa công khai không lộ. Bucket private chỉ đọc được bằng link có chữ ký (admin xem giấy tờ, link hết hạn sau 5 phút). `minio-init` áp lại quyền này mỗi lần `up`.
- Nên tạo tài khoản MinIO riêng cho API, chỉ có quyền trên hai bucket, thay cho tài khoản root.
- Caddy không ghi access log vì URL có thể chứa token (đặt lại mật khẩu, xác minh email).
