'use strict';

const { describe, test, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const http = require('http');
const { Server } = require('socket.io');
const { io: Client } = require('socket.io-client');
const { signToken } = require('../../utils/jwt');
const socketAuthMiddleware = require('../../middlewares/socketAuthMiddleware');
const { createGameFacade } = require('../../game/GameFacade');
const roomHandler = require('../../sockets/roomHandler');

describe('Integração Socket.IO (Handshake JWT + Fluxo em Tempo Real + Anti-Sequestro)', () => {
    let server;
    let io;
    let url;
    let game;
    let openClients;
    let savedSecret;

    beforeEach(async () => {
        savedSecret = process.env.JWT_SECRET;
        process.env.JWT_SECRET = 'socket-integration-jwt-secret-32-bytes-ok';
        openClients = [];
        game = createGameFacade({ observers: [] });

        server = http.createServer();
        io = new Server(server, { cors: { origin: '*' } });
        io.use(socketAuthMiddleware);
        io.on('connection', (socket) => roomHandler(io, socket, game));

        await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
        url = `http://127.0.0.1:${server.address().port}`;
    });

    afterEach(async () => {
        for (const client of openClients) {
            client.disconnect();
        }
        await new Promise((resolve) => io.close(resolve));
        game.clearAll();
        if (savedSecret === undefined) delete process.env.JWT_SECRET;
        else process.env.JWT_SECRET = savedSecret;
    });

    function connectAs(login, role = 'user') {
        const token = signToken({ sub: login, role });
        return new Promise((resolve, reject) => {
            const client = Client(url, {
                transports: ['websocket'],
                auth: { token },
                reconnection: false,
                forceNew: true
            });
            openClients.push(client);
            client.once('connect', () => resolve(client));
            client.once('connect_error', reject);
        });
    }

    function emitAck(client, event, ...args) {
        return new Promise((resolve) => client.emit(event, ...args, resolve));
    }

    function waitForEvent(client, event) {
        return new Promise((resolve) => client.once(event, resolve));
    }

    test('rejeita conexão WebSocket sem JWT ou com token inválido (UNAUTHORIZED)', async () => {
        await new Promise((resolve, reject) => {
            const client = Client(url, { transports: ['websocket'], reconnection: false });
            openClients.push(client);
            client.once('connect', () => reject(new Error('Conexão sem token não deveria ser aceita')));
            client.once('connect_error', (err) => {
                assert.equal(err.message, 'UNAUTHORIZED');
                resolve();
            });
        });
    });

    test('fluxo completo de sala: criar, entrar sem vazar socketId, iniciar, jogar RENDA/TAXA/TROCAR e reconectar', async () => {
        const jean = await connectAs('jean');
        const maria = await connectAs('maria');

        const created = await emitAck(jean, 'create_room');
        assert.equal(created.success, true);
        assert.equal(created.room.players[0].name, 'jean');
        assert.equal(created.room.players[0].socketId, undefined);

        const roomId = created.room.id;
        const lobbyUpdatedPromise = waitForEvent(jean, 'lobby_updated');
        const joined = await emitAck(maria, 'join_room', roomId);
        const lobbyUpdated = await lobbyUpdatedPromise;

        assert.equal(joined.success, true);
        assert.equal(lobbyUpdated.players.length, 2);
        assert.equal(lobbyUpdated.players[1].socketId, undefined);

        // Iniciar partida (cada jogador recebe sua própria mão secreta)
        const jeanStartP = waitForEvent(jean, 'game_started');
        const mariaStartP = waitForEvent(maria, 'game_started');
        const startAck = await emitAck(jean, 'start_game', roomId);
        const [jeanStart, mariaStart] = await Promise.all([jeanStartP, mariaStartP]);

        assert.equal(startAck.success, true);
        assert.equal(jeanStart.privateState.influences.length, 2);
        assert.equal(mariaStart.privateState.influences.length, 2);

        // Turno 1: Jean executa RENDA (imediata)
        const rendaBroadcastP = waitForEvent(maria, 'action_executed_immediately');
        const rendaAck = await emitAck(jean, 'declare_action', { roomId, actionId: 'RENDA' });
        const rendaEvent = await rendaBroadcastP;
        assert.equal(rendaAck.success, true);
        assert.equal(rendaEvent.publicState.players[0].coins, 3);

        // Turno 2: Maria declara TAXA -> Jean permite -> consenso executa
        const declaredP = waitForEvent(jean, 'action_declared');
        await emitAck(maria, 'declare_action', { roomId, actionId: 'TAXA' });
        const declared = await declaredP;
        assert.equal(declared.actionDetails.canBeChallenged, true);

        const consensusP = waitForEvent(maria, 'action_executed_by_consensus');
        await emitAck(jean, 'allow_action', roomId);
        const consensus = await consensusP;
        assert.equal(consensus.publicState.players[1].coins, 5);

        // Segurança na reconexão: Maria tenta sequestrar sessão do Jean -> rejeitado!
        const hijack = await emitAck(maria, 'reconnect_player', {
            roomId,
            playerId: created.playerId
        });
        assert.equal(hijack.success, false);

        // Jean reconecta legitimamente em novo socket e recebe sync_state
        const jeanReconnected = await connectAs('jean');
        const syncP = waitForEvent(jeanReconnected, 'sync_state');
        const recAck = await emitAck(jeanReconnected, 'reconnect_player', {
            roomId,
            playerId: created.playerId
        });
        const synced = await syncP;

        assert.equal(recAck.success, true);
        assert.equal(synced.privateState.influences.length, 2);
        assert.equal(synced.publicState.state, 'IN_PROGRESS');
    });
});
