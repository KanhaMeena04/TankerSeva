FROM node:22-alpine AS builder
WORKDIR /app
RUN corepack enable && corepack prepare pnpm@10.0.0 --activate
COPY package.json pnpm-workspace.yaml tsconfig.base.json ./
COPY packages ./packages
COPY apps/customer-web ./apps/customer-web
RUN pnpm install && pnpm --filter "./packages/*" build && pnpm --filter @tankerseva/customer-web build

FROM nginx:1.27-alpine
COPY --from=builder /app/apps/customer-web/dist /usr/share/nginx/html
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
