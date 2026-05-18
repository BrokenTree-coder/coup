FROM node:20-alpine

WORKDIR /app

COPY package*.json ./

RUN npm install

COPY . .

RUN npm run build

EXPOSE 3000

# Inicia a aplicação em modo de produção
CMD ["npm", "run", "start"]