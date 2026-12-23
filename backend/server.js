// server.js
const mongoose = require('mongoose');
require('dotenv').config();
const http = require('http');
const { Server } = require('socket.io');
const { createApp, resolveAllowedOrigins } = require('./app');
const roomHandler = require('./sockets/roomHandler');

const app = createApp();

// Criação do servidor HTTP a partir do Express
const server = http.createServer(app);

// Inicialização do Socket.io com mesma política de CORS da API HTTP
const io = new Server(server, {
    cors: {
        origin: resolveAllowedOrigins(),
        methods: ['GET', 'POST']
    }
});

// Evento de conexão do WebSocket
io.on('connection', (socket) => {
    console.log(`[Socket] Novo jogador conectado: ${socket.id}`);
    roomHandler(io, socket);
});

// Conexão com o MongoDB (Atlas via .env, Mongo local do Docker Compose ou localhost)
const MONGO_URI = process.env.MONGO_URI || process.env.DEFAULT_MONGO_URI || 'mongodb://localhost:27017/coup_game';
mongoose.connect(MONGO_URI, { dbName: 'coup_game' })
    .then(() => console.log('📦 Conectado ao MongoDB!'))
    .catch((err) => console.error('❌ Erro ao conectar no MongoDB:', err));

const PORT = process.env.PORT || 3001;

server.listen(PORT, () => {
    console.log(`Servidor rodando na porta ${PORT}`);
});

// Encerramento gracioso ao receber sinais do Docker (docker stop -> SIGTERM)
function shutdown(signal) {
    console.log(`\n[Server] Recebido ${signal}. Encerrando conexões...`);
    io.close(() => {
        server.close(async () => {
            try {
                await mongoose.disconnect();
                console.log('[Server] Conexões encerradas com segurança.');
                process.exit(0);
            } catch (err) {
                console.error('[Server] Erro ao desconectar do MongoDB:', err);
                process.exit(1);
            }
        });
    });

    setTimeout(() => {
        console.error('[Server] Timeout no encerramento gracioso. Forçando saída.');
        process.exit(1);
    }, 10000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
