# ============================================================
# MDM backend — multi-stage build (NestJS, Node 20 LTS)
# Stage 1: builder — kompiliuoja TypeScript į dist/
# Stage 2: runtime — minimalus image (non-root user, healthcheck)
# ============================================================

# -------- Stage 1: builder --------
FROM node:20-alpine AS builder

WORKDIR /app

# Tik priklausomybių manifestai pirma (geresnis cache layer'is)
COPY package.json package-lock.json* ./

# Sąžiningas reproducible install; jei nėra lockfile — fallback į npm install
RUN npm ci --include=dev --no-audit --no-fund || npm install --include=dev --no-audit --no-fund

# Source code'as
COPY tsconfig.json tsconfig.build.json nest-cli.json ./
COPY src ./src

# Kompiliacija
RUN npm run build

# Prod-only priklausomybės (nuvalom dev'us)
RUN npm prune --production

# -------- Stage 2: runtime --------
FROM node:20-alpine AS runtime

# Saugumo atnaujinimai
RUN apk update && apk upgrade --no-cache && apk add --no-cache wget tini \
    && addgroup -S app -g 1001 \
    && adduser -S app -G app -u 1001

WORKDIR /app

# Kopijuojam tik tai, ko reikia runtime'ui
COPY --from=builder --chown=app:app /app/node_modules ./node_modules
COPY --from=builder --chown=app:app /app/dist ./dist
COPY --from=builder --chown=app:app /app/package.json ./package.json

USER 1001

EXPOSE 3000

ENV NODE_ENV=production \
    PORT=3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
    CMD wget --spider -q http://localhost:3000/healthz || exit 1

# tini — kaip PID 1 (signal handling, zombie reaping)
ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "dist/main.js"]
