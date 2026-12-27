FROM node:22-alpine AS base
WORKDIR /app
RUN corepack enable && corepack prepare pnpm@10.0.0 --activate

COPY package.json pnpm-workspace.yaml tsconfig.base.json ./
COPY packages/shared-constants/package.json ./packages/shared-constants/
COPY packages/shared-types/package.json ./packages/shared-types/
COPY packages/shared-schemas/package.json ./packages/shared-schemas/
COPY packages/api-client/package.json ./packages/api-client/
COPY backend/package.json ./backend/
COPY patches ./patches

RUN node -e "const fs=require('fs'),p=JSON.parse(fs.readFileSync('package.json','utf8')); if(p.pnpm) delete p.pnpm.patchedDependencies; fs.writeFileSync('package.json',JSON.stringify(p,null,2));"
RUN pnpm install --no-frozen-lockfile

COPY packages ./packages
COPY backend ./backend

RUN pnpm --filter "./packages/*" build && pnpm --filter @tankerseva/backend build

FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
COPY --from=base /app ./
EXPOSE 5000
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s CMD wget -qO- http://localhost:5000/health || exit 1
CMD ["node", "backend/dist/server.js"]
