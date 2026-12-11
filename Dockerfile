FROM node:24-alpine AS build
WORKDIR /app
ARG VITE_SITE_URL
ENV VITE_SITE_URL=$VITE_SITE_URL
RUN corepack enable
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm build

FROM node:24-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/.output ./
EXPOSE 3000
CMD ["node", "server/index.mjs"]
