const express = require('express');
const mongoose = require('mongoose');
const defaultRoomController = require('../game/roomController');

const DB_STATES = {
    0: 'disconnected',
    1: 'connected',
    2: 'connecting',
    3: 'disconnecting'
};

function createHealthRoutes({
    roomStore = defaultRoomController.roomStore,
    getDbReadyState = () => mongoose.connection.readyState
} = {}) {
    const router = express.Router();

    // Liveness: confirma que o processo HTTP está saudável
    router.get('/health', (req, res) => {
        const readyState = getDbReadyState();
        const dbState = DB_STATES[readyState] || 'unknown';
        return res.status(200).json({
            success: true,
            status: 'ok',
            database: dbState,
            activeRooms: roomStore ? roomStore.size : 0,
            uptimeSeconds: Math.floor(process.uptime())
        });
    });

    // Readiness: confirma conectividade com o banco de dados
    router.get('/health/ready', (req, res) => {
        const readyState = getDbReadyState();
        const isConnected = readyState === 1;
        const statusCode = isConnected ? 200 : 503;

        return res.status(statusCode).json({
            success: isConnected,
            status: isConnected ? 'ready' : 'unavailable',
            database: DB_STATES[readyState] || 'unknown'
        });
    });

    return router;
}

const defaultRouter = createHealthRoutes();
defaultRouter.createHealthRoutes = createHealthRoutes;

module.exports = defaultRouter;
