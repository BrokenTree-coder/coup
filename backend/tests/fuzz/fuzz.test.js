'use strict';

const { describe, test, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const { createGameFacade } = require('../../game/GameFacade');
const { verifyToken } = require('../../utils/jwt');

/**
 * Fuzz Testing determinístico (Cap. 8, Slide 119):
 * envia entradas malformadas, tipos inesperados e sequências pseudoaleatórias de ações
 * para garantir que o motor e o validador JWT nunca quebrem com exceção não tratada
 * nem corrompam invariantes do jogo.
 */
function createPrng(seed = 42) {
    let state = seed >>> 0;
    return () => {
        state = (1664525 * state + 1013904223) >>> 0;
        return state / 0x100000000;
    };
}

describe('Fuzz Testing (robustez contra entradas inesperadas e fora de ordem)', () => {
    let game;
    let savedSecret;

    beforeEach(() => {
        savedSecret = process.env.JWT_SECRET;
        process.env.JWT_SECRET = 'fuzz-testing-jwt-secret-key-at-least-32-bytes';
        game = createGameFacade({ observers: [] });
    });

    afterEach(() => {
        game.clearAll();
        if (savedSecret === undefined) delete process.env.JWT_SECRET;
        else process.env.JWT_SECRET = savedSecret;
    });

    test('verifyToken rejeita de forma controlada 200 entradas corrompidas/aleatórias sem crash', () => {
        const rand = createPrng(1337);
        const weirdInputs = [
            null,
            undefined,
            12345,
            {},
            [],
            '',
            '...',
            'a.b.c',
            'eyJhbGciOiJub25lIn0.e30.',
            'x'.repeat(10_000)
        ];

        for (let i = 0; i < 200; i++) {
            const input = i < weirdInputs.length
                ? weirdInputs[i]
                : `${Math.floor(rand() * 1e9)}.${Math.floor(rand() * 1e9)}.${Math.floor(rand() * 1e9)}`;

            assert.throws(() => verifyToken(input));
        }
    });

    test('GameFacade preserva invariantes e nunca lança exceção sob 500 comandos pseudoaleatórios', () => {
        const rand = createPrng(2026);
        const { roomId } = game.createRoom('P1', 's1', 'P1');
        game.joinRoom(roomId, 'P2', 's2', 'P2');
        game.joinRoom(roomId, 'P3', 's3', 'P3');
        game.startGame(roomId, 's1');

        const room = game.rooms.get(roomId);
        const sockets = ['s1', 's2', 's3', 'sock_inexistente', null, undefined];
        const actions = ['RENDA', 'AJUDA_EXTERNA', 'TAXA', 'ROUBAR', 'ASSASSINAR', 'TROCAR', 'GOLPE_DE_ESTADO', 'FAKE', null];
        const cards = ['Duque', 'Assassino', 'Capitao', 'Embaixador', 'Condessa', 'Dragao', null];
        const pick = (arr) => arr[Math.floor(rand() * arr.length)];

        for (let step = 0; step < 500; step++) {
            const op = Math.floor(rand() * 8);
            const sock = pick(sockets);
            const rId = rand() < 0.9 ? roomId : 'INVALID_ROOM';
            const target = pick([...room.players.map((p) => p.id), 'p_fake', null]);

            let res;
            if (op === 0) res = game.declareAction(rId, sock, pick(actions), target, pick(cards));
            else if (op === 1) res = game.allowAction(rId, sock);
            else if (op === 2) res = game.blockAction(rId, sock, pick(cards));
            else if (op === 3) res = game.challengeAction(rId, sock);
            else if (op === 4) res = game.resolvePendingAction(rId);
            else if (op === 5) res = game.revealInfluence(rId, sock, pick(cards));
            else if (op === 6) res = game.resolveExchange(rId, sock, [pick(cards)], [pick(cards), pick(cards)]);
            else res = game.rematch(rId, sock);

            assert.equal(typeof res.success, 'boolean');

            // Invariantes do domínio devem permanecer íntegras após qualquer sequência
            for (const p of room.players) {
                assert.ok(p.coins >= 0, `Moedas negativas detectadas: ${p.coins}`);
                assert.ok(p.influences.length >= 0 && p.influences.length <= 2);
                if (p.influences.length === 0) {
                    assert.equal(p.isAlive, false);
                }
            }
        }
    });
});
