FROM node:24-alpine

WORKDIR /app

ENV NODE_ENV=production \
    PORT=4000

COPY package*.json ./
RUN npm ci --omit=dev

COPY src ./src

RUN chown -R node:node /app
USER node

EXPOSE 4000

HEALTHCHECK --interval=15s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:4000/api/health').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "src/server.js"]
