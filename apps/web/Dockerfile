# syntax=docker/dockerfile:1
# Image của web (Next.js standalone). Build từ gốc repo (cần packages/shared):
#   docker build -f apps/web/Dockerfile --build-arg SITE_URL=https://beeana.vn -t beeana-web .
# Các build arg được đọc lúc build: URL tuyệt đối trong trang dựng sẵn, link /api chuyển tiếp,
# style bản đồ (NEXT_PUBLIC_ được nhúng vào JavaScript). Lúc chạy cũng đặt API_URL, SITE_URL như vậy.

ARG NODE_VERSION=24

FROM node:${NODE_VERSION}-slim AS build
ENV PNPM_HOME=/pnpm
ENV PATH=$PNPM_HOME:$PATH
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
ENV NEXT_TELEMETRY_DISABLED=1
RUN corepack enable
WORKDIR /repo
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile --filter "@beeana/web..."
COPY packages/shared packages/shared
COPY apps/web apps/web
ARG API_URL=http://api:4100
ARG SITE_URL=http://localhost:8080
ARG NEXT_PUBLIC_MAP_STYLE_URL=
ENV API_URL=$API_URL
ENV SITE_URL=$SITE_URL
ENV NEXT_PUBLIC_MAP_STYLE_URL=$NEXT_PUBLIC_MAP_STYLE_URL
RUN pnpm --filter @beeana/shared build && pnpm --filter @beeana/web build

FROM node:${NODE_VERSION}-slim AS runtime
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME=0.0.0.0
WORKDIR /app
# Bản standalone giữ cấu trúc monorepo (outputFileTracingRoot là gốc repo); file tĩnh chép riêng
COPY --from=build --chown=node:node /repo/apps/web/.next/standalone ./
COPY --from=build --chown=node:node /repo/apps/web/.next/static apps/web/.next/static
USER node
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=5s --start-period=30s --retries=3 \
    CMD ["node", "-e", "fetch('http://127.0.0.1:' + (process.env.PORT ?? 3000) + '/robots.txt').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["node", "apps/web/server.js"]
