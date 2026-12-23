const express = require('express');
const cors = require('cors');
const { createAuthService } = require('./services/authService');
const { createRankingService } = require('./services/rankingService');
const { createAuthController } = require('./controllers/authController');
const { createRankingController } = require('./controllers/rankingController');
const { createAuthRoutes } = require('./routes/authRoutes');
const { createRankingRoutes } = require('./routes/rankingRoutes');
const { createHealthRoutes } = require('./routes/healthRoutes');
const securityHeaders = require('./middlewares/securityHeaders');
const notFoundHandler = require('./middlewares/notFoundHandler');
const errorHandler = require('./middlewares/errorHandler');

function resolveAllowedOrigins(rawOrigin = process.env.FRONTEND_URL) {
    if (!rawOrigin) {
        return ['http://localhost:3000', 'http://127.0.0.1:3000'];
    }
    if (rawOrigin.trim() === '*') {
        return '*';
    }
    return rawOrigin
        .split(',')
        .map((origin) => origin.trim())
        .filter(Boolean);
}

/**
 * Monta a aplicação Express com Inversão de Dependência (DIP):
 * recebe adaptadores de persistência e store opcionais (padrão: Mongoose + RoomStore global).
 */
function createApp({
    userRepository,
    rankingRepository,
    authService,
    rankingService,
    roomStore,
    getDbReadyState
} = {}) {
    const app = express();
    const allowedOrigins = resolveAllowedOrigins();

    const resolvedAuthService = authService || createAuthService({ userRepository });
    const resolvedRankingService = rankingService || createRankingService({ rankingRepository });
    const authController = createAuthController({ authService: resolvedAuthService });
    const rankingController = createRankingController({ rankingService: resolvedRankingService });

    app.disable('x-powered-by');
    app.use(securityHeaders);
    app.use(cors({
        origin: allowedOrigins,
        methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
        allowedHeaders: ['Content-Type', 'Authorization']
    }));
    app.use(express.json({ limit: '16kb' }));

    // Rotas HTTP da API
    app.use('/api', createHealthRoutes({ roomStore, getDbReadyState }));
    app.use('/api', createAuthRoutes({ authController }));
    app.use('/api', createRankingRoutes({ rankingController }));

    // Handlers padronizados de 404 e erros (incluindo JSON malformado -> 400)
    app.use(notFoundHandler);
    app.use(errorHandler);

    return app;
}

module.exports = { createApp, resolveAllowedOrigins };
