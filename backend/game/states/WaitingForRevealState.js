const { BaseRoomState } = require('./BaseRoomState');
const { fisherYatesShuffle } = require('../deck');

class WaitingForRevealState extends BaseRoomState {
    constructor() {
        super('WAITING_FOR_REVEAL');
    }

    revealInfluence(room, { socketId, influenceName }, ctx) {
        const player = room.players.find((p) => p.socketId === socketId);
        if (!player) return { success: false, message: 'Jogador não encontrado.' };

        if (room.waitingRevealFrom !== player.id) {
            return { success: false, message: 'Não é o momento de perder carta ou não é sua vez.' };
        }

        const cardIndex = player.influences.indexOf(influenceName);
        if (cardIndex === -1) {
            return { success: false, message: 'Você não possui essa influência para descartar.' };
        }

        player.influences.splice(cardIndex, 1);
        room.deck.push(influenceName);
        room.deck = fisherYatesShuffle(room.deck);

        if (player.influences.length === 0) {
            player.isAlive = false;
        }

        let pendingToExecute = null;
        if (room.pendingAction && room.pendingAction.status === 'CHALLENGE_FAILED_ACTION_PROCEEDS') {
            pendingToExecute = room.pendingAction;
        }

        room.waitingRevealFrom = null;
        room.pendingAction = null;

        if (pendingToExecute) {
            const actor = room.players.find((p) => p.id === pendingToExecute.sourceId);
            const targetPlayer = pendingToExecute.targetId
                ? room.players.find((p) => p.id === pendingToExecute.targetId)
                : null;
            const actionStrategy = ctx.actions[pendingToExecute.actionId];

            const resolved = actionStrategy.resolve({
                room,
                player: actor,
                targetPlayer,
                transitionTo: ctx.transitionTo,
                advanceTurn: ctx.advanceTurn
            });

            return {
                ...resolved,
                room
            };
        }

        ctx.advanceTurn(room);
        return { success: true, room, nextStep: 'NONE' };
    }
}

module.exports = { WaitingForRevealState };
