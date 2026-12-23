#!/usr/bin/env node
'use strict';

const path = require('path');
const fs = require('fs');
const zlib = require('zlib');
const http = require('http');
const { performance, monitorEventLoopDelay } = require('perf_hooks');

const PROJECT_ROOT = path.resolve(__dirname, '..');
const BACKEND_ROOT = path.join(PROJECT_ROOT, 'backend');
const FRONTEND_ROOT = path.join(PROJECT_ROOT, 'frontend');

// Resolve dependencies from backend/node_modules
const { Server } = require(path.join(BACKEND_ROOT, 'node_modules/socket.io'));
const { io: Client } = require(path.join(BACKEND_ROOT, 'node_modules/socket.io-client'));

// Ensure a deterministic >= 32-byte JWT secret for authenticated Socket.IO benchmarks
if (!process.env.JWT_SECRET || Buffer.byteLength(process.env.JWT_SECRET, 'utf8') < 32) {
    process.env.JWT_SECRET = 'benchmark-jwt-secret-key-at-least-32-bytes-long';
}

// Stub rankingService before loading roomController so benchmarks don't hit MongoDB
const rankingServicePath = require.resolve(path.join(BACKEND_ROOT, 'services/rankingService'));
require.cache[rankingServicePath] = {
    id: rankingServicePath,
    filename: rankingServicePath,
    loaded: true,
    exports: {
        saveVictory: async () => ({ name: 'stub', victories: 1 }),
        getTopPlayers: async () => [],
    },
};

const { generateDeck } = require(path.join(BACKEND_ROOT, 'game/deck'));
const { signToken } = require(path.join(BACKEND_ROOT, 'utils/jwt'));
const socketAuthMiddleware = require(path.join(BACKEND_ROOT, 'middlewares/socketAuthMiddleware'));
const roomController = require(path.join(BACKEND_ROOT, 'game/roomController'));
const roomHandler = require(path.join(BACKEND_ROOT, 'sockets/roomHandler'));

function percentile(sorted, p) {
    if (sorted.length === 0) return 0;
    const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
    return sorted[idx];
}

function summarizeMs(samples) {
    const sorted = [...samples].sort((a, b) => a - b);
    const sum = sorted.reduce((acc, v) => acc + v, 0);
    return {
        count: sorted.length,
        avgMs: Number((sum / sorted.length).toFixed(4)),
        p50Ms: Number(percentile(sorted, 50).toFixed(4)),
        p95Ms: Number(percentile(sorted, 95).toFixed(4)),
        p99Ms: Number(percentile(sorted, 99).toFixed(4)),
        maxMs: Number((sorted[sorted.length - 1] || 0).toFixed(4)),
    };
}

function clearAllRoomTimers() {
    for (const [, room] of roomController.rooms.entries()) {
        if (room.timerId) clearTimeout(room.timerId);
        if (room.gcTimerId) clearTimeout(room.gcTimerId);
    }
    roomController.rooms.clear();
}

// ---------------------------------------------------------------------------
// 1. Engine Microbenchmarks
// ---------------------------------------------------------------------------
function benchDeck() {
    const iters = 50000;
    const t0 = performance.now();
    for (let i = 0; i < iters; i++) {
        generateDeck(6);
    }
    const elapsed6 = performance.now() - t0;

    const t1 = performance.now();
    for (let i = 0; i < iters; i++) {
        generateDeck(10);
    }
    const elapsed10 = performance.now() - t1;

    return {
        iterations: iters,
        deck6PlayersOpsPerSec: Math.round((iters / elapsed6) * 1000),
        deck10PlayersOpsPerSec: Math.round((iters / elapsed10) * 1000),
        deck6AvgUs: Number(((elapsed6 * 1000) / iters).toFixed(2)),
        deck10AvgUs: Number(((elapsed10 * 1000) / iters).toFixed(2)),
    };
}

function benchGameLifecycle() {
    clearAllRoomTimers();
    const games = 2000;
    const gameLatencies = [];
    const origLog = console.log;
    console.log = () => {};

    const tAll = performance.now();
    for (let g = 0; g < games; g++) {
        const t0 = performance.now();
        const c = roomController.createRoom('P1', `s1_${g}`);
        const roomId = c.roomId;
        roomController.joinRoom(roomId, 'P2', `s2_${g}`);
        roomController.joinRoom(roomId, 'P3', `s3_${g}`);
        roomController.joinRoom(roomId, 'P4', `s4_${g}`);
        roomController.startGame(roomId, `s1_${g}`);

        const room = roomController.rooms.get(roomId);
        const [pl1, pl2, pl3, pl4] = room.players;

        // Deterministic setup for full mechanics exercise
        pl1.coins = 3;
        pl1.influences = ['Assassino', 'Duque'];
        pl2.coins = 2;
        pl2.influences = ['Capitao', 'Embaixador'];
        pl3.coins = 2;
        pl3.influences = ['Duque', 'Condessa'];
        pl4.coins = 7;
        pl4.influences = ['Embaixador', 'Capitao'];

        // Turn 1: P1 TAXA -> everyone allows -> resolves
        roomController.declareAction(roomId, pl1.socketId, 'TAXA');
        roomController.allowAction(roomId, pl2.socketId);
        roomController.allowAction(roomId, pl3.socketId);
        roomController.allowAction(roomId, pl4.socketId);
        roomController.resolvePendingAction(roomId);

        // Turn 2: P2 ROUBAR P1 -> P1 challenges -> P2 proves Capitao -> P1 reveals Duque
        roomController.declareAction(roomId, pl2.socketId, 'ROUBAR', pl1.id);
        roomController.challengeAction(roomId, pl1.socketId);
        roomController.revealInfluence(roomId, pl1.socketId, 'Duque');

        // Turn 3: P3 RENDA (immediate)
        roomController.declareAction(roomId, pl3.socketId, 'RENDA');

        // Turn 4: P4 GOLPE_DE_ESTADO on P1 guessing Assassino -> P1 dies
        roomController.declareAction(roomId, pl4.socketId, 'GOLPE_DE_ESTADO', pl1.id, 'Assassino');

        // Turn 5: P2 TROCAR -> P3 & P4 allow -> resolve -> exchange
        roomController.declareAction(roomId, pl2.socketId, 'TROCAR');
        roomController.allowAction(roomId, pl3.socketId);
        roomController.allowAction(roomId, pl4.socketId);
        const ex = roomController.resolvePendingAction(roomId);
        const allCards = [...pl2.influences, ...ex.drawnCards];
        roomController.resolveExchange(roomId, pl2.socketId, allCards.slice(0, 2), allCards.slice(2, 4));

        // Cleanup via disconnect (triggers GC)
        roomController.disconnectPlayerBySocket(pl1.socketId);
        roomController.disconnectPlayerBySocket(pl2.socketId);
        roomController.disconnectPlayerBySocket(pl3.socketId);
        roomController.disconnectPlayerBySocket(pl4.socketId);

        gameLatencies.push(performance.now() - t0);
    }
    const totalMs = performance.now() - tAll;
    console.log = origLog;

    const leftoverRooms = roomController.rooms.size;
    clearAllRoomTimers();

    return {
        simulatedGames: games,
        totalMs: Number(totalMs.toFixed(2)),
        gamesPerSec: Math.round((games / totalMs) * 1000),
        perGameLatency: summarizeMs(gameLatencies),
        leftoverRoomsAfterGC: leftoverRooms,
    };
}

// ---------------------------------------------------------------------------
// 2. Scaling & Memory Benchmark (Disconnect O(R*P) & Memory per Room)
// ---------------------------------------------------------------------------
function benchScalingAndMemory() {
    clearAllRoomTimers();
    const origLog = console.log;
    console.log = () => {};

    const results = [];
    for (const roomCount of [100, 1000, 5000]) {
        clearAllRoomTimers();
        if (global.gc) global.gc();
        const memBefore = process.memoryUsage();

        const created = [];
        const tCreate0 = performance.now();
        for (let r = 0; r < roomCount; r++) {
            const hostSock = `host_${roomCount}_${r}`;
            const c = roomController.createRoom(`Host${r}`, hostSock);
            const sockets = [hostSock];
            for (let p = 1; p < 6; p++) {
                const s = `p${p}_${roomCount}_${r}`;
                roomController.joinRoom(c.roomId, `P${p}_${r}`, s);
                sockets.push(s);
            }
            roomController.startGame(c.roomId, hostSock);
            created.push({ roomId: c.roomId, sockets });
        }
        const createMs = performance.now() - tCreate0;
        const memPeak = process.memoryUsage();

        // Measure worst-case disconnect lookups (last rooms first)
        const disconnectSamples = [];
        const sampleCount = Math.min(200, roomCount);
        for (let i = 0; i < sampleCount; i++) {
            const target = created[roomCount - 1 - i];
            const t0 = performance.now();
            roomController.disconnectPlayerBySocket(target.sockets[5]);
            disconnectSamples.push(performance.now() - t0);
        }

        // Disconnect everyone to measure full cleanup
        for (const item of created) {
            for (const s of item.sockets) {
                roomController.disconnectPlayerBySocket(s);
            }
        }
        const roomsRemaining = roomController.rooms.size;
        clearAllRoomTimers();

        results.push({
            roomCount,
            playersTotal: roomCount * 6,
            createAndStartTotalMs: Number(createMs.toFixed(2)),
            heapDeltaMB: Number(((memPeak.heapUsed - memBefore.heapUsed) / (1024 * 1024)).toFixed(2)),
            kbPerRoomApprox: Number((((memPeak.heapUsed - memBefore.heapUsed) / 1024) / roomCount).toFixed(2)),
            disconnectWorstCaseLookup: summarizeMs(disconnectSamples),
            roomsRemainingAfterAllDisconnect: roomsRemaining,
        });
    }

    console.log = origLog;
    return results;
}

// ---------------------------------------------------------------------------
// 3. Socket.IO Real-Time Latency, Payload & Concurrency Benchmark
// ---------------------------------------------------------------------------
async function benchSocketIO() {
    clearAllRoomTimers();
    const origLog = console.log;
    console.log = () => {};

    const server = http.createServer();
    const io = new Server(server, { cors: { origin: '*' } });
    io.use(socketAuthMiddleware);
    io.on('connection', (socket) => {
        roomHandler(io, socket);
    });

    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const port = server.address().port;
    const url = `http://127.0.0.1:${port}`;

    const eld = monitorEventLoopDelay({ resolution: 10 });
    eld.enable();

    const payloadSizes = {};
    function recordPayload(event, data) {
        const bytes = Buffer.byteLength(JSON.stringify(data || {}), 'utf8');
        if (!payloadSizes[event]) payloadSizes[event] = [];
        payloadSizes[event].push(bytes);
    }

    function connectClient(login) {
        const token = signToken({ sub: login, role: 'user' });
        return new Promise((resolve, reject) => {
            const client = Client(url, {
                transports: ['websocket'],
                auth: { token },
                reconnection: false,
                forceNew: true,
            });
            client.once('connect', () => resolve(client));
            client.once('connect_error', reject);
        });
    }

    function emitAck(client, event, ...args) {
        return new Promise((resolve) => {
            const t0 = performance.now();
            client.emit(event, ...args, (res) => {
                resolve({ res, ms: performance.now() - t0 });
            });
        });
    }

    const rttCreate = [];
    const rttJoin = [];
    const rttStart = [];
    const rttRenda = [];
    const rttTaxaAndConsensus = [];

    const CONCURRENT_ROOMS = 20;
    const PLAYERS_PER_ROOM = 4;
    const TURNS_PER_ROOM = 5;

    const tBench0 = performance.now();

    async function runRoom(roomIdx) {
        const logins = Array.from({ length: PLAYERS_PER_ROOM }, (_, p) =>
            p === 0 ? `Host_${roomIdx}` : `P${p}_${roomIdx}`
        );
        const clients = await Promise.all(logins.map((login) => connectClient(login)));

        const cRes = await emitAck(clients[0], 'create_room');
        rttCreate.push(cRes.ms);
        recordPayload('create_room:ack', cRes.res);
        const roomId = cRes.res.room.id;

        for (let p = 1; p < PLAYERS_PER_ROOM; p++) {
            const jRes = await emitAck(clients[p], 'join_room', roomId);
            rttJoin.push(jRes.ms);
            recordPayload('join_room:ack', jRes.res);
        }

        const startedPromises = clients.map(
            (c) => new Promise((res) => c.once('game_started', (d) => { recordPayload('game_started', d); res(d); }))
        );
        const sRes = await emitAck(clients[0], 'start_game', roomId);
        rttStart.push(sRes.ms);
        await Promise.all(startedPromises);

        // Run turns: alternating RENDA (immediate) and TAXA (reactive + consensus)
        for (let t = 0; t < TURNS_PER_ROOM; t++) {
            const actorIdx = t % PLAYERS_PER_ROOM;
            const actor = clients[actorIdx];

            if (t % 2 === 0) {
                const immPromises = clients.map(
                    (c) => new Promise((res) => c.once('action_executed_immediately', (d) => {
                        recordPayload('action_executed_immediately', d);
                        res(d);
                    }))
                );
                const t0 = performance.now();
                await emitAck(actor, 'declare_action', { roomId, actionId: 'RENDA' });
                await Promise.all(immPromises);
                rttRenda.push(performance.now() - t0);
            } else {
                const declPromises = clients.map(
                    (c) => new Promise((res) => c.once('action_declared', (d) => {
                        recordPayload('action_declared', d);
                        res(d);
                    }))
                );
                const consPromises = clients.map(
                    (c) => new Promise((res) => c.once('action_executed_by_consensus', (d) => {
                        recordPayload('action_executed_by_consensus', d);
                        res(d);
                    }))
                );

                const t0 = performance.now();
                await emitAck(actor, 'declare_action', { roomId, actionId: 'TAXA' });
                await Promise.all(declPromises);

                // All other players allow
                for (let o = 0; o < PLAYERS_PER_ROOM; o++) {
                    if (o === actorIdx) continue;
                    await emitAck(clients[o], 'allow_action', roomId);
                }
                await Promise.all(consPromises);
                rttTaxaAndConsensus.push(performance.now() - t0);
            }
        }

        clients.forEach((c) => c.disconnect());
    }

    await Promise.all(Array.from({ length: CONCURRENT_ROOMS }, (_, i) => runRoom(i)));
    const totalBenchMs = performance.now() - tBench0;

    // Give disconnect events a brief moment to fire
    await new Promise((r) => setTimeout(r, 150));
    const roomsLeftAfterSocketDisconnect = roomController.rooms.size;

    eld.disable();
    await new Promise((resolve) => io.close(resolve));
    clearAllRoomTimers();
    console.log = origLog;

    const avgPayloadBytes = {};
    for (const [k, arr] of Object.entries(payloadSizes)) {
        const avg = arr.reduce((a, b) => a + b, 0) / arr.length;
        avgPayloadBytes[k] = Math.round(avg);
    }

    return {
        concurrentRooms: CONCURRENT_ROOMS,
        concurrentClients: CONCURRENT_ROOMS * PLAYERS_PER_ROOM,
        turnsPerRoom: TURNS_PER_ROOM,
        totalElapsedMs: Number(totalBenchMs.toFixed(2)),
        rttCreateRoom: summarizeMs(rttCreate),
        rttJoinRoom: summarizeMs(rttJoin),
        rttStartGame: summarizeMs(rttStart),
        e2eRendaBroadcast: summarizeMs(rttRenda),
        e2eTaxaConsensusCycle: summarizeMs(rttTaxaAndConsensus),
        eventLoopDelayMs: {
            mean: Number((eld.mean / 1e6).toFixed(3)),
            p95: Number((eld.percentile(95) / 1e6).toFixed(3)),
            p99: Number((eld.percentile(99) / 1e6).toFixed(3)),
            max: Number((eld.max / 1e6).toFixed(3)),
        },
        avgPayloadBytes,
        roomsLeftAfterSocketDisconnect,
    };
}

// ---------------------------------------------------------------------------
// 4. Frontend Build Bundle Analysis
// ---------------------------------------------------------------------------
function analyzeFrontendBundle() {
    const staticDir = path.join(FRONTEND_ROOT, '.next/static');
    if (!fs.existsSync(staticDir)) {
        return { error: '.next/static not found (run `npm run build` inside frontend/)' };
    }

    const files = [];
    function walk(dir) {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
            const full = path.join(dir, entry.name);
            if (entry.isDirectory()) walk(full);
            else files.push(full);
        }
    }
    walk(staticDir);

    let jsRaw = 0, jsGzip = 0, jsCount = 0;
    let cssRaw = 0, cssGzip = 0, cssCount = 0;
    const largestChunks = [];

    for (const f of files) {
        const buf = fs.readFileSync(f);
        const gz = zlib.gzipSync(buf).length;
        const rel = path.relative(staticDir, f);
        if (f.endsWith('.js')) {
            jsRaw += buf.length;
            jsGzip += gz;
            jsCount++;
            largestChunks.push({ file: rel, rawKB: Number((buf.length / 1024).toFixed(2)), gzipKB: Number((gz / 1024).toFixed(2)) });
        } else if (f.endsWith('.css')) {
            cssRaw += buf.length;
            cssGzip += gz;
            cssCount++;
            largestChunks.push({ file: rel, rawKB: Number((buf.length / 1024).toFixed(2)), gzipKB: Number((gz / 1024).toFixed(2)) });
        }
    }

    largestChunks.sort((a, b) => b.rawKB - a.rawKB);

    return {
        jsFiles: jsCount,
        jsRawKB: Number((jsRaw / 1024).toFixed(2)),
        jsGzipKB: Number((jsGzip / 1024).toFixed(2)),
        cssFiles: cssCount,
        cssRawKB: Number((cssRaw / 1024).toFixed(2)),
        cssGzipKB: Number((cssGzip / 1024).toFixed(2)),
        topChunks: largestChunks.slice(0, 6),
    };
}

async function main() {
    const report = {
        timestamp: new Date().toISOString(),
        nodeVersion: process.version,
        deck: benchDeck(),
        gameLifecycle: benchGameLifecycle(),
        scalingAndMemory: benchScalingAndMemory(),
        socketIO: await benchSocketIO(),
        frontendBundle: analyzeFrontendBundle(),
    };

    console.log(JSON.stringify(report, null, 2));
}

main().catch((err) => {
    console.error(err);
    process.exit(1);
});
