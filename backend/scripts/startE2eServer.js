'use strict';

/**
 * Servidor de backend dedicado para testes E2E (Cap. 8 — isolamento de banco de teste):
 * executa a pilha real (Express + JWT + RBAC + Socket.IO + GameFacade + RankingObserver)
 * com adaptadores em memória (DIP), sem depender nem poluir o banco de produção.
 */
const http = require('http');
const { Server } = require('socket.io');
const { assertJwtSecretConfigured } = require('../utils/jwt');
const { createApp, resolveAllowedOrigins } = require('../app');
const { createAuthService } = require('../services/authService');
const { createRankingService } = require('../services/rankingService');
const { createInMemoryUserAdapter } = require('../adapters/inMemory/inMemoryUserAdapter');
const { createInMemoryRankingAdapter } = require('../adapters/inMemory/inMemoryRankingAdapter');
const { createGameFacade } = require('../game/GameFacade');
const { RankingObserver } = require('../game/events/RankingObserver');
const socketAuthMiddleware = require('../middlewares/socketAuthMiddleware');
const roomHandler = require('../sockets/roomHandler');

process.env.JWT_SECRET =
    process.env.JWT_SECRET || 'e2e-test-jwt-secret-key-at-least-32-bytes-long';
process.env.ADMIN_LOGIN = process.env.ADMIN_LOGIN || 'admin_e2e';
process.env.ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'AdminPassword123';
process.env.FRONTEND_URL =
    process.env.FRONTEND_URL || 'http://127.0.0.1:3000,http://localhost:3000';

assertJwtSecretConfigured();

async function start() {
    const userAdapter = createInMemoryUserAdapter();
    const rankingAdapter = createInMemoryRankingAdapter([
        { name: 'campeao_e2e', victories: 5 }
    ]);

    const authService = createAuthService({ userRepository: userAdapter });
    const rankingService = createRankingService({ rankingRepository: rankingAdapter });
    await authService.seedAdminIfConfigured();

    const gameFacade = createGameFacade({
        observers: [new RankingObserver(rankingService)]
    });

    const app = createApp({
        authService,
        rankingService,
        roomStore: gameFacade.roomStore,
        getDbReadyState: () => 1
    });

    const server = http.createServer(app);
    const io = new Server(server, {
        cors: {
            origin: resolveAllowedOrigins(),
            methods: ['GET', 'POST']
        }
    });

    io.use(socketAuthMiddleware);
    io.on('connection', (socket) => roomHandler(io, socket, gameFacade));

    const port = Number(process.env.PORT || 3001);
    server.listen(port, '127.0.0.1', () => {
        console.log(`[E2E Backend] Rodando em http://127.0.0.1:${port}`);
    });
}

start().catch((err) => {
    console.error('[E2E Backend] Falha ao iniciar:', err);
    process.exit(1);
});
