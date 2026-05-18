// game/actions.js

const ACTIONS = {
    // --- AÇÕES GERAIS ---
    RENDA: {
        id: 'RENDA',
        type: 'geral',
        cost: 0,
        canBeChallenged: false,
        canBeBlockedBy: [],
        blockScope: 'NONE', 
        execute: (room, player) => {
            player.coins += 1;
        }
    },
    AJUDA_EXTERNA: {
        id: 'AJUDA_EXTERNA',
        type: 'geral',
        cost: 0,
        canBeChallenged: false,
        canBeBlockedBy: ['Duque'],
        blockScope: 'ANYONE', // Qualquer jogador da mesa pode intervir
        execute: (room, player) => {
            player.coins += 2;
        }
    },
    GOLPE_DE_ESTADO: {
        id: 'GOLPE_DE_ESTADO',
        type: 'geral',
        cost: 7,
        canBeChallenged: false,
        canBeBlockedBy: [],
        blockScope: 'NONE',
        execute: (room, player, targetPlayer) => {
            // O custo foi cobrado na declaração.
            // O dano letal "Sniper" é tratado na máquina de estados.
        }
    },

    // --- AÇÕES DE PERSONAGENS ---
    TAXA: {
        id: 'TAXA',
        type: 'personagem',
        requiredInfluence: 'Duque',
        cost: 0,
        canBeChallenged: true,
        canBeBlockedBy: [],
        blockScope: 'NONE',
        execute: (room, player) => {
            player.coins += 3;
        }
    },
    ASSASSINAR: {
        id: 'ASSASSINAR',
        type: 'personagem',
        requiredInfluence: 'Assassino',
        cost: 3,
        canBeChallenged: true,
        canBeBlockedBy: ['Condessa'],
        blockScope: 'TARGET', // Exclusivo: Só a vítima pode bloquear
        execute: (room, player, targetPlayer) => {
            // O custo foi cobrado na declaração.
            // O dano letal é tratado pela transição para WAITING_FOR_REVEAL no Controller.
        }
    },
    ROUBAR: {
        id: 'ROUBAR',
        type: 'personagem',
        requiredInfluence: 'Capitao',
        cost: 0,
        canBeChallenged: true,
        canBeBlockedBy: ['Capitao', 'Embaixador'],
        blockScope: 'TARGET', // Exclusivo: Só a vítima pode bloquear
        execute: (room, player, targetPlayer) => {
            const stolenAmount = Math.min(2, targetPlayer.coins);
            targetPlayer.coins -= stolenAmount;
            player.coins += stolenAmount;
        }
    },
    TROCAR: {
        id: 'TROCAR',
        type: 'personagem',
        requiredInfluence: 'Embaixador',
        cost: 0,
        canBeChallenged: true,
        canBeBlockedBy: [],
        blockScope: 'NONE',
        execute: (room, player) => {}
    }
};

module.exports = { ACTIONS };