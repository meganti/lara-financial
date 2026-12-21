FROM node:24-alpine AS build
ENV NEXT_TELEMETRY_DISABLED=1
WORKDIR /web
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN sed -e "1d" -e "s/const config: NextConfig/const config/" next.config.ts > next.config.mjs && mv next.config.ts next.config.source
RUN NODE_OPTIONS=--max-old-space-size=640 npm run build && npm prune --omit=dev --no-audit --no-fund
FROM node:24-alpine
WORKDIR /web
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 LARA_DEMO=false LARA_MCP_ENABLED=false LARA_PRIVATE_DIR=/run/lara
COPY --from=build /web/node_modules ./node_modules
COPY --from=build /web/.next ./.next
COPY --from=build /web/package.json ./
COPY --from=build /web/next.config.mjs ./
COPY ops/start.cjs ./
ENTRYPOINT ["node","start.cjs"]
