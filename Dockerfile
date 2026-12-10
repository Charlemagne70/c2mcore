# ---- Dépendances ----
FROM node:22-bookworm-slim AS deps
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json prisma.config.ts ./
COPY prisma ./prisma
RUN npm ci

# ---- Build du site ----
FROM deps AS build
COPY . .
RUN npx prisma generate && npx next build

# ---- Image du site (serveur Next autonome) ----
FROM node:22-bookworm-slim AS web
WORKDIR /app
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/public ./public
USER node
EXPOSE 3000
CMD ["node", "server.js"]

# ---- Image du worker + migrations (garde les sources et tsx) ----
FROM build AS worker
ENV NODE_ENV=production
USER node
CMD ["npm", "run", "worker"]
