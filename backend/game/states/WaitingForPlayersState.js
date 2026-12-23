const { BaseRoomState } = require('./BaseRoomState');

const MAX_PLAYERS = 10;
const MIN_PLAYERS = 2;

class WaitingForPlayersState extends BaseRoomState {
    constructor() {
        super('WAITING_FOR_PLAYERS');
    }

    joinRoom(room, { playerName, socketId, userId }, ctx) {
        if (room.players.length >= MAX_PLAYERS) {
            return {
                success: false,
                message: `A sala já atingiu o limite de ${MAX_PLAYERS} jogadores.`
            };
        }

        const alreadyInRoom = room.players.some((p) => p.userId === userId);
        if (alreadyInRoom) {
            return { success: false, message: 'Você já está nesta sala.' };
        }

        const player = ctx.roomFactory.createPlayer({
            name: playerName,
            socketId,
            userId
        });
        room.players.push(player);
        ctx.roomStore.indexPlayerSocket(socketId, room.id, player.id);

        return { success: true, room, playerId: player.id };
    }

    startGame(room, { socketId }, ctx) {
        if (room.players.length < MIN_PLAYERS) {
            return { success: false, message: `Mínimo de ${MIN_PLAYERS} jogadores para iniciar.` };
        }

        const player = room.players.find((p) => p.socketId === socketId);
        if (!player) return { success: false, message: 'Jogador não encontrado.' };

        if (room.host !== player.id) {
            return { success: false, message: 'Apenas o Host pode iniciar a partida.' };
        }

        ctx.roomFactory.initializeMatch(room, ctx.getState('IN_PROGRESS'));
        return { success: true, room };
    }
}

module.exports = { WaitingForPlayersState };
