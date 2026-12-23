/**
 * Armazenamento em memória das salas com índice secundário socketId -> roomId (O(1))
 * e gestão centralizada dos timers de reação e Garbage Collection.
 */
class RoomStore {
    constructor() {
        this.rooms = new Map();
        this.socketIndex = new Map();
    }

    get size() {
        return this.rooms.size;
    }

    has(roomId) {
        return this.rooms.has(roomId);
    }

    get(roomId) {
        return this.rooms.get(roomId);
    }

    save(room) {
        this.rooms.set(room.id, room);
        for (const player of room.players) {
            if (player.socketId) {
                this.socketIndex.set(player.socketId, {
                    roomId: room.id,
                    playerId: player.id
                });
            }
        }
    }

    indexPlayerSocket(socketId, roomId, playerId) {
        if (!socketId) return;
        this.socketIndex.set(socketId, { roomId, playerId });
    }

    rebindSocket(oldSocketId, newSocketId, roomId, playerId) {
        if (oldSocketId && oldSocketId !== newSocketId) {
            this.socketIndex.delete(oldSocketId);
        }
        if (newSocketId) {
            this.socketIndex.set(newSocketId, { roomId, playerId });
        }
    }

    unindexSocket(socketId) {
        if (!socketId) return;
        this.socketIndex.delete(socketId);
    }

    /**
     * Busca O(1) do jogador e sala associados a um socketId.
     */
    findBySocketId(socketId) {
        const entry = this.socketIndex.get(socketId);
        if (!entry) {
            return { room: null, player: null, roomId: null };
        }

        const room = this.rooms.get(entry.roomId);
        if (!room) {
            this.socketIndex.delete(socketId);
            return { room: null, player: null, roomId: null };
        }

        const player = room.players.find((p) => p.id === entry.playerId) || null;
        if (!player) {
            this.socketIndex.delete(socketId);
            return { room: null, player: null, roomId: null };
        }

        return { room, player, roomId: entry.roomId };
    }

    scheduleReactionTimeout(roomId, delayMs, onTimeout) {
        const room = this.rooms.get(roomId);
        if (!room) return;
        this.clearReactionTimeout(roomId);
        room.timerId = setTimeout(() => {
            room.timerId = null;
            onTimeout();
        }, delayMs);
    }

    clearReactionTimeout(roomId) {
        const room = this.rooms.get(roomId);
        if (room && room.timerId) {
            clearTimeout(room.timerId);
            room.timerId = null;
        }
    }

    scheduleGcTimeout(roomId, delayMs, onGc) {
        const room = this.rooms.get(roomId);
        if (!room) return;
        this.clearGcTimeout(roomId);
        room.gcTimerId = setTimeout(() => {
            room.gcTimerId = null;
            onGc();
        }, delayMs);
    }

    clearGcTimeout(roomId) {
        const room = this.rooms.get(roomId);
        if (room && room.gcTimerId) {
            clearTimeout(room.gcTimerId);
            room.gcTimerId = null;
        }
    }

    clearRoomTimers(room) {
        if (!room) return;
        if (room.timerId) {
            clearTimeout(room.timerId);
            room.timerId = null;
        }
        if (room.gcTimerId) {
            clearTimeout(room.gcTimerId);
            room.gcTimerId = null;
        }
    }

    delete(roomId) {
        const room = this.rooms.get(roomId);
        if (!room) return false;

        this.clearRoomTimers(room);
        for (const player of room.players) {
            if (player.socketId) {
                this.socketIndex.delete(player.socketId);
            }
        }
        return this.rooms.delete(roomId);
    }

    clear() {
        for (const [, room] of this.rooms.entries()) {
            this.clearRoomTimers(room);
        }
        this.rooms.clear();
        this.socketIndex.clear();
    }
}

module.exports = { RoomStore };
