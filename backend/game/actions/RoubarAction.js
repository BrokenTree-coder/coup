const { BaseActionStrategy } = require('./BaseActionStrategy');

class RoubarAction extends BaseActionStrategy {
    constructor() {
        super({
            id: 'ROUBAR',
            type: 'personagem',
            requiredInfluence: 'Capitao',
            cost: 0,
            canBeChallenged: true,
            canBeBlockedBy: ['Capitao', 'Embaixador'],
            blockScope: 'TARGET'
        });
    }

    applyEffect(room, player, targetPlayer) {
        const stolenAmount = Math.min(2, targetPlayer.coins);
        targetPlayer.coins -= stolenAmount;
        player.coins += stolenAmount;
    }
}

module.exports = RoubarAction;
