const { BaseRoomState } = require('./BaseRoomState');

class InProgressState extends BaseRoomState {
    constructor() {
        super('IN_PROGRESS');
    }

    declareAction(room, { socketId, actionId, targetId, guessedInfluence }, ctx) {
        const player = room.players.find((p) => p.socketId === socketId);
        if (!player) return { success: false, message: 'Jogador não encontrado.' };

        const actionStrategy = ctx.actions[actionId];
        if (!actionStrategy) return { success: false, message: 'Ação inválida.' };

        return actionStrategy.declare({
            room,
            player,
            targetId,
            guessedInfluence,
            transitionTo: ctx.transitionTo,
            advanceTurn: ctx.advanceTurn
        });
    }
}

module.exports = { InProgressState };
