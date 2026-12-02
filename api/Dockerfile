FROM node:24-bookworm-slim AS deps
WORKDIR /app
# Prisma's schema engine needs the OpenSSL CLI to detect the runtime correctly.
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
# Nest CLI's dev peer range conflicts with the pinned TypeScript; relax peer resolution.
RUN npm ci --legacy-peer-deps
COPY prisma.config.ts ./
COPY prisma ./prisma
# prisma.config.ts resolves DATABASE_URL at load time; generate does not connect.
ENV DATABASE_URL=postgresql://build:build@localhost:5432/build
RUN npx prisma generate

FROM deps AS build
COPY tsconfig.json tsconfig.build.json nest-cli.json ./
COPY src ./src
COPY scripts ./scripts
RUN npm run build

FROM deps AS tools
COPY tsconfig.json tsconfig.build.json nest-cli.json ./
COPY src ./src
COPY scripts ./scripts

FROM node:24-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
# Nest CLI's dev peer range conflicts with the pinned TypeScript; omit-dev still
# resolves dev peers, so relax peer resolution for the production tree.
RUN npm ci --omit=dev --legacy-peer-deps
COPY --from=build /app/dist ./dist
RUN mkdir -p /data/uploads && chown -R node:node /data
USER node
EXPOSE 3002
CMD ["node", "dist/main.js"]
