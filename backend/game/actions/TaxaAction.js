const { BaseActionStrategy } = require('./BaseActionStrategy');

class TaxaAction extends BaseActionStrategy {
    constructor() {
        super({
            id: 'TAXA',
            type: 'personagem',
            requiredInfluence: 'Duque',
            cost: 0,
            canBeChallenged: true,
            canBeBlockedBy: [],
            blockScope: 'NONE'
        });
    }

    applyEffect(room, player) {
        player.coins += 3;
    }
}

module.exports = TaxaAction;
