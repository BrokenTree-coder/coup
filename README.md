# 🎭 Coup Online - Multiplayer Web Game

Uma implementação completa, em tempo real e baseada na web do clássico jogo de cartas de dedução e blefe, "Coup". Construído com uma arquitetura moderna orientada a eventos e microsserviços conteinerizados.

## 🚀 Visão Geral do Projeto

Este projeto é uma aplicação *Full-Stack* projetada para suportar múltiplas salas de jogo simultâneas com comunicação bidirecional em tempo real. A arquitetura de rede foi desenvolvida para garantir sincronia perfeita de estados entre dezenas de jogadores, resolvendo ações, contestações e bloqueios instantaneamente.

### ✨ Principais Funcionalidades

* **Virtual Tabletop (VTT) em Tempo Real:** Motor de jogo customizado via WebSockets para resolução instantânea de ações (Assassinar, Roubar, Taxar, etc.).
* **Sistema Dinâmico de Salas:** Criação de lobbies isolados com um *Garbage Collector* autônomo que destrói as instâncias na memória quando as salas são abandonadas, prevenindo *memory leaks*.
* **Persistência Global (Hall da Fama):** Registro de vitórias no MongoDB Atlas, com sistema de ranking atualizado em tempo real utilizando queries otimizadas.
* **Resiliência a Desconexões:** Tratamento automático de quedas de rede e reconexões contínuas sem quebrar o estado público da mesa.

---

## 🛠️ Stack Tecnológica

**Front-end (Client):**

* [Next.js](https://nextjs.org/) (React) - Interface de usuário modularizada e renderização otimizada.
* **SASS (Modules)** - Estilização isolada, fluida e com tema escuro imersivo.
* **Socket.io-client** - Comunicação instantânea com o servidor.

**Back-end (Server):**

* [Node.js](https://nodejs.org/) & [Express](https://expressjs.com/) - Servidor base e rotas RESTful para a API de Ranking.
* **Socket.io** - Gerenciador de eventos WebSocket para o fluxo de turnos.
* **MongoDB & Mongoose** - Banco de dados NoSQL na nuvem para persistência do Hall da Fama.
* **Arquitetura em Camadas:** Código estruturado sob o padrão de mercado (Routes, Controllers, Services, Repositories) para máxima manutenibilidade.

**DevOps:**

* [Docker](https://www.docker.com/) & **Docker Compose** - Orquestração de contêineres para padronização de ambientes de desenvolvimento e produção.

---

## ⚙️ Como Executar Localmente (Com Docker)

A aplicação está totalmente conteinerizada. A maneira mais fácil de rodar o projeto é utilizando o Docker Compose, que subirá automaticamente o Front-end e o Back-end em uma rede isolada.

### Pré-requisitos

* [Docker](https://docs.docker.com/get-docker/) e Docker Compose instalados.
* *(Opcional)* Um cluster no MongoDB Atlas — caso não configure `MONGO_URI`, o Docker Compose sobe automaticamente um contêiner `mongo:7.0` com volume persistente (`mongo_data`).

### Passo a Passo

1. **Clone o repositório:**

   ```bash
   git clone https://github.com/SEU_USUARIO/NOME_DO_REPOSITORIO.git
   cd NOME_DO_REPOSITORIO
   ```

2. **Configure as Variáveis de Ambiente:**

   Use os modelos [backend/.env.example](backend/.env.example) e [frontend/.env.example](frontend/.env.example). Crie `backend/.env` definindo obrigatoriamente `JWT_SECRET` (mínimo de 32 bytes; o servidor recusa iniciar sem isso):

   ```env
   PORT=3001
   FRONTEND_URL=http://localhost:3000
   JWT_SECRET=substitua-por-um-segredo-aleatorio-de-no-minimo-32-bytes
   # Opcional: se omitida no Docker Compose, usa o Mongo local (mongo:7.0 + volume mongo_data)
   # MONGO_URI=mongodb+srv://<usuario>:<senha>@cluster0.xxxxx.mongodb.net/coup_game?retryWrites=true&w=majority
   # Opcional: cria uma conta administradora inicial ao conectar no banco
   # ADMIN_LOGIN=admin
   # ADMIN_PASSWORD=senha-forte-aqui
   ```

3. **Suba os Contêineres:**

   Na raiz do projeto (onde está o `docker-compose.yml`), execute:

   ```bash
   docker compose up --build -d
   ```

4. **Acesse a Aplicação:**

   * O Jogo (Front-end) estará disponível em: `http://127.0.0.1:3000`
   * A API (Back-end) estará disponível em: `http://127.0.0.1:3001`
   * **Autenticação & RBAC:**
     * Públicos: `GET /api/health`, `GET /api/health/ready`, `POST /api/auth/register`, `POST /api/auth/login`
     * Autenticados (`Authorization: Bearer <token>`): `GET /api/auth/me`, `GET /api/ranking`, `GET /api/ranking/:name` e handshake WebSocket (`auth: { token }`)
     * Administrativos (`role: admin`): `POST /api/ranking`, `PUT /api/ranking/:name`, `PATCH /api/ranking/:name`, `DELETE /api/ranking/:name`, `DELETE /api/ranking`

> **Nota de arquitetura (Persistência vs. Memória):** o Hall da Fama é persistido no MongoDB (via volume Docker `mongo_data` ou Atlas), sobrevivendo a reinícios e recriações de contêineres. Já o estado das salas de jogo em andamento (`rooms`) reside na memória do processo Node.js (volátil em reinícios e limitado a uma única réplica até eventual adoção de um store externo como Redis).

---

## 🛑 Comandos Úteis

* **Parar a aplicação:**

```bash
  docker-compose down
  ```

* **Limpar o Ranking:** use a rota administrativa `DELETE /api/ranking` (com JWT de `role: admin`) ou, via CLI no back-end:

  ```bash
  node utils/resetRanking.js
  ```

* **Testes Automatizados & Cobertura (Backend):**

  ```bash
  cd backend
  npm test                # Unidade + Integração (HTTP/Socket.IO) + Fuzz Testing
  npm run test:coverage   # Valida cobertura mínima (linhas >= 80%, branches >= 75%)
  ```

* **Lint, Build e E2E (Frontend):**

  ```bash
  cd frontend
  npm run lint -- --max-warnings=0
  npm run build
  # Spec E2E com seletores data-cy disponível em frontend/cypress/e2e/coup.cy.js
  ```

* **Benchmark de Desempenho:**

  ```bash
  node --expose-gc benchmarks/run_baseline.js
  ```

---
**Desenvolvido por Jean Lucas de A. Lima.**
