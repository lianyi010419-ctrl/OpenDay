FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package*.json ./
COPY teamflow/web/package*.json ./teamflow/web/
RUN npm ci && npm --prefix teamflow/web ci
COPY . .
RUN npm run build && npm prune --omit=dev

FROM node:24-bookworm-slim
WORKDIR /app
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/boardroom/dist ./boardroom/dist
COPY --from=build /app/teamflow/web/dist ./teamflow/web/dist
COPY db.js server.js package.json ./
COPY teamflow/api.js ./teamflow/
COPY boardroom/api.js ./boardroom/
COPY doclens ./doclens
COPY portfolio-web ./portfolio-web
COPY public ./public
RUN mkdir /data && chown node:node /data
USER node
ENV HOST=0.0.0.0 DATA_DIR=/data
EXPOSE 3000
CMD ["node","server.js"]
