# ============================================================================
# Multi-Stage Production Dockerfile (Builds React SPA + Hardened Express API)
# Compatible with Railway, Render, Fly.io, AWS ECS, DigitalOcean App Platform, or VPS
# ============================================================================

FROM node:22-bookworm-slim AS builder

WORKDIR /app

# Copy workspace manifests first for optimal Docker layer caching
COPY package.json package-lock.json ./
COPY server/package.json ./server/
COPY client/package.json ./client/

RUN npm ci

# Copy full source and build both React SPA (client/dist) and Express TypeScript (server/dist)
COPY . .
RUN npm run build

# ============================================================================
# Stage 2: Minimal Hardened Production Runtime
# ============================================================================
FROM node:22-bookworm-slim AS runner

WORKDIR /app
ENV NODE_ENV=production

# Run as non-root node user for container security (OWASP Docker Hardening)
COPY --from=builder --chown=node:node /app/package.json /app/package-lock.json ./
COPY --from=builder --chown=node:node /app/node_modules ./node_modules
COPY --from=builder --chown=node:node /app/server/package.json ./server/package.json
COPY --from=builder --chown=node:node /app/server/dist ./server/dist
COPY --from=builder --chown=node:node /app/server/drizzle ./server/drizzle
COPY --from=builder --chown=node:node /app/client/dist ./client/dist

USER node

EXPOSE 4000

HEALTHCHECK --interval=15s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://localhost:4000/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "server/dist/index.js"]
