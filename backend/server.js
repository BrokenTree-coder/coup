// server.js
const mongoose = require('mongoose');
require('dotenv').config();
const http = require('http');
const { Server } = require('socket.io');
const { assertJwtSecretConfigured } = require('./utils/jwt');
const { createApp, resolveAllowedOrigins } = require('./app');
const socketAuthMiddleware = require('./middlewares/socketAuthMiddleware');
const authService = require('./services/authService');
const roomHandler = require('./sockets/roomHandler');

// Fail-fast no startup se JWT_SECRET estiver ausente ou menor que 32 bytes
assertJwtSecretConfigured();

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

// Middleware de autenticação JWT obrigatório no handshake WebSocket
io.use(socketAuthMiddleware);

// Evento de conexão do WebSocket (apenas clientes autenticados chegam aqui)
io.on('connection', (socket) => {
    console.log(`[Socket] Jogador autenticado conectado: ${socket.user.login} (${socket.id})`);
    roomHandler(io, socket);
});

// Conexão com o MongoDB (Atlas via .env, Mongo local do Docker Compose ou localhost)
const MONGO_URI = process.env.MONGO_URI || process.env.DEFAULT_MONGO_URI || 'mongodb://localhost:27017/coup_game';
mongoose.connect(MONGO_URI, { dbName: 'coup_game' })
    .then(async () => {
        console.log('📦 Conectado ao MongoDB!');
        await authService.seedAdminIfConfigured();
    })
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
