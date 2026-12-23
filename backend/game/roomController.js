// game/roomController.js
const crypto = require('crypto');
const { generateDeck, fisherYatesShuffle } = require('./deck');
const { ACTIONS } = require('./actions'); // Importando o livro de regras
const rankingService = require('../services/rankingService');

const VALID_INFLUENCES = new Set(['Duque', 'Assassino', 'Capitao', 'Embaixador', 'Condessa']);

// Memória volátil centralizada
const rooms = new Map();

function generatePlayerId() {
    return 'player_' + crypto.randomBytes(8).toString('hex');
}

function generateRoomId() {
    let roomId;
    do {
        roomId = crypto.randomBytes(3).toString('hex').toUpperCase();
    } while (rooms.has(roomId));
    return roomId;
}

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

function clearRoomTimers(room) {
    if (!room) return;
    if (room.timerId) {
        clearTimeout(room.timerId);
        room.timerId = null;
    }
    if (room.gcTimerId) {
        clearTimeout(room.gcTimerId);
        room.gcTimerId = null;
    }
}

function createRoom(playerName, socketId, userId = playerName) {
    const cleanName = typeof playerName === 'string' ? playerName.trim() : '';
    const cleanUserId = typeof userId === 'string' ? userId.trim() : '';

    if (!cleanName || !cleanUserId) {
        return { success: false, message: 'Identidade do jogador inválida.' };
    }

    const roomId = generateRoomId();
    const playerId = generatePlayerId();

    const roomState = {
        id: roomId,
        host: playerId,
        players: [{
            id: playerId,
            userId: cleanUserId,
            socketId: socketId,
            name: cleanName,
            isOnline: true
        }],
        state: 'WAITING_FOR_PLAYERS'
    };

    rooms.set(roomId, roomState);
    return { success: true, roomId, playerId, room: roomState };
}

function joinRoom(roomId, playerName, socketId, userId = playerName) {
    const cleanName = typeof playerName === 'string' ? playerName.trim() : '';
    const cleanUserId = typeof userId === 'string' ? userId.trim() : '';
    if (!cleanName || !cleanUserId) {
        return { success: false, message: 'Identidade do jogador inválida.' };
    }

    const room = rooms.get(roomId);

    if (!room) return { success: false, message: "Sala não encontrada." };
    if (room.state !== 'WAITING_FOR_PLAYERS') return { success: false, message: "A partida já começou." };

    const MAX_PLAYERS = 10;
    if (room.players.length >= MAX_PLAYERS) {
        return { success: false, message: `A sala já atingiu o limite de ${MAX_PLAYERS} jogadores.` };
    }

    const alreadyInRoom = room.players.some((p) => p.userId === cleanUserId);
    if (alreadyInRoom) {
        return { success: false, message: "Você já está nesta sala." };
    }

    const playerId = generatePlayerId();

    room.players.push({
        id: playerId,
        userId: cleanUserId,
        socketId: socketId,
        name: cleanName,
        isOnline: true
    });
    return { success: true, room, playerId };
}

function startGame(roomId, socketId) {
    const room = rooms.get(roomId);

    if (!room) return { success: false, message: "Sala não encontrada." };
    if (room.state !== 'WAITING_FOR_PLAYERS') return { success: false, message: "A partida já está em andamento." };
    if (room.players.length < 2) return { success: false, message: "Mínimo de 2 jogadores para iniciar." };

    // Traduz o socket para o jogador real
    const player = room.players.find(p => p.socketId === socketId);
    if (!player) return { success: false, message: "Jogador não encontrado." };

    if (room.host !== player.id) return { success: false, message: "Apenas o Host pode iniciar a partida." };

    room.state = 'IN_PROGRESS';
    const deck = generateDeck(room.players.length);
    room.deck = deck;
    room.publicDeadCards = [];
    room.pendingAction = null;
    room.waitingRevealFrom = null;
    room.waitingExchangeFrom = null;
    room.exchangePool = null;

    room.currentTurn = room.players[0].id;

    room.players.forEach(p => {
        p.coins = 2;
        p.influences = [deck.pop(), deck.pop()];
        p.isAlive = true;
    });

    return { success: true, room };
}

function declareAction(roomId, socketId, actionId, targetId = null, guessedInfluence = null) {
    const room = rooms.get(roomId);

    if (!room) return { success: false, message: "Sala não encontrada." };
    if (room.state !== 'IN_PROGRESS') return { success: false, message: "O jogo não está em andamento." };

    const player = room.players.find(p => p.socketId === socketId);
    if (!player) return { success: false, message: "Jogador não encontrado." };

    if (!player.isAlive) return { success: false, message: "Jogadores eliminados não podem agir." };
    if (room.currentTurn !== player.id) return { success: false, message: "Não é o seu turno." };

    // --- REGRA CRÍTICA: OBRIGATORIEDADE DO GOLPE DE ESTADO ---
    if (player.coins >= 10 && actionId !== 'GOLPE_DE_ESTADO') {
        return { success: false, message: "Você atingiu o limite de 10 moedas! Sua única ação permitida é o Golpe de Estado." };
    }

    const action = ACTIONS[actionId];

    if (!action) return { success: false, message: "Ação inválida." };
    if (player.coins < action.cost) return { success: false, message: `Moedas insuficientes. Custo: ${action.cost}.` };

    const requiresTarget = action.id === 'GOLPE_DE_ESTADO' || action.blockScope === 'TARGET';
    let targetPlayer = null;

    if (requiresTarget) {
        if (!targetId) {
            return { success: false, message: "Esta ação exige que você selecione um alvo." };
        }
        if (targetId === player.id) {
            return { success: false, message: "Você não pode ser o alvo da própria ação." };
        }
        targetPlayer = room.players.find(p => p.id === targetId);
        if (!targetPlayer || !targetPlayer.isAlive) {
            return { success: false, message: "Alvo inválido ou já eliminado." };
        }
    }

    if (action.id === 'GOLPE_DE_ESTADO') {
        if (!guessedInfluence || !VALID_INFLUENCES.has(guessedInfluence)) {
            return { success: false, message: "Para o Golpe de Estado, você precisa adivinhar uma influência válida do alvo." };
        }
    }

    // Só cobra o custo após todas as validações passarem
    player.coins -= action.cost;

    room.pendingAction = {
        actionId: action.id,
        sourceId: player.id,
        targetId: requiresTarget ? targetId : null,
        allowedBy: []
    };

    if (action.canBeChallenged || action.canBeBlockedBy.length > 0) {
        room.state = 'WAITING_FOR_REACTIONS';
        return {
            success: true,
            requiresReaction: true,
            pendingAction: room.pendingAction,
            actionDetails: { canBeChallenged: action.canBeChallenged, blockScope: action.blockScope }
        };
    } else {
        action.execute(room, player, targetPlayer);

        if (action.id === 'GOLPE_DE_ESTADO') {
            const hasCard = targetPlayer.influences.includes(guessedInfluence);
            if (hasCard) {
                const cardIndex = targetPlayer.influences.indexOf(guessedInfluence);
                targetPlayer.influences.splice(cardIndex, 1);
                room.publicDeadCards.push(guessedInfluence);
                if (targetPlayer.influences.length === 0) targetPlayer.isAlive = false;

                room.pendingAction = null;
                nextTurn(room);
                return { success: true, requiresReaction: false, coupResult: 'SUCCESS', targetId, guessedInfluence };
            } else {
                room.pendingAction = null;
                nextTurn(room);
                return { success: true, requiresReaction: false, coupResult: 'FAIL', targetId, guessedInfluence };
            }
        }

        room.pendingAction = null;
        nextTurn(room);
        return { success: true, requiresReaction: false, executedAction: action.id };
    }
}

// Função chamada quando o tempo de reação esgota e ninguém contesta/bloqueia
function resolvePendingAction(roomId) {
    const room = rooms.get(roomId);

    if (!room || room.state !== 'WAITING_FOR_REACTIONS' || !room.pendingAction) {
        return { success: false, message: "Não há ação pendente para resolver." };
    }

    const { actionId, sourceId, targetId, type } = room.pendingAction;
    const player = room.players.find(p => p.id === sourceId);

    if (type === 'BLOCK') {
        room.pendingAction = null;
        nextTurn(room);
        return {
            success: true,
            isBlock: true,
            sourceName: player.name
        };
    }

    const targetPlayer = targetId ? room.players.find(p => p.id === targetId) : null;
    const action = ACTIONS[actionId];

    // Executa a ação (ex: dá as 3 moedas da Taxa)
    action.execute(room, player, targetPlayer);

    // Se a ação for letal (Assassinar), muda para WAITING_FOR_REVEAL
    if (action.id === 'ASSASSINAR') {
        room.state = 'WAITING_FOR_REVEAL';
        room.waitingRevealFrom = targetId;
        room.pendingAction = null;
        return { success: true, needsReveal: true, targetId: targetId, actionId: 'ASSASSINAR' };
    }

    // Gatilho do Embaixador
    else if (action.id === 'TROCAR') {
        room.state = 'WAITING_FOR_EXCHANGE';
        room.waitingExchangeFrom = sourceId;
        room.pendingAction = null;

        // Saca as 2 cartas do topo do baralho e registra o pool válido no servidor (anti-cheat)
        const drawnCards = [room.deck.pop(), room.deck.pop()];
        room.exchangePool = [...player.influences, ...drawnCards];

        return {
            success: true,
            needsExchange: true,
            drawnCards: drawnCards,
            targetId: sourceId,
            actionId: 'TROCAR',
            sourceName: player.name
        };
    }

    room.pendingAction = null;
    room.state = 'IN_PROGRESS';

    nextTurn(room);

    return {
        success: true,
        actionId: actionId,
        sourceName: player.name
    };
}

function allowAction(roomId, socketId) {
    const room = rooms.get(roomId);

    if (!room || room.state !== 'WAITING_FOR_REACTIONS' || !room.pendingAction) {
        return { success: false, message: "Não há ação aguardando reações." };
    }

    const player = room.players.find(p => p.socketId === socketId);
    if (!player) return { success: false, message: "Jogador não encontrado." };

    if (!player.isAlive) {
        return { success: false, message: "Jogadores eliminados não podem participar das reações." };
    }

    if (room.pendingAction.sourceId === player.id) {
        return { success: false, message: "Você não precisa permitir a sua própria ação." };
    }

    if (room.pendingAction.type === 'BLOCK') {
        if (player.id !== room.pendingAction.targetId) {
            return { success: false, message: "Apenas quem sofreu o bloqueio pode permiti-lo." };
        }
        return { success: true, allAllowed: true };
    }

    if (room.pendingAction.allowedBy.includes(player.id)) {
        return { success: false, message: "Você já permitiu esta ação." };
    }

    room.pendingAction.allowedBy.push(player.id);
    const aliveOpponents = room.players.filter(p => p.isAlive && p.id !== room.pendingAction.sourceId).length;

    if (room.pendingAction.allowedBy.length >= aliveOpponents) {
        return { success: true, allAllowed: true };
    }

    return { success: true, allAllowed: false };
}

function challengeAction(roomId, challengerSocketId) {
    const room = rooms.get(roomId);

    if (!room || room.state !== 'WAITING_FOR_REACTIONS' || !room.pendingAction) {
        return { success: false, message: "Não há ação para contestar." };
    }

    const challenger = room.players.find(p => p.socketId === challengerSocketId);
    if (!challenger) return { success: false, message: "Jogador não encontrado." };

    const challengerId = challenger.id;
    const { actionId, sourceId, type, requiredInfluence } = room.pendingAction;

    if (!challenger.isAlive) {
        return { success: false, message: "Jogadores eliminados não podem contestar jogadas." };
    }

    if (challengerId === sourceId) {
        return { success: false, message: "Você não pode contestar sua própria jogada." };
    }

    if (type === 'BLOCK') {
        if (challengerId !== room.pendingAction.targetId) {
            return { success: false, message: "Apenas quem sofreu o bloqueio pode contestá-lo." };
        }
    } else {
        const action = ACTIONS[actionId];
        if (!action.canBeChallenged) {
            return { success: false, message: "Esta ação não pode ser contestada." };
        }
    }

    if (room.timerId) {
        clearTimeout(room.timerId);
        room.timerId = null;
    }

    const actor = room.players.find(p => p.id === sourceId);

    const influenceToAudit = type === 'BLOCK' ? requiredInfluence : ACTIONS[actionId].requiredInfluence;
    const hasRequiredInfluence = actor.influences.includes(influenceToAudit);

    room.state = 'WAITING_FOR_REVEAL';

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
            message: `${challenger.name} contestou, mas ${actor.name} provou que tinha o ${influenceToAudit}! A carta foi trocada no baralho e ${challenger.name} deve escolher uma carta para perder secretamente.`
        };
    } else {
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
            message: `${challenger.name} contestou com sucesso! ${actor.name} estava blefando e deve escolher uma carta para perder secretamente.`
        };
    }
}

// Função auxiliar para encontrar o próximo jogador vivo
function nextTurn(room) {
    // Garante que nenhum jogador vivo ultrapasse o teto máximo do jogo
    room.players.forEach(p => {
        if (p.isAlive && p.coins > 10) {
            p.coins = 10;
        }
    });

    const alivePlayers = room.players.filter(p => p.isAlive);

    // Se só sobrou um, o jogo acabou
    if (alivePlayers.length <= 1) {
        room.state = 'FINISHED';
        room.winner = alivePlayers[0]?.name;

        // GATILHO PARA O MONGODB (usando identidade autenticada do vencedor):
        if (room.winner) {
            Promise.resolve(rankingService.saveVictory(room.winner)).catch((err) => {
                console.error(`[Ranking] Falha assíncrona ao registrar vitória de ${room.winner}:`, err);
            });
        }

        // GARBAGE COLLECTION (FIM DE JOGO)
        // Destrói a sala após 30 segundos para que os jogadores possam ver a tela final
        room.gcTimerId = setTimeout(() => {
            if (rooms.has(room.id)) {
                clearRoomTimers(room);
                rooms.delete(room.id);
                console.log(`[GC] Sala ${room.id} deletada da memória (Fim de Jogo).`);
            }
        }, 0.5 * 60 * 1000);

        return;
    }

    const currentIndex = room.players.findIndex(p => p.id === room.currentTurn);
    let nextIndex = (currentIndex + 1) % room.players.length;

    // Pula jogadores mortos
    while (!room.players[nextIndex].isAlive) {
        nextIndex = (nextIndex + 1) % room.players.length;
    }

    room.currentTurn = room.players[nextIndex].id;
    room.state = 'IN_PROGRESS';
}

function revealInfluence(roomId, socketId, influenceName) {
    const room = rooms.get(roomId);
    if (!room) return { success: false, message: "Sala não encontrada." };

    const player = room.players.find(p => p.socketId === socketId);
    if (!player) return { success: false, message: "Jogador não encontrado." };

    if (room.state !== 'WAITING_FOR_REVEAL' || room.waitingRevealFrom !== player.id) {
        return { success: false, message: "Não é o momento de perder carta ou não é sua vez." };
    }

    const cardIndex = player.influences.indexOf(influenceName);

    if (cardIndex === -1) {
        return { success: false, message: "Você não possui essa influência para descartar." };
    }

    player.influences.splice(cardIndex, 1);
    room.deck.push(influenceName);
    room.deck = fisherYatesShuffle(room.deck);

    if (player.influences.length === 0) {
        player.isAlive = false;
    }

    let pendingToExecute = null;
    if (room.pendingAction && room.pendingAction.status === 'CHALLENGE_FAILED_ACTION_PROCEEDS') {
        pendingToExecute = room.pendingAction;
    }

    room.waitingRevealFrom = null;
    room.pendingAction = null;

    if (pendingToExecute) {
        const actor = room.players.find(p => p.id === pendingToExecute.sourceId);
        const targetPlayer = pendingToExecute.targetId ? room.players.find(p => p.id === pendingToExecute.targetId) : null;

        ACTIONS[pendingToExecute.actionId].execute(room, actor, targetPlayer);

        if (pendingToExecute.actionId === 'TROCAR') {
            room.state = 'WAITING_FOR_EXCHANGE';
            room.waitingExchangeFrom = pendingToExecute.sourceId;
            const drawnCards = [room.deck.pop(), room.deck.pop()];
            room.exchangePool = [...actor.influences, ...drawnCards];

            return { success: true, room, nextStep: 'EXCHANGE', targetId: pendingToExecute.sourceId, drawnCards };
        }

        if (pendingToExecute.actionId === 'ASSASSINAR' && targetPlayer && targetPlayer.isAlive) {
            room.state = 'WAITING_FOR_REVEAL';
            room.waitingRevealFrom = pendingToExecute.targetId;

            return { success: true, room, nextStep: 'REVEAL', targetId: pendingToExecute.targetId };
        }
    }

    nextTurn(room);
    return { success: true, room, nextStep: 'NONE' };
}

function blockAction(roomId, socketId, blockInfluenceName) {
    const room = rooms.get(roomId);

    if (!room || room.state !== 'WAITING_FOR_REACTIONS' || !room.pendingAction) {
        return { success: false, message: "Não há nada para bloquear agora." };
    }

    if (room.pendingAction.type === 'BLOCK') {
        return { success: false, message: "Não é possível bloquear um bloqueio." };
    }

    const player = room.players.find(p => p.socketId === socketId);
    if (!player) return { success: false, message: "Jogador não encontrado." };

    if (!player.isAlive) {
        return { success: false, message: "Jogadores eliminados não podem bloquear ações." };
    }

    if (player.id === room.pendingAction.sourceId) {
        return { success: false, message: "Você não pode bloquear a sua própria ação." };
    }

    const action = ACTIONS[room.pendingAction.actionId];
    if (!action || action.canBeBlockedBy.length === 0 || action.blockScope === 'NONE') {
        return { success: false, message: "Esta ação não pode ser bloqueada." };
    }

    // Autorização no servidor: respeita blockScope (TARGET vs ANYONE)
    if (action.blockScope === 'TARGET' && player.id !== room.pendingAction.targetId) {
        return { success: false, message: "Apenas o alvo da ação pode bloqueá-la." };
    }

    if (!action.canBeBlockedBy.includes(blockInfluenceName)) {
        return { success: false, message: `${blockInfluenceName} não pode bloquear ${action.id}.` };
    }

    if (room.timerId) {
        clearTimeout(room.timerId);
        room.timerId = null;
    }

    const originalActionBackup = { ...room.pendingAction };

    room.pendingAction = {
        type: 'BLOCK',
        actionId: originalActionBackup.actionId,
        sourceId: player.id,
        targetId: originalActionBackup.sourceId,
        requiredInfluence: blockInfluenceName,
        originalAction: originalActionBackup
    };

    room.state = 'WAITING_FOR_REACTIONS';

    return { success: true, pendingAction: room.pendingAction };
}

function resolveExchange(roomId, socketId, keptCards, returnedCards) {
    const room = rooms.get(roomId);
    if (!room) return { success: false, message: "Sala não encontrada." };

    const player = room.players.find(p => p.socketId === socketId);
    if (!player) return { success: false, message: "Jogador não encontrado." };

    if (room.state !== 'WAITING_FOR_EXCHANGE' || room.waitingExchangeFrom !== player.id) {
        return { success: false, message: "Não é o momento de trocar cartas ou não é a sua vez." };
    }

    if (!Array.isArray(keptCards) || !Array.isArray(returnedCards)) {
        return { success: false, message: "Formato inválido para as cartas da troca." };
    }

    if (returnedCards.length !== 2) {
        return { success: false, message: "Você deve devolver exatamente 2 cartas ao baralho." };
    }
    if (keptCards.length !== player.influences.length) {
        return { success: false, message: "Você selecionou uma quantidade inválida de cartas para manter." };
    }

    // Validação anti-cheat: garante que as cartas mantidas + devolvidas são exatamente o pool sorteado
    if (Array.isArray(room.exchangePool)) {
        const submittedCards = [...keptCards, ...returnedCards];
        if (!sameCardMultiset(submittedCards, room.exchangePool)) {
            return { success: false, message: "As cartas enviadas não correspondem às cartas disponíveis na troca." };
        }
    }

    player.influences = [...keptCards];
    room.deck.push(...returnedCards);
    room.deck = fisherYatesShuffle(room.deck);

    room.waitingExchangeFrom = null;
    room.exchangePool = null;
    nextTurn(room);

    return { success: true };
}

function disconnectPlayerBySocket(socketId) {
    let disconnectedPlayer = null;
    let targetRoomId = null;

    // Procura em todas as salas quem era o dono desse socket
    for (const [roomId, room] of rooms.entries()) {
        const player = room.players.find(p => p.socketId === socketId);
        if (player) {
            player.isOnline = false;
            disconnectedPlayer = player;
            targetRoomId = roomId;

            // GARBAGE COLLECTION (SALA FANTASMA)
            const hasOnlinePlayers = room.players.some(p => p.isOnline);
            if (!hasOnlinePlayers) {
                clearRoomTimers(room);
                rooms.delete(roomId);
                console.log(`[GC] Sala ${roomId} deletada da memória (Abandonada por todos).`);
            }

            break;
        }
    }

    return { player: disconnectedPlayer, roomId: targetRoomId };
}

function reconnectPlayer(roomId, playerId, newSocketId, authenticatedUserId) {
    const room = rooms.get(roomId);
    if (!room) return { success: false, message: "Sala não encontrada." };

    const player = room.players.find(p => p.id === playerId);
    if (!player) return { success: false, message: "Jogador não encontrado nesta sala." };

    // Impede sequestro de sessão (fail-closed): exige identidade autenticada correspondente ao dono
    if (!authenticatedUserId || player.userId !== authenticatedUserId) {
        return { success: false, message: "Você não tem permissão para reconectar nesta sessão." };
    }

    player.socketId = newSocketId;
    player.isOnline = true;

    return { success: true, room, player };
}

function rematch(roomId, socketId) {
    const room = rooms.get(roomId);

    if (!room) return { success: false, message: "Sala não encontrada." };
    if (room.state !== 'FINISHED') return { success: false, message: "A partida ainda não acabou." };

    const player = room.players.find(p => p.socketId === socketId);
    if (!player) return { success: false, message: "Jogador não encontrado." };

    // Apenas o Host pode reiniciar a partida
    if (room.host !== player.id) return { success: false, message: "Apenas o Host pode reiniciar a partida." };

    // Desarma o timer de GC
    if (room.gcTimerId) {
        clearTimeout(room.gcTimerId);
        room.gcTimerId = null;
        console.log(`[GC] Destruição da sala ${roomId} cancelada. Partida reiniciada.`);
    }

    room.state = 'IN_PROGRESS';
    room.winner = null;
    room.publicDeadCards = [];
    room.pendingAction = null;
    room.waitingRevealFrom = null;
    room.waitingExchangeFrom = null;
    room.exchangePool = null;

    const deck = generateDeck(room.players.length);
    room.deck = deck;
    room.currentTurn = room.players[0].id;

    room.players.forEach(p => {
        p.coins = 2;
        p.influences = [deck.pop(), deck.pop()];
        p.isAlive = true;
    });

    return { success: true, room };
}

module.exports = {
    createRoom,
    joinRoom,
    startGame,
    declareAction,
    resolvePendingAction,
    allowAction,
    challengeAction,
    nextTurn,
    revealInfluence,
    blockAction,
    resolveExchange,
    disconnectPlayerBySocket,
    reconnectPlayer,
    rematch,
    rooms
};
