const { BaseActionStrategy, VALID_INFLUENCES } = require('./BaseActionStrategy');

class GolpeDeEstadoAction extends BaseActionStrategy {
    constructor() {
        super({
            id: 'GOLPE_DE_ESTADO',
            type: 'geral',
            cost: 7,
            canBeChallenged: false,
            canBeBlockedBy: [],
            blockScope: 'NONE'
        });
    }

    requiresTarget() {
        return true;
    }

    validateDeclaration({ guessedInfluence }) {
        if (!guessedInfluence || !VALID_INFLUENCES.has(guessedInfluence)) {
            return 'Para o Golpe de Estado, você precisa adivinhar uma influência válida do alvo.';
        }
        return null;
    }

    resolveImmediate({ room, targetPlayer, targetId, guessedInfluence, advanceTurn }) {
        const cardIndex = targetPlayer.influences.indexOf(guessedInfluence);
        room.pendingAction = null;

        if (cardIndex !== -1) {
            targetPlayer.influences.splice(cardIndex, 1);
            room.publicDeadCards.push(guessedInfluence);
            if (targetPlayer.influences.length === 0) {
                targetPlayer.isAlive = false;
            }
            advanceTurn(room);
            return {
                success: true,
                requiresReaction: false,
                coupResult: 'SUCCESS',
                targetId,
                guessedInfluence
            };
        }

        advanceTurn(room);
        return {
            success: true,
            requiresReaction: false,
            coupResult: 'FAIL',
            targetId,
            guessedInfluence
        };
    }
}

module.exports = GolpeDeEstadoAction;
