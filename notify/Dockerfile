FROM node:24-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY tsconfig.json ./
COPY src ./src
RUN npm run build

FROM node:24-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev && mkdir -p /app/data && chown -R node:node /app
COPY --from=build /app/dist ./dist
ENV NODE_ENV=production
ENV PORT=8787
ENV DB_PATH=/app/data/notify.db
USER node
EXPOSE 8787
CMD ["node", "dist/index.js"]
