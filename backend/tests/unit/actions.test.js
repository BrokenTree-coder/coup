'use strict';

const { describe, test, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const { createGameFacade } = require('../../game/GameFacade');

describe('Action Strategies & Template Method (backend/game/actions)', () => {
    let game;
    let roomId;
    let room;
    let alice;
    let bob;
    let carlos;

    beforeEach(() => {
        game = createGameFacade({ observers: [] });
        const created = game.createRoom('Alice', 's_alice', 'Alice');
        roomId = created.roomId;
        game.joinRoom(roomId, 'Bob', 's_bob', 'Bob');
        game.joinRoom(roomId, 'Carlos', 's_carlos', 'Carlos');
        game.startGame(roomId, 's_alice');

        room = game.rooms.get(roomId);
        [alice, bob, carlos] = room.players;
        alice.coins = 2;
        bob.coins = 2;
        carlos.coins = 2;
        alice.influences = ['Duque', 'Assassino'];
        bob.influences = ['Capitao', 'Embaixador'];
        carlos.influences = ['Condessa', 'Duque'];
        room.currentTurn = alice.id;
    });

    afterEach(() => {
        game.clearAll();
    });

    test('RENDA adiciona 1 moeda imediatamente e avança o turno', () => {
        const res = game.declareAction(roomId, 's_alice', 'RENDA');

        assert.equal(res.success, true);
        assert.equal(res.requiresReaction, false);
        assert.equal(alice.coins, 3);
        assert.equal(room.currentTurn, bob.id);
    });

    test('AJUDA_EXTERNA exige reação, informa bloqueio por Duque (ANYONE) e dá +2 moedas ao resolver', () => {
        const decl = game.declareAction(roomId, 's_alice', 'AJUDA_EXTERNA');

        assert.equal(decl.requiresReaction, true);
        assert.deepEqual(decl.actionDetails, {
            canBeChallenged: false,
            canBeBlockedBy: ['Duque'],
            blockScope: 'ANYONE'
        });

        // Não pode ser contestada, mas qualquer oponente pode bloquear com Duque
        assert.equal(game.challengeAction(roomId, 's_bob').success, false);
        assert.equal(game.allowAction(roomId, 's_bob').allAllowed, false);
        assert.equal(game.allowAction(roomId, 's_carlos').allAllowed, true);

        const resolved = game.resolvePendingAction(roomId);
        assert.equal(resolved.success, true);
        assert.equal(alice.coins, 4);
    });

    test('TAXA dá +3 moedas após consenso', () => {
        game.declareAction(roomId, 's_alice', 'TAXA');
        game.allowAction(roomId, 's_bob');
        game.allowAction(roomId, 's_carlos');
        game.resolvePendingAction(roomId);

        assert.equal(alice.coins, 5);
    });

    test('ROUBAR transfere no máximo 2 moedas (ou o saldo disponível do alvo)', () => {
        bob.coins = 1;
        const decl = game.declareAction(roomId, 's_alice', 'ROUBAR', bob.id);
        assert.deepEqual(decl.actionDetails.canBeBlockedBy, ['Capitao', 'Embaixador']);

        game.resolvePendingAction(roomId);
        assert.equal(bob.coins, 0);
        assert.equal(alice.coins, 3);
    });

    test('regra de fronteira das 10 moedas: permite RENDA com 9, obriga GOLPE_DE_ESTADO com 10', () => {
        alice.coins = 9;
        assert.equal(game.declareAction(roomId, 's_alice', 'RENDA').success, true);

        room.currentTurn = alice.id;
        alice.coins = 10;
        const blocked = game.declareAction(roomId, 's_alice', 'RENDA');
        assert.equal(blocked.success, false);
        assert.match(blocked.message, /10 moedas/);
    });

    test('não deduz moedas quando a declaração falha na validação de alvo ou palpite', () => {
        alice.coins = 7;

        // Sem alvo
        assert.equal(game.declareAction(roomId, 's_alice', 'ASSASSINAR').success, false);
        assert.equal(alice.coins, 7);

        // Auto-alvo
        assert.equal(game.declareAction(roomId, 's_alice', 'ASSASSINAR', alice.id).success, false);
        assert.equal(alice.coins, 7);

        // Golpe sem palpite válido
        assert.equal(game.declareAction(roomId, 's_alice', 'GOLPE_DE_ESTADO', bob.id, 'CartaInvalida').success, false);
        assert.equal(alice.coins, 7);
    });

    test('GOLPE_DE_ESTADO acerto elimina carta para o cemitério público e falha apenas cobra 7 moedas', () => {
        alice.coins = 7;
        const miss = game.declareAction(roomId, 's_alice', 'GOLPE_DE_ESTADO', bob.id, 'Condessa');
        assert.equal(miss.coupResult, 'FAIL');
        assert.equal(alice.coins, 0);
        assert.equal(bob.influences.length, 2);

        room.currentTurn = alice.id;
        alice.coins = 7;
        const hit = game.declareAction(roomId, 's_alice', 'GOLPE_DE_ESTADO', bob.id, 'Capitao');
        assert.equal(hit.coupResult, 'SUCCESS');
        assert.deepEqual(room.publicDeadCards, ['Capitao']);
        assert.deepEqual(bob.influences, ['Embaixador']);
    });

    test('rejeita ação fora do turno, ação inexistente ou moedas insuficientes', () => {
        assert.equal(game.declareAction(roomId, 's_bob', 'RENDA').success, false);
        assert.equal(game.declareAction(roomId, 's_alice', 'VOAR').success, false);
        assert.equal(game.declareAction(roomId, 's_alice', 'ASSASSINAR', bob.id).success, false);
    });
});
