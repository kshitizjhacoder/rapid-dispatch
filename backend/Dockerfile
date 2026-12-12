# ---- build: install everything, compile TypeScript, then drop dev dependencies ----
FROM node:24-alpine AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY tsconfig.json tsconfig.build.json ./
COPY src ./src
RUN npm run build && npm prune --omit=dev

# ---- runtime: compiled JS, production dependencies and SQL files only ----
FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production

COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY db ./db

USER node
EXPOSE 4000

HEALTHCHECK --interval=10s --timeout=3s --start-period=20s --retries=5 \
  CMD wget -qO- http://localhost:4000/health || exit 1

# Apply pending migrations (and seed an empty database), then start the API.
# Both steps are safe to repeat on every start.
CMD ["sh", "-c", "node dist/db/cli.js setup && exec node dist/server.js"]
