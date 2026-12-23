FROM node:26-slim AS build
# Node 25+ images no longer ship corepack.
RUN npm install -g pnpm@10.28.1
WORKDIR /repo
COPY . .
RUN pnpm install --frozen-lockfile && pnpm turbo run build --filter=@open-lms/api... \
 && pnpm deploy --filter=@open-lms/api --prod --legacy /out

FROM node:26-slim
WORKDIR /app
COPY --from=build /out .
USER node
EXPOSE 4000
CMD ["node", "--import", "./dist/instrument.js", "dist/index.js"]
