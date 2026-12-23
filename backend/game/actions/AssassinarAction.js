const { BaseActionStrategy } = require('./BaseActionStrategy');

class AssassinarAction extends BaseActionStrategy {
    constructor() {
        super({
            id: 'ASSASSINAR',
            type: 'personagem',
            requiredInfluence: 'Assassino',
            cost: 3,
            canBeChallenged: true,
            canBeBlockedBy: ['Condessa'],
            blockScope: 'TARGET'
        });
    }

    resolve({ room, player, targetPlayer, transitionTo, advanceTurn }) {
        room.pendingAction = null;

        if (targetPlayer && targetPlayer.isAlive) {
            room.waitingRevealFrom = targetPlayer.id;
            transitionTo(room, 'WAITING_FOR_REVEAL');
            return {
                success: true,
                needsReveal: true,
                nextStep: 'REVEAL',
                targetId: targetPlayer.id,
                actionId: this.id,
                sourceName: player.name
            };
        }

        advanceTurn(room);
        return {
            success: true,
            nextStep: 'NONE',
            actionId: this.id,
            sourceName: player.name
        };
    }
}

module.exports = AssassinarAction;
