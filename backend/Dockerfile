# imagem oficial e leve do Node.js
FROM node:20-alpine

WORKDIR /app

# Copia os ficheiros de dependências primeiro (para otimizar o cache do Docker)
COPY package*.json ./

RUN npm install --production

COPY . .

EXPOSE 3001

# Comando para iniciar o servidor
CMD ["node", "server.js"]