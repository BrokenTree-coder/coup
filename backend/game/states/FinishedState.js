const { BaseRoomState } = require('./BaseRoomState');

class FinishedState extends BaseRoomState {
    constructor() {
        super('FINISHED');
    }

    rematch(room, { socketId }, ctx) {
        const player = room.players.find((p) => p.socketId === socketId);
        if (!player) return { success: false, message: 'Jogador não encontrado.' };

        if (room.host !== player.id) {
            return { success: false, message: 'Apenas o Host pode reiniciar a partida.' };
        }

        if (room.gcTimerId) {
            ctx.roomStore.clearGcTimeout(room.id);
            console.log(`[GC] Destruição da sala ${room.id} cancelada. Partida reiniciada.`);
        }

        ctx.roomFactory.initializeMatch(room, ctx.getState('IN_PROGRESS'));
        return { success: true, room };
    }
}

module.exports = { FinishedState };
