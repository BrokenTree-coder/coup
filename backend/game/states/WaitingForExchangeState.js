const { BaseRoomState } = require('./BaseRoomState');
const { fisherYatesShuffle } = require('../deck');

function sameCardMultiset(listA, listB) {
    if (!Array.isArray(listA) || !Array.isArray(listB) || listA.length !== listB.length) {
        return false;
    }
    const counts = new Map();
    for (const card of listA) {
        counts.set(card, (counts.get(card) || 0) + 1);
    }
    for (const card of listB) {
        const current = counts.get(card) || 0;
        if (current <= 0) return false;
        counts.set(card, current - 1);
    }
    return true;
}

class WaitingForExchangeState extends BaseRoomState {
    constructor() {
        super('WAITING_FOR_EXCHANGE');
    }

    resolveExchange(room, { socketId, keptCards, returnedCards }, ctx) {
        const player = room.players.find((p) => p.socketId === socketId);
        if (!player) return { success: false, message: 'Jogador não encontrado.' };

        if (room.waitingExchangeFrom !== player.id) {
            return { success: false, message: 'Não é o momento de trocar cartas ou não é a sua vez.' };
        }

        if (!Array.isArray(keptCards) || !Array.isArray(returnedCards)) {
            return { success: false, message: 'Formato inválido para as cartas da troca.' };
        }

        if (returnedCards.length !== 2) {
            return { success: false, message: 'Você deve devolver exatamente 2 cartas ao baralho.' };
        }

        if (keptCards.length !== player.influences.length) {
            return { success: false, message: 'Você selecionou uma quantidade inválida de cartas para manter.' };
        }

        // Validação anti-cheat: verifica se as cartas correspondem exatamente ao pool sorteado
        if (Array.isArray(room.exchangePool)) {
            const submittedCards = [...keptCards, ...returnedCards];
            if (!sameCardMultiset(submittedCards, room.exchangePool)) {
                return {
                    success: false,
                    message: 'As cartas enviadas não correspondem às cartas disponíveis na troca.'
                };
            }
        }

        player.influences = [...keptCards];
        room.deck.push(...returnedCards);
        room.deck = fisherYatesShuffle(room.deck);

        room.waitingExchangeFrom = null;
        room.exchangePool = null;
        ctx.advanceTurn(room);

        return { success: true, player };
    }
}

module.exports = { WaitingForExchangeState };
