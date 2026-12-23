'use strict';

const { describe, test, beforeEach, afterEach, mock } = require('node:test');
const assert = require('node:assert/strict');
const { RoomStore } = require('../../game/store/RoomStore');
const { GameEventBus } = require('../../game/events/GameEventBus');
const { RankingObserver } = require('../../game/events/RankingObserver');
const { createGameFacade } = require('../../game/GameFacade');

describe('RoomStore (índice O(1) e gestão de timers)', () => {
    let store;

    beforeEach(() => {
        store = new RoomStore();
    });

    afterEach(() => {
        store.clear();
    });

    test('encontra sala e jogador por socketId em O(1) e atualiza índice ao reconectar', () => {
        const room = {
            id: 'ROOM1',
            players: [{ id: 'p1', socketId: 'sock_old', name: 'Ana', isOnline: true }]
        };
        store.save(room);

        assert.equal(store.findBySocketId('sock_old').player.id, 'p1');

        room.players[0].socketId = 'sock_new';
        store.rebindSocket('sock_old', 'sock_new', 'ROOM1', 'p1');

        assert.equal(store.findBySocketId('sock_old').room, null);
        assert.equal(store.findBySocketId('sock_new').player.id, 'p1');
    });

    test('remove entradas do socketIndex e cancela timers ao deletar sala', () => {
        const room = {
            id: 'ROOM2',
            players: [{ id: 'p1', socketId: 's1', name: 'Ana', isOnline: true }],
            timerId: null,
            gcTimerId: null
        };
        store.save(room);
        store.scheduleReactionTimeout('ROOM2', 60_000, () => {});
        store.scheduleGcTimeout('ROOM2', 60_000, () => {});

        assert.ok(room.timerId);
        assert.ok(room.gcTimerId);

        assert.equal(store.delete('ROOM2'), true);
        assert.equal(store.size, 0);
        assert.equal(room.timerId, null);
        assert.equal(room.gcTimerId, null);
        assert.equal(store.findBySocketId('s1').room, null);
    });
});

describe('Observer (GameEventBus & RankingObserver com Mocks)', () => {
    test('RankingObserver invoca rankingService.saveVictory ao emitir game:finished', () => {
        const mockRankingService = {
            saveVictory: mock.fn(async () => ({ name: 'Jean', victories: 1 }))
        };
        const bus = new GameEventBus();
        bus.registerObserver(new RankingObserver(mockRankingService));

        bus.emit('game:finished', { roomId: 'R1', winner: 'Jean' });

        assert.equal(mockRankingService.saveVictory.mock.callCount(), 1);
        assert.deepEqual(mockRankingService.saveVictory.mock.calls[0].arguments, ['Jean']);
    });

    test('falha em um observador não impede a notificação dos demais observadores', () => {
        const bus = new GameEventBus();
        const goodListener = mock.fn();
        const origErr = console.error;
        console.error = () => {};

        bus.subscribe('game:finished', () => {
            throw new Error('Observer quebrado');
        });
        bus.subscribe('game:finished', goodListener);

        bus.emit('game:finished', { roomId: 'R1', winner: 'Maria' });
        console.error = origErr;

        assert.equal(goodListener.mock.callCount(), 1);
    });

    test('permite cancelar inscrição (unsubscribe) de um observador', () => {
        const bus = new GameEventBus();
        const listener = mock.fn();
        const unsubscribe = bus.subscribe('room:deleted', listener);

        unsubscribe();
        bus.emit('room:deleted', { roomId: 'R1' });

        assert.equal(listener.mock.callCount(), 0);
    });
});

describe('Room States (rejeições por estado no padrão State)', () => {
    let game;

    beforeEach(() => {
        game = createGameFacade({ observers: [] });
    });

    afterEach(() => {
        game.clearAll();
    });

    test('WAITING_FOR_PLAYERS rejeita ações de partida, reações, revelação, troca e rematch', () => {
        const { roomId } = game.createRoom('Jean', 's1', 'Jean');

        assert.equal(game.startGame(roomId, 's1').success, false); // mínimo 2 jogadores
        assert.equal(game.declareAction(roomId, 's1', 'RENDA').success, false);
        assert.equal(game.allowAction(roomId, 's1').success, false);
        assert.equal(game.blockAction(roomId, 's1', 'Duque').success, false);
        assert.equal(game.challengeAction(roomId, 's1').success, false);
        assert.equal(game.resolvePendingAction(roomId).success, false);
        assert.equal(game.revealInfluence(roomId, 's1', 'Duque').success, false);
        assert.equal(game.resolveExchange(roomId, 's1', [], []).success, false);
        assert.equal(game.rematch(roomId, 's1').success, false);
    });

    test('IN_PROGRESS rejeita entrada de novos jogadores, startGame duplicado e rematch', () => {
        const { roomId } = game.createRoom('Jean', 's1', 'Jean');
        game.joinRoom(roomId, 'Maria', 's2', 'Maria');
        game.startGame(roomId, 's1');

        assert.equal(game.joinRoom(roomId, 'Carlos', 's3', 'Carlos').success, false);
        assert.equal(game.startGame(roomId, 's1').success, false);
        assert.equal(game.rematch(roomId, 's1').success, false);
    });

    test('impede entrada duplicada do mesmo usuário autenticado ou acima do limite de 10 jogadores', () => {
        const { roomId } = game.createRoom('P1', 's1', 'P1');
        assert.equal(game.joinRoom(roomId, 'P1', 's1_dup', 'P1').success, false);

        for (let i = 2; i <= 10; i++) {
            assert.equal(game.joinRoom(roomId, `P${i}`, `s${i}`, `P${i}`).success, true);
        }
        assert.equal(game.joinRoom(roomId, 'P11', 's11', 'P11').success, false);
    });
});
