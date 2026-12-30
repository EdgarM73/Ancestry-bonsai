# Docker-Version von Ancestry Bonsai, siehe docs/Docker.md

FROM node:26-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
# Ohne Skripte: Electron würde sonst sein Programm herunterladen, das hier niemand braucht.
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY tsconfig.node.json tsconfig.web.json vite.server.config.mts electron.vite.config.ts vite.mobile.mts ./
COPY src ./src
RUN npm run build:server \
  && npm prune --omit=dev --ignore-scripts --no-audit --no-fund \
  && rm -rf node_modules/better-sqlite3/deps node_modules/better-sqlite3/src

FROM node:26-bookworm-slim
ENV NODE_ENV=production \
    LISTEN_ADDRESS=* \
    PORT=8080 \
    DATA_DIR=/var/lib/ancestry-bonsai
WORKDIR /app
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/out-server ./
# Die einzigen Stammbäume im Image: erfundene Figuren für die Demo.
COPY test/beispiele/mittelerde.ged test/beispiele/star-wars.ged test/beispiele/game-of-thrones.ged ./demo/
RUN mkdir -p /var/lib/ancestry-bonsai && chown node:node /var/lib/ancestry-bonsai
USER node
VOLUME /var/lib/ancestry-bonsai
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --start-interval=2s \
  CMD ["node", "-e", "fetch('http://127.0.0.1:'+process.env.PORT+'/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
CMD ["node", "main.mjs"]
