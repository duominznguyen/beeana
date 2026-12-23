# syntax=docker/dockerfile:1
# Image của API. Build từ gốc repo (cần packages/shared):
#   docker build -f apps/api/Dockerfile --target runtime -t beeana-api .
#   docker build -f apps/api/Dockerfile --target tools -t beeana-api-tools .
# runtime: chỉ dependency production, chạy `node dist/main.js`.
# tools:   đủ devDependency và mã nguồn, cho `prisma migrate deploy`, seed, tạo admin, nạp dữ liệu demo.

ARG NODE_VERSION=24

FROM node:${NODE_VERSION}-slim AS base
ENV PNPM_HOME=/pnpm
ENV PATH=$PNPM_HOME:$PATH
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
# pnpm đúng phiên bản trong trường "packageManager" của package.json
RUN corepack enable
WORKDIR /repo
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/

# Đủ dependency, dựng shared và API. postinstall của API chạy `prisma generate` nên cần schema trước.
FROM base AS build
COPY apps/api/prisma apps/api/prisma
COPY apps/api/prisma.config.ts apps/api/
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile --filter "@beeana/api..."
COPY packages/shared packages/shared
COPY apps/api apps/api
# Sinh lại Prisma client khi đã có tsconfig.json: lần sinh ở postinstall chưa có file này nên import đuôi .ts,
# Node không chạy được sau khi build.
RUN pnpm --filter @beeana/api db:generate \
    && pnpm --filter @beeana/shared build && pnpm --filter @beeana/api build

# Chỉ dependency production (Prisma client đã sinh sẵn trong dist, không cần chạy lại postinstall)
FROM base AS prod-deps
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile --prod --ignore-scripts --filter "@beeana/api..."

FROM node:${NODE_VERSION}-slim AS runtime
ENV NODE_ENV=production
ENV PORT=4100
WORKDIR /app
COPY --from=prod-deps --chown=node:node /repo/node_modules node_modules
COPY --from=prod-deps --chown=node:node /repo/packages/shared/node_modules packages/shared/node_modules
COPY --from=prod-deps --chown=node:node /repo/apps/api/node_modules apps/api/node_modules
COPY --from=build --chown=node:node /repo/packages/shared/package.json packages/shared/
COPY --from=build --chown=node:node /repo/packages/shared/dist packages/shared/dist
COPY --from=build --chown=node:node /repo/apps/api/package.json apps/api/
COPY --from=build --chown=node:node /repo/apps/api/dist apps/api/dist
WORKDIR /app/apps/api
USER node
EXPOSE 4100
HEALTHCHECK --interval=15s --timeout=5s --start-period=30s --retries=3 \
    CMD ["node", "-e", "fetch('http://127.0.0.1:' + (process.env.PORT ?? 4100) + '/health').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["node", "dist/main.js"]

# Lệnh quản trị: chạy một lần bằng `docker compose run --rm migrate <lệnh>`
FROM build AS tools
ENV NODE_ENV=production
WORKDIR /repo/apps/api
CMD ["pnpm", "db:deploy"]
