# The API and the web app in one image: docker build -t recreo .
FROM node:22-alpine AS build
WORKDIR /app
RUN npm install -g pnpm@11.9.0
COPY pnpm-workspace.yaml pnpm-lock.yaml package.json tsconfig.base.json ./
COPY packages packages
COPY apps/server apps/server
COPY apps/web apps/web
COPY apps/mobile/package.json apps/mobile/package.json
RUN pnpm install --frozen-lockfile --filter recreo --filter "@recreo/server..." --filter "@recreo/web..."
RUN pnpm build

FROM node:22-alpine
ENV NODE_ENV=production WEB_DIR=/app/web PORT=8787
WORKDIR /app
COPY --from=build /app/apps/server/dist/main.js server.mjs
COPY --from=build /app/apps/web/dist web
USER node
EXPOSE 8787
HEALTHCHECK CMD wget -qO- http://127.0.0.1:8787/healthz || exit 1
CMD ["node", "server.mjs"]
