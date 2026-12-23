const VALID_INFLUENCES = new Set(['Duque', 'Assassino', 'Capitao', 'Embaixador', 'Condessa']);

/**
 * Classe base para estratégias de ação do Coup (Strategy + Template Method).
 * O método declare() fixa o esqueleto invariante de validações gerais e delega
 * o comportamento específico às subclasses.
 */
class BaseActionStrategy {
    constructor({
        id,
        type,
        cost = 0,
        requiredInfluence = null,
        canBeChallenged = false,
        canBeBlockedBy = [],
        blockScope = 'NONE'
    }) {
        this.id = id;
        this.type = type;
        this.cost = cost;
        this.requiredInfluence = requiredInfluence;
        this.canBeChallenged = canBeChallenged;
        this.canBeBlockedBy = Object.freeze([...canBeBlockedBy]);
        this.blockScope = blockScope;
    }

    requiresTarget() {
        return this.blockScope === 'TARGET';
    }

    requiresReaction() {
        return this.canBeChallenged || this.canBeBlockedBy.length > 0;
    }

    getActionDetails() {
        return {
            canBeChallenged: this.canBeChallenged,
            canBeBlockedBy: [...this.canBeBlockedBy],
            blockScope: this.blockScope
        };
    }

    /**
     * Hook opcional para validações específicas na declaração (ex.: palpite do Golpe de Estado).
     */
    validateDeclaration() {
        return null;
    }

    /**
     * Template Method: validações gerais invariantes + cobrança + transição ou resolução imediata.
     */
    declare({ room, player, targetId, guessedInfluence, transitionTo, advanceTurn }) {
        if (!player.isAlive) {
            return { success: false, message: 'Jogadores eliminados não podem agir.' };
        }
        if (room.currentTurn !== player.id) {
            return { success: false, message: 'Não é o seu turno.' };
        }
        if (player.coins >= 10 && this.id !== 'GOLPE_DE_ESTADO') {
            return {
                success: false,
                message: 'Você atingiu o limite de 10 moedas! Sua única ação permitida é o Golpe de Estado.'
            };
        }
        if (player.coins < this.cost) {
            return { success: false, message: `Moedas insuficientes. Custo: ${this.cost}.` };
        }

        const needsTarget = this.requiresTarget();
        let targetPlayer = null;

        if (needsTarget) {
            if (!targetId) {
                return { success: false, message: 'Esta ação exige que você selecione um alvo.' };
            }
            if (targetId === player.id) {
                return { success: false, message: 'Você não pode ser o alvo da própria ação.' };
            }
            targetPlayer = room.players.find((p) => p.id === targetId);
            if (!targetPlayer || !targetPlayer.isAlive) {
                return { success: false, message: 'Alvo inválido ou já eliminado.' };
            }
        }

        const specificError = this.validateDeclaration({ room, player, targetPlayer, guessedInfluence });
        if (specificError) {
            return { success: false, message: specificError };
        }

        // Cobrança ocorre somente após TODAS as validações passarem
        player.coins -= this.cost;

        room.pendingAction = {
            actionId: this.id,
            sourceId: player.id,
            targetId: needsTarget ? targetId : null,
            allowedBy: []
        };

        if (this.requiresReaction()) {
            transitionTo(room, 'WAITING_FOR_REACTIONS');
            return {
                success: true,
                requiresReaction: true,
                pendingAction: room.pendingAction,
                actionDetails: this.getActionDetails()
            };
        }

        return this.resolveImmediate({ room, player, targetPlayer, targetId, guessedInfluence, advanceTurn });
    }

    /**
     * Hook para ações imediatas (sem janela de reação).
     */
    resolveImmediate({ room, player, targetPlayer, advanceTurn }) {
        this.applyEffect(room, player, targetPlayer);
        room.pendingAction = null;
        advanceTurn(room);
        return { success: true, requiresReaction: false, executedAction: this.id };
    }

    /**
     * Hook para resolução de ações após consenso, timeout ou contestação falha.
     */
    resolve({ room, player, targetPlayer, transitionTo, advanceTurn }) {
        this.applyEffect(room, player, targetPlayer);
        room.pendingAction = null;
        advanceTurn(room);
        return {
            success: true,
            nextStep: 'NONE',
            actionId: this.id,
            sourceName: player.name
        };
    }

    /**
     * Efeito concreto sobrescrito pelas ações simples.
     */
    applyEffect() {}

    // Alias de compatibilidade com a assinatura antiga de actions.js
    execute(room, player, targetPlayer) {
        return this.applyEffect(room, player, targetPlayer);
    }
}

module.exports = { BaseActionStrategy, VALID_INFLUENCES };
