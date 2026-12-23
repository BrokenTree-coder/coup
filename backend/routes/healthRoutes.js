const express = require('express');
const mongoose = require('mongoose');
const roomController = require('../game/roomController');

const router = express.Router();

const DB_STATES = {
    0: 'disconnected',
    1: 'connected',
    2: 'connecting',
    3: 'disconnecting'
};

// Liveness: confirma que o processo HTTP está saudável
router.get('/health', (req, res) => {
    const dbState = DB_STATES[mongoose.connection.readyState] || 'unknown';
    return res.status(200).json({
        success: true,
        status: 'ok',
        database: dbState,
        activeRooms: roomController.rooms.size,
        uptimeSeconds: Math.floor(process.uptime())
    });
});

// Readiness: confirma conectividade com o banco de dados
router.get('/health/ready', (req, res) => {
    const isConnected = mongoose.connection.readyState === 1;
    const statusCode = isConnected ? 200 : 503;

    return res.status(statusCode).json({
        success: isConnected,
        status: isConnected ? 'ready' : 'unavailable',
        database: DB_STATES[mongoose.connection.readyState] || 'unknown'
    });
});

module.exports = router;
