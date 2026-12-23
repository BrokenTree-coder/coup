# Estágio 1: instala apenas dependências de produção de forma reproduzível
FROM node:20.19-alpine AS deps

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

# Estágio 2: imagem final enxuta executada sem privilégios de root
FROM node:20.19-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production

COPY --from=deps --chown=node:node /app/node_modules ./node_modules
COPY --chown=node:node . .

USER node

EXPOSE 3001

ENTRYPOINT ["node", "server.js"]
