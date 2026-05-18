// server.js
const express = require('express');
const mongoose = require('mongoose');
require('dotenv').config();
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const roomHandler = require('./sockets/roomHandler');
const rankingRoutes = require('./routes/rankingRoutes'); 

const app = express();
app.use(cors());
app.use(express.json());

// Acopla as rotas HTTP da API com o prefixo /api (gerando /api/ranking)
app.use('/api', rankingRoutes);

// Criação do servidor HTTP a partir do Express
const server = http.createServer(app);

// Inicialização do Socket.io
const io = new Server(server, {
    cors: {
        origin: process.env.FRONTEND_URL || "*", 
        methods: ["GET", "POST"]
    }
});

// Evento de conexão do WebSocket
io.on('connection', (socket) => {
    console.log(`[Socket] Novo jogador conectado: ${socket.id}`);
    roomHandler(io, socket);
});

// CONEXÃO COM O MONGODB ATLAS
const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/coup_game';
mongoose.connect(MONGO_URI, { dbName: 'coup_game' })
  .then(() => console.log('📦 Conectado ao MongoDB!'))
  .catch(err => console.error('❌ Erro ao conectar no MongoDB:', err));

const PORT = process.env.PORT || 3001;

server.listen(PORT, () => {
    console.log(`Servidor rodando na porta ${PORT}`);
});