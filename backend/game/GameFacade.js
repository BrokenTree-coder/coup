const { RoomStore } = require('./store/RoomStore');
const { RoomFactory } = require('./factories/RoomFactory');
const { createDefaultActionRegistry } = require('./actions/index');
const { getState } = require('./states/index');
const { GameEventBus } = require('./events/GameEventBus');
const {
    toLobbyRoomDto,
    toPublicGameStateDto,
    toPrivateStateDto
} = require('../dtos/roomDto');

const DEFAULT_GC_DELAY_MS = 0.5 * 60 * 1000;

/**
 * Fachada (Façade) do motor de jogo Coup.
 * Orquestra RoomStore (O(1)), RoomFactory, ActionStrategies, RoomStates e GameEventBus,
 * sem qualquer acoplamento direto com Express, Socket.IO ou MongoDB.
 */
class GameFacade {
    constructor({
        roomStore = new RoomStore(),
        roomFactory = new RoomFactory(),
        actions = createDefaultActionRegistry(),
        eventBus = new GameEventBus(),
        observers = [],
        gcDelayMs = DEFAULT_GC_DELAY_MS
    } = {}) {
        this.roomStore = roomStore;
        this.roomFactory = roomFactory;
        this.actions = actions;
        this.eventBus = eventBus;
        this.gcDelayMs = gcDelayMs;

        for (const observer of observers) {
            this.eventBus.registerObserver(observer);
        }

        this.stateCtx = {
            roomStore: this.roomStore,
            roomFactory: this.roomFactory,
            actions: this.actions,
            getState,
            transitionTo: (room, stateName) => this.transitionTo(room, stateName),
            advanceTurn: (room) => this.nextTurn(room)
        };
    }

    get rooms() {
        return this.roomStore.rooms;
    }

    transitionTo(room, stateName) {
        const nextState = getState(stateName);
        room.state = nextState.name;
        room.stateObj = nextState;
        return nextState;
    }

    getRoomState(room) {
        if (!room.stateObj || room.stateObj.name !== room.state) {
            room.stateObj = getState(room.state);
        }
        return room.stateObj;
    }

    createRoom(playerName, socketId, userId = playerName) {
        const cleanName = typeof playerName === 'string' ? playerName.trim() : '';
        const cleanUserId = typeof userId === 'string' ? userId.trim() : '';

        if (!cleanName || !cleanUserId) {
            return { success: false, message: 'Identidade do jogador inválida.' };
        }

        const { room, hostPlayer } = this.roomFactory.createRoom({
            hostName: cleanName,
            hostSocketId: socketId,
            hostUserId: cleanUserId,
            initialState: getState('WAITING_FOR_PLAYERS'),
            hasRoom: (id) => this.roomStore.has(id)
        });

        this.roomStore.save(room);

        return {
            success: true,
            roomId: room.id,
            playerId: hostPlayer.id,
            room,
            lobbyRoom: toLobbyRoomDto(room)
        };
    }

    joinRoom(roomId, playerName, socketId, userId = playerName) {
        const cleanName = typeof playerName === 'string' ? playerName.trim() : '';
        const cleanUserId = typeof userId === 'string' ? userId.trim() : '';
        if (!cleanName || !cleanUserId) {
            return { success: false, message: 'Identidade do jogador inválida.' };
        }

        const room = this.roomStore.get(roomId);
        if (!room) return { success: false, message: 'Sala não encontrada.' };

        const result = this.getRoomState(room).joinRoom(
            room,
            { playerName: cleanName, socketId, userId: cleanUserId },
            this.stateCtx
        );

        if (result.success) {
            result.lobbyRoom = toLobbyRoomDto(room);
        }
        return result;
    }

    startGame(roomId, socketId) {
        const room = this.roomStore.get(roomId);
        if (!room) return { success: false, message: 'Sala não encontrada.' };

        return this.getRoomState(room).startGame(room, { socketId }, this.stateCtx);
    }

    declareAction(roomId, socketId, actionId, targetId = null, guessedInfluence = null) {
        const room = this.roomStore.get(roomId);
        if (!room) return { success: false, message: 'Sala não encontrada.' };

        return this.getRoomState(room).declareAction(
            room,
            { socketId, actionId, targetId, guessedInfluence },
            this.stateCtx
        );
    }

    resolvePendingAction(roomId) {
        const room = this.roomStore.get(roomId);
        if (!room) return { success: false, message: 'Não há ação pendente para resolver.' };

        return this.getRoomState(room).resolvePendingAction(room, this.stateCtx);
    }

    allowAction(roomId, socketId) {
        const room = this.roomStore.get(roomId);
        if (!room) return { success: false, message: 'Não há ação aguardando reações.' };

        return this.getRoomState(room).allowAction(room, { socketId }, this.stateCtx);
    }

    challengeAction(roomId, challengerSocketId) {
        const room = this.roomStore.get(roomId);
        if (!room) return { success: false, message: 'Não há ação para contestar.' };

        return this.getRoomState(room).challengeAction(
            room,
            { socketId: challengerSocketId },
            this.stateCtx
        );
    }

    revealInfluence(roomId, socketId, influenceName) {
        const room = this.roomStore.get(roomId);
        if (!room) return { success: false, message: 'Sala não encontrada.' };

        return this.getRoomState(room).revealInfluence(
            room,
            { socketId, influenceName },
            this.stateCtx
        );
    }

    blockAction(roomId, socketId, blockInfluenceName) {
        const room = this.roomStore.get(roomId);
        if (!room) return { success: false, message: 'Não há nada para bloquear agora.' };

        return this.getRoomState(room).blockAction(
            room,
            { socketId, blockInfluenceName },
            this.stateCtx
        );
    }

    resolveExchange(roomId, socketId, keptCards, returnedCards) {
        const room = this.roomStore.get(roomId);
        if (!room) return { success: false, message: 'Sala não encontrada.' };

        return this.getRoomState(room).resolveExchange(
            room,
            { socketId, keptCards, returnedCards },
            this.stateCtx
        );
    }

    rematch(roomId, socketId) {
        const room = this.roomStore.get(roomId);
        if (!room) return { success: false, message: 'Sala não encontrada.' };

        return this.getRoomState(room).rematch(room, { socketId }, this.stateCtx);
    }

    nextTurn(room) {
        room.players.forEach((p) => {
            if (p.isAlive && p.coins > 10) {
                p.coins = 10;
            }
        });

        const alivePlayers = room.players.filter((p) => p.isAlive);

        if (alivePlayers.length <= 1) {
            this.transitionTo(room, 'FINISHED');
            room.winner = alivePlayers[0]?.name || null;

            if (room.winner) {
                this.eventBus.emit('game:finished', {
                    roomId: room.id,
                    winner: room.winner
                });
            }

            this.roomStore.scheduleGcTimeout(room.id, this.gcDelayMs, () => {
                if (this.roomStore.delete(room.id)) {
                    this.eventBus.emit('room:deleted', { roomId: room.id, reason: 'GAME_FINISHED' });
                    console.log(`[GC] Sala ${room.id} deletada da memória (Fim de Jogo).`);
                }
            });

            return;
        }

        const currentIndex = room.players.findIndex((p) => p.id === room.currentTurn);
        let nextIndex = (currentIndex + 1) % room.players.length;

        while (!room.players[nextIndex].isAlive) {
            nextIndex = (nextIndex + 1) % room.players.length;
        }

        room.currentTurn = room.players[nextIndex].id;
        this.transitionTo(room, 'IN_PROGRESS');
    }

    /**
     * Busca e desconexão em O(1) via índice reverso no RoomStore.
     */
    disconnectPlayerBySocket(socketId) {
        const { room, player, roomId } = this.roomStore.findBySocketId(socketId);
        if (!room || !player) {
            return { player: null, roomId: null };
        }

        player.isOnline = false;
        this.roomStore.unindexSocket(socketId);

        const hasOnlinePlayers = room.players.some((p) => p.isOnline);
        if (!hasOnlinePlayers) {
            this.roomStore.delete(roomId);
            this.eventBus.emit('room:deleted', { roomId, reason: 'ALL_DISCONNECTED' });
            console.log(`[GC] Sala ${roomId} deletada da memória (Abandonada por todos).`);
        }

        return { player, roomId };
    }

    reconnectPlayer(roomId, playerId, newSocketId, authenticatedUserId) {
        const room = this.roomStore.get(roomId);
        if (!room) return { success: false, message: 'Sala não encontrada.' };

        const player = room.players.find((p) => p.id === playerId);
        if (!player) return { success: false, message: 'Jogador não encontrado nesta sala.' };

        // Fail-closed: exige identidade autenticada correspondente ao dono da sessão
        if (!authenticatedUserId || player.userId !== authenticatedUserId) {
            return { success: false, message: 'Você não tem permissão para reconectar nesta sessão.' };
        }

        const oldSocketId = player.socketId;
        player.socketId = newSocketId;
        player.isOnline = true;
        this.roomStore.rebindSocket(oldSocketId, newSocketId, room.id, player.id);

        return {
            success: true,
            room,
            player,
            lobbyRoom: toLobbyRoomDto(room),
            publicState: toPublicGameStateDto(room),
            privateState: toPrivateStateDto(player)
        };
    }

    // --- Métodos de Fachada para a camada de transporte (evita acesso direto a rooms/timers) ---

    getLobbyDto(roomId) {
        const room = this.roomStore.get(roomId);
        return room ? toLobbyRoomDto(room) : null;
    }

    getPublicStateDto(roomId) {
        const room = this.roomStore.get(roomId);
        return room ? toPublicGameStateDto(room) : null;
    }

    getPlayerDeliveries(roomId) {
        const room = this.roomStore.get(roomId);
        if (!room) return null;

        return {
            publicState: toPublicGameStateDto(room),
            deliveries: room.players.map((player) => ({
                socketId: player.socketId,
                privateState: toPrivateStateDto(player)
            }))
        };
    }

    getPlayerViewBySocket(roomId, socketId) {
        const room = this.roomStore.get(roomId);
        if (!room) return null;

        const player = room.players.find((p) => p.socketId === socketId);
        if (!player) return null;

        return {
            id: player.id,
            name: player.name,
            socketId: player.socketId,
            privateState: toPrivateStateDto(player)
        };
    }

    getPlayerViewById(roomId, playerId) {
        const room = this.roomStore.get(roomId);
        if (!room) return null;

        const player = room.players.find((p) => p.id === playerId);
        if (!player) return null;

        return {
            id: player.id,
            name: player.name,
            socketId: player.socketId,
            privateState: toPrivateStateDto(player)
        };
    }

    getAllowedCount(roomId) {
        const room = this.roomStore.get(roomId);
        return room?.pendingAction?.allowedBy?.length || 0;
    }

    scheduleReactionTimeout(roomId, delayMs, onTimeout) {
        this.roomStore.scheduleReactionTimeout(roomId, delayMs, onTimeout);
    }

    clearReactionTimeout(roomId) {
        this.roomStore.clearReactionTimeout(roomId);
    }

    clearAll() {
        this.roomStore.clear();
    }
}

function createGameFacade(options = {}) {
    return new GameFacade(options);
}

module.exports = { GameFacade, createGameFacade };
