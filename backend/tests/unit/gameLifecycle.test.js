'use strict';

const { describe, test, beforeEach, afterEach, mock } = require('node:test');
const assert = require('node:assert/strict');
const { createGameFacade } = require('../../game/GameFacade');
const { RankingObserver } = require('../../game/events/RankingObserver');

/**
 * Substitui e expande os antigos scripts legados (testEngine.js, testRematch.js, testConnection.js)
 * seguindo AAA e FIRST (isolados, determinísticos, sem timers pendentes).
 */
describe('Ciclo Completo de Partida, Contestação, Rematch e Resiliência', () => {
    let game;
    let mockRankingService;

    beforeEach(() => {
        mockRankingService = {
            saveVictory: mock.fn(async (name) => ({ name, victories: 1 }))
        };
        game = createGameFacade({
            observers: [new RankingObserver(mockRankingService)]
        });
    });

    afterEach(() => {
        game.clearAll();
    });

    test('encadeia Assassinato -> blefe de Condessa -> contestação -> dupla perda -> vitória + Observer', () => {
        // Arrange
        const { roomId } = game.createRoom('Jean', 'p1_socket', 'Jean');
        game.joinRoom(roomId, 'Maria', 'p2_socket', 'Maria');
        game.startGame(roomId, 'p1_socket');

        const room = game.rooms.get(roomId);
        const [jean, maria] = room.players;
        jean.coins = 3;
        jean.influences = ['Assassino', 'Duque'];
        maria.coins = 2;
        maria.influences = ['Capitao', 'Embaixador'];
        room.currentTurn = jean.id;

        // Act & Assert — 1. Declaração de Assassinato
        const decl = game.declareAction(roomId, jean.socketId, 'ASSASSINAR', maria.id);
        assert.equal(decl.requiresReaction, true);
        assert.equal(jean.coins, 0);
        assert.equal(room.state, 'WAITING_FOR_REACTIONS');

        // 2. Blefe de bloqueio com Condessa (e bloqueio de bloqueio rejeitado)
        const blk = game.blockAction(roomId, maria.socketId, 'Condessa');
        assert.equal(blk.success, true);
        assert.equal(room.pendingAction.type, 'BLOCK');
        assert.equal(game.blockAction(roomId, jean.socketId, 'Condessa').success, false);

        // 3. Contestação do bloqueio
        const chal = game.challengeAction(roomId, jean.socketId);
        assert.equal(chal.challengeSuccessful, true);
        assert.equal(room.state, 'WAITING_FOR_REVEAL');
        assert.equal(room.waitingRevealFrom, maria.id);

        // 4. Perda da 1ª carta (blefe) engatilha 2ª revelação (assassinato original)
        const rev1 = game.revealInfluence(roomId, maria.socketId, 'Capitao');
        assert.equal(rev1.nextStep, 'REVEAL');
        assert.equal(maria.influences.length, 1);

        // 5. Perda da 2ª carta encerra a partida e dispara RankingObserver
        const rev2 = game.revealInfluence(roomId, maria.socketId, 'Embaixador');
        assert.equal(rev2.success, true);
        assert.equal(maria.isAlive, false);
        assert.equal(room.state, 'FINISHED');
        assert.equal(room.winner, 'Jean');
        assert.ok(room.gcTimerId);
        assert.equal(mockRankingService.saveVictory.mock.callCount(), 1);
    });

    test('contestação falha troca a carta provada no baralho e obriga o desafiante a revelar', () => {
        const { roomId } = game.createRoom('Jean', 's1', 'Jean');
        game.joinRoom(roomId, 'Maria', 's2', 'Maria');
        game.startGame(roomId, 's1');

        const room = game.rooms.get(roomId);
        const [jean, maria] = room.players;
        jean.influences = ['Duque', 'Condessa'];
        maria.influences = ['Capitao', 'Embaixador'];

        game.declareAction(roomId, 's1', 'TAXA');
        const chal = game.challengeAction(roomId, 's2');

        assert.equal(chal.challengeSuccessful, false);
        assert.equal(chal.provedCard, 'Duque');
        assert.equal(room.waitingRevealFrom, maria.id);
        assert.equal(jean.influences.length, 2);

        const rev = game.revealInfluence(roomId, 's2', 'Capitao');
        assert.equal(rev.success, true);
        // Taxa prosseguiu após o desafiante perder a carta
        assert.equal(jean.coins, 5);
    });

    test('troca do Embaixador rejeita cartas forjadas (anti-cheat) e aceita seleção válida', () => {
        const { roomId } = game.createRoom('Jean', 's1', 'Jean');
        game.joinRoom(roomId, 'Maria', 's2', 'Maria');
        game.startGame(roomId, 's1');

        const room = game.rooms.get(roomId);
        const [jean] = room.players;
        jean.influences = ['Embaixador', 'Duque'];

        game.declareAction(roomId, 's1', 'TROCAR');
        game.allowAction(roomId, 's2');
        const ex = game.resolvePendingAction(roomId);
        assert.equal(ex.needsExchange, true);
        assert.equal(ex.drawnCards.length, 2);

        // Cartas inventadas -> bloqueado
        assert.equal(
            game.resolveExchange(roomId, 's1', ['Condessa', 'Condessa'], ['Assassino', 'Assassino']).success,
            false
        );

        // Quantidade errada -> bloqueado
        const pool = [...jean.influences, ...ex.drawnCards];
        assert.equal(game.resolveExchange(roomId, 's1', [pool[0]], pool.slice(1)).success, false);

        // Troca legítima -> aceita
        const ok = game.resolveExchange(roomId, 's1', pool.slice(0, 2), pool.slice(2, 4));
        assert.equal(ok.success, true);
        assert.equal(room.state, 'IN_PROGRESS');
    });

    test('rematch exige autoridade do Host, cancela timer de GC e reseta completamente a mesa', () => {
        const { roomId } = game.createRoom('Jean', 's1', 'Jean');
        game.joinRoom(roomId, 'Maria', 's2', 'Maria');
        game.startGame(roomId, 's1');

        const room = game.rooms.get(roomId);
        const [jean, maria] = room.players;
        jean.coins = 14;
        maria.influences = ['Capitao', 'Embaixador'];

        game.declareAction(roomId, 's1', 'GOLPE_DE_ESTADO', maria.id, 'Capitao');
        game.declareAction(roomId, 's2', 'RENDA');
        game.declareAction(roomId, 's1', 'GOLPE_DE_ESTADO', maria.id, 'Embaixador');

        assert.equal(room.state, 'FINISHED');
        assert.ok(room.gcTimerId);

        // Não-host não pode reiniciar
        assert.equal(game.rematch(roomId, 's2').success, false);

        // Host reinicia
        const rematchRes = game.rematch(roomId, 's1');
        assert.equal(rematchRes.success, true);
        assert.equal(room.state, 'IN_PROGRESS');
        assert.equal(room.gcTimerId, null);
        assert.equal(jean.coins, 2);
        assert.equal(maria.isAlive, true);
        assert.equal(maria.influences.length, 2);
        assert.equal(room.publicDeadCards.length, 0);
    });

    test('desconexão, reconexão protegida contra sequestro e GC em abandono total', () => {
        const createRes = game.createRoom('Jean', 'sock_jean', 'Jean');
        const joinRes = game.joinRoom(createRes.roomId, 'Maria', 'sock_maria', 'Maria');
        game.startGame(createRes.roomId, 'sock_jean');

        // Maria cai
        const drop = game.disconnectPlayerBySocket('sock_maria');
        assert.equal(drop.player.id, joinRes.playerId);
        assert.equal(game.rooms.has(createRes.roomId), true);

        // Jean tenta sequestrar sessão da Maria -> bloqueado (fail-closed)
        assert.equal(
            game.reconnectPlayer(createRes.roomId, joinRes.playerId, 'sock_evil', 'Jean').success,
            false
        );
        // Sem userId -> bloqueado
        assert.equal(
            game.reconnectPlayer(createRes.roomId, joinRes.playerId, 'sock_evil').success,
            false
        );

        // Maria legítima reconecta com novo socket
        const rec = game.reconnectPlayer(createRes.roomId, joinRes.playerId, 'sock_maria_2', 'Maria');
        assert.equal(rec.success, true);
        assert.equal(rec.player.socketId, 'sock_maria_2');
        assert.equal(rec.player.isOnline, true);

        // Abandono total -> GC deleta a sala
        game.disconnectPlayerBySocket('sock_jean');
        assert.equal(game.rooms.has(createRes.roomId), true);
        game.disconnectPlayerBySocket('sock_maria_2');
        assert.equal(game.rooms.has(createRes.roomId), false);
    });
});
