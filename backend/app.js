const express = require('express');
const cors = require('cors');
const rankingRoutes = require('./routes/rankingRoutes');
const healthRoutes = require('./routes/healthRoutes');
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

function createApp() {
    const app = express();
    const allowedOrigins = resolveAllowedOrigins();

    app.disable('x-powered-by');
    app.use(securityHeaders);
    app.use(cors({
        origin: allowedOrigins,
        methods: ['GET', 'POST']
    }));
    app.use(express.json({ limit: '16kb' }));

    // Rotas HTTP da API (/api/health, /api/health/ready, /api/ranking, /api/ranking/:name)
    app.use('/api', healthRoutes);
    app.use('/api', rankingRoutes);

    // Handlers padronizados de 404 e erros (incluindo JSON malformado -> 400)
    app.use(notFoundHandler);
    app.use(errorHandler);

    return app;
}

module.exports = { createApp, resolveAllowedOrigins };
