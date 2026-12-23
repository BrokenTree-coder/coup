const { BaseRoomState } = require('./BaseRoomState');
const { fisherYatesShuffle } = require('../deck');

class WaitingForReactionsState extends BaseRoomState {
    constructor() {
        super('WAITING_FOR_REACTIONS');
    }

    allowAction(room, { socketId }) {
        if (!room.pendingAction) {
            return { success: false, message: 'Não há ação aguardando reações.' };
        }

        const player = room.players.find((p) => p.socketId === socketId);
        if (!player) return { success: false, message: 'Jogador não encontrado.' };

        if (!player.isAlive) {
            return { success: false, message: 'Jogadores eliminados não podem participar das reações.' };
        }

        if (room.pendingAction.sourceId === player.id) {
            return { success: false, message: 'Você não precisa permitir a sua própria ação.' };
        }

        if (room.pendingAction.type === 'BLOCK') {
            if (player.id !== room.pendingAction.targetId) {
                return { success: false, message: 'Apenas quem sofreu o bloqueio pode permiti-lo.' };
            }
            return { success: true, allAllowed: true };
        }

        if (room.pendingAction.allowedBy.includes(player.id)) {
            return { success: false, message: 'Você já permitiu esta ação.' };
        }

        room.pendingAction.allowedBy.push(player.id);
        const aliveOpponents = room.players.filter(
            (p) => p.isAlive && p.id !== room.pendingAction.sourceId
        ).length;

        return {
            success: true,
            allAllowed: room.pendingAction.allowedBy.length >= aliveOpponents
        };
    }

    blockAction(room, { socketId, blockInfluenceName }, ctx) {
        if (!room.pendingAction) {
            return { success: false, message: 'Não há nada para bloquear agora.' };
        }

        if (room.pendingAction.type === 'BLOCK') {
            return { success: false, message: 'Não é possível bloquear um bloqueio.' };
        }

        const player = room.players.find((p) => p.socketId === socketId);
        if (!player) return { success: false, message: 'Jogador não encontrado.' };

        if (!player.isAlive) {
            return { success: false, message: 'Jogadores eliminados não podem bloquear ações.' };
        }

        if (player.id === room.pendingAction.sourceId) {
            return { success: false, message: 'Você não pode bloquear a sua própria ação.' };
        }

        const action = ctx.actions[room.pendingAction.actionId];
        if (!action || action.canBeBlockedBy.length === 0 || action.blockScope === 'NONE') {
            return { success: false, message: 'Esta ação não pode ser bloqueada.' };
        }

        if (action.blockScope === 'TARGET' && player.id !== room.pendingAction.targetId) {
            return { success: false, message: 'Apenas o alvo da ação pode bloqueá-la.' };
        }

        if (!action.canBeBlockedBy.includes(blockInfluenceName)) {
            return { success: false, message: `${blockInfluenceName} não pode bloquear ${action.id}.` };
        }

        ctx.roomStore.clearReactionTimeout(room.id);

        const originalActionBackup = { ...room.pendingAction };

        room.pendingAction = {
            type: 'BLOCK',
            actionId: originalActionBackup.actionId,
            sourceId: player.id,
            targetId: originalActionBackup.sourceId,
            requiredInfluence: blockInfluenceName,
            originalAction: originalActionBackup
        };

        return { success: true, pendingAction: room.pendingAction };
    }

    challengeAction(room, { socketId }, ctx) {
        if (!room.pendingAction) {
            return { success: false, message: 'Não há ação para contestar.' };
        }

        const challenger = room.players.find((p) => p.socketId === socketId);
        if (!challenger) return { success: false, message: 'Jogador não encontrado.' };

        const challengerId = challenger.id;
        const { actionId, sourceId, type, requiredInfluence } = room.pendingAction;

        if (!challenger.isAlive) {
            return { success: false, message: 'Jogadores eliminados não podem contestar jogadas.' };
        }

        if (challengerId === sourceId) {
            return { success: false, message: 'Você não pode contestar sua própria jogada.' };
        }

        if (type === 'BLOCK') {
            if (challengerId !== room.pendingAction.targetId) {
                return { success: false, message: 'Apenas quem sofreu o bloqueio pode contestá-lo.' };
            }
        } else {
            const action = ctx.actions[actionId];
            if (!action || !action.canBeChallenged) {
                return { success: false, message: 'Esta ação não pode ser contestada.' };
            }
        }

        ctx.roomStore.clearReactionTimeout(room.id);

        const actor = room.players.find((p) => p.id === sourceId);
        const influenceToAudit = type === 'BLOCK' ? requiredInfluence : ctx.actions[actionId].requiredInfluence;
        const hasRequiredInfluence = actor.influences.includes(influenceToAudit);

        ctx.transitionTo(room, 'WAITING_FOR_REVEAL');

        if (hasRequiredInfluence) {
            const cardIndex = actor.influences.indexOf(influenceToAudit);
            actor.influences.splice(cardIndex, 1);

            room.deck.push(influenceToAudit);
            room.deck = fisherYatesShuffle(room.deck);
            actor.influences.push(room.deck.pop());

            if (type === 'BLOCK') {
                room.pendingAction = null;
            } else {
                room.pendingAction.status = 'CHALLENGE_FAILED_ACTION_PROCEEDS';
            }

            room.waitingRevealFrom = challengerId;

            return {
                success: true,
                challengeSuccessful: false,
                provedCard: influenceToAudit,
                actorId: actor.id,
                loserId: challengerId,
                message: `${challenger.name} contestou, mas ${actor.name} provou que tinha o ${influenceToAudit}! A carta foi trocada no baralho e ${challenger.name} deve escolher uma carta para perder secretamente.`
            };
        }

        if (type === 'BLOCK') {
            room.pendingAction = room.pendingAction.originalAction;
            room.pendingAction.status = 'CHALLENGE_FAILED_ACTION_PROCEEDS';
        } else {
            room.pendingAction = null;
        }

        room.waitingRevealFrom = sourceId;

        return {
            success: true,
            challengeSuccessful: true,
            provedCard: null,
            loserId: sourceId,
            message: `${challenger.name} contestou com sucesso! ${actor.name} estava blefando e deve escolher uma carta para perder secretamente.`
        };
    }

    resolvePendingAction(room, ctx) {
        if (!room.pendingAction) {
            return { success: false, message: 'Não há ação pendente para resolver.' };
        }

        const { actionId, sourceId, targetId, type } = room.pendingAction;
        const player = room.players.find((p) => p.id === sourceId);

        if (type === 'BLOCK') {
            room.pendingAction = null;
            ctx.advanceTurn(room);
            return {
                success: true,
                isBlock: true,
                sourceName: player.name
            };
        }

        const targetPlayer = targetId ? room.players.find((p) => p.id === targetId) : null;
        const actionStrategy = ctx.actions[actionId];

        return actionStrategy.resolve({
            room,
            player,
            targetPlayer,
            transitionTo: ctx.transitionTo,
            advanceTurn: ctx.advanceTurn
        });
    }
}

module.exports = { WaitingForReactionsState };
