const { BaseActionStrategy } = require('./BaseActionStrategy');

class RendaAction extends BaseActionStrategy {
    constructor() {
        super({
            id: 'RENDA',
            type: 'geral',
            cost: 0,
            canBeChallenged: false,
            canBeBlockedBy: [],
            blockScope: 'NONE'
        });
    }

    applyEffect(room, player) {
        player.coins += 1;
    }
}

module.exports = RendaAction;
