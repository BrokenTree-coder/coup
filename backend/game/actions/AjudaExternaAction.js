const { BaseActionStrategy } = require('./BaseActionStrategy');

class AjudaExternaAction extends BaseActionStrategy {
    constructor() {
        super({
            id: 'AJUDA_EXTERNA',
            type: 'geral',
            cost: 0,
            canBeChallenged: false,
            canBeBlockedBy: ['Duque'],
            blockScope: 'ANYONE'
        });
    }

    applyEffect(room, player) {
        player.coins += 2;
    }
}

module.exports = AjudaExternaAction;
