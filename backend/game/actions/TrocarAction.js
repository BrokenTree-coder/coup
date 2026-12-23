const { BaseActionStrategy } = require('./BaseActionStrategy');

class TrocarAction extends BaseActionStrategy {
    constructor() {
        super({
            id: 'TROCAR',
            type: 'personagem',
            requiredInfluence: 'Embaixador',
            cost: 0,
            canBeChallenged: true,
            canBeBlockedBy: [],
            blockScope: 'NONE'
        });
    }

    resolve({ room, player, transitionTo }) {
        room.pendingAction = null;
        room.waitingExchangeFrom = player.id;
        transitionTo(room, 'WAITING_FOR_EXCHANGE');

        const drawnCards = [room.deck.pop(), room.deck.pop()];
        room.exchangePool = [...player.influences, ...drawnCards];

        return {
            success: true,
            needsExchange: true,
            nextStep: 'EXCHANGE',
            drawnCards,
            targetId: player.id,
            actionId: this.id,
            sourceName: player.name
        };
    }
}

module.exports = TrocarAction;
