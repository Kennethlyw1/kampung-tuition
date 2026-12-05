# Multi-stage Cloud Run production build for Kampung Tuition
FROM node:22-alpine AS builder
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY index.html tsconfig.json tsconfig.app.json tsconfig.node.json vite.config.ts ./
COPY public ./public
COPY src ./src
RUN npm run build

FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=8080
COPY --from=builder /app/dist ./dist
COPY server.mjs ./server.mjs
COPY eval/live-preview/server.mjs eval/live-preview/index.html eval/live-preview/style.css eval/live-preview/app.js eval/live-preview/pcm-worklet.js ./eval/live-preview/
EXPOSE 8080
CMD ["node", "server.mjs"]
