---
name: docker-patterns
description: Production Docker and Compose patterns including multi-stage builds, non-root users, layer caching, healthchecks, and container security hardening.
tags: [docker, containers, compose, devops, security]
stack: [docker]
triggers: [docker, dockerfile, compose, container, image]
---

# Docker & Container Patterns

Best practices for reproducible, minimal, and hardened Docker images and Compose setups.

## When to Use

- Creating or updating `Dockerfile`, `docker-compose.yml`, `compose.yaml`, or `.dockerignore`
- Optimizing slow container builds or oversized production images
- Hardening container runtime permissions and healthchecks

## Core Patterns

### 1. Multi-Stage Build + Non-Root Runtime
```dockerfile
FROM node:22-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
RUN addgroup -S app && adduser -S app -G app
COPY --from=builder --chown=app:app /app/dist ./dist
COPY --from=builder --chown=app:app /app/package*.json ./
RUN npm ci --omit=dev
USER app
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s \
  CMD node -e "fetch('http://127.0.0.1:3000/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "dist/index.js"]
```

### 2. Layer Caching & `.dockerignore`
Always exclude `node_modules`, `.git`, `.env*`, `dist`, `target`, `.venv`, and test artifacts in `.dockerignore` so cache invalidation stays minimal and secrets are never copied into build layers.

### 3. Security Checklist
- Pin base image major/minor tags (avoid floating `:latest` in production).
- Never bake secrets into `ENV` or `ARG` instructions.
- Run containers with `read_only: true` and `cap_drop: ["ALL"]` where feasible.
