// game/roomController.js
const { generateDeck, fisherYatesShuffle } = require('./deck');
const { ACTIONS } = require('./actions'); // Importando o livro de regras
const rankingService = require('../services/rankingService');

// Memória volátil centralizada
const rooms = new Map();

// Função auxiliar simples para gerar IDs únicos para os jogadores
function generatePlayerId() {
    return 'player_' + Math.random().toString(36).substring(2, 10);
}

function createRoom(playerName, socketId) {
    const roomId = Math.random().toString(36).substring(2, 8).toUpperCase();
    const playerId = generatePlayerId();
    
    const roomState = {
        id: roomId,
        host: playerId,
        players: [{ 
            id: playerId, 
            socketId: socketId,
            name: playerName ,
            isOnline: true       // Flag de conexão
        }],
        state: 'WAITING_FOR_PLAYERS'
    };

    rooms.set(roomId, roomState);
    return { success: true, roomId, playerId, room: roomState };
}

function joinRoom(roomId, playerName, socketId) {
    const room = rooms.get(roomId);

    if (!room) return { success: false, message: "Sala não encontrada." };
    if (room.state !== 'WAITING_FOR_PLAYERS') return { success: false, message: "A partida já começou." };
    
    const MAX_PLAYERS = 10;
    if (room.players.length >= MAX_PLAYERS) {
        return { success: false, message: `A sala já atingiu o limite de ${MAX_PLAYERS} jogadores.` };
    }

    const playerId = generatePlayerId();

    room.players.push({
        id: playerId, 
        socketId: socketId, 
        name: playerName,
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

    room.currentTurn = room.players[0].id; // Continua usando o ID permanente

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

    // Traduz o socket para o jogador real
    const player = room.players.find(p => p.socketId === socketId);
    if (!player) return { success: false, message: "Jogador não encontrado." };

    // Agora validamos o turno contra o player.id (identidade), não contra o socket
    if (room.currentTurn !== player.id) return { success: false, message: "Não é o seu turno." };

    // --- REGRA CRÍTICA: OBRIGATORIEDADE DO GOLPE DE ESTADO ---
    if (player.coins >= 10 && actionId !== 'GOLPE_DE_ESTADO') {
        return { success: false, message: "Você atingiu o limite de 10 moedas! Sua única ação permitida é o Golpe de Estado." };
    }

    const action = ACTIONS[actionId];

    if (!action) return { success: false, message: "Ação inválida." };
    if (player.coins < action.cost) return { success: false, message: `Moedas insuficientes. Custo: ${action.cost}.` };

    player.coins -= action.cost;

    if ((action.id === 'GOLPE_DE_ESTADO' || action.blockScope === 'TARGET') && !targetId) {
        return { success: false, message: "Esta ação exige que você selecione um alvo." };
    }

    if (action.id === 'GOLPE_DE_ESTADO' && !guessedInfluence) {
        return { success: false, message: "Para o Golpe de Estado, você precisa adivinhar a influência do alvo." };
    }

    if (targetId === player.id) {
        return { success: false, message: "Você não pode ser o alvo da própria ação." };
    }

    room.pendingAction = {
        actionId: action.id,
        sourceId: player.id, // Armazena a identidade real, não a conexão temporária
        targetId: targetId,
        allowedBy: []
    };

    if (action.canBeChallenged || action.canBeBlockedBy.length > 0) {
        room.state = 'WAITING_FOR_REACTIONS';
        return { 
            success: true, requiresReaction: true, pendingAction: room.pendingAction,
            actionDetails: { canBeChallenged: action.canBeChallenged, blockScope: action.blockScope }
        };
    } else {
        const targetPlayer = targetId ? room.players.find(p => p.id === targetId) : null;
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
        // O bloqueio funcionou! A ação original não acontece.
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
        
        // Saca as 2 cartas do topo do baralho
        const drawnCards = [room.deck.pop(), room.deck.pop()];
        
        return { 
            success: true, 
            needsExchange: true, 
            drawnCards: drawnCards, 
            targetId: sourceId, // Quem pediu a troca foi o próprio autor
            actionId: 'TROCAR',
            sourceName: player.name 
        };
    }

    // Limpa o estado pendente
    room.pendingAction = null;
    
    // Volta o jogo para progresso
    room.state = 'IN_PROGRESS';

    nextTurn(room)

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

    const challengerId = challenger.id; // Extrai a identidade real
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
            success: true, challengeSuccessful: false, provedCard: influenceToAudit, 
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
            success: true, challengeSuccessful: true, provedCard: null, 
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

        // GATILHO PARA O MONGODB:
        if (room.winner) {
             rankingService.saveVictory(room.winner);
        }

        // GARBAGE COLLECTION (FIM DE JOGO) 
        // Destrói a sala após 30 segundos para que os jogadores possam ver a tela final
        room.gcTimerId = setTimeout(() => {
            if (rooms.has(room.id)) {
                rooms.delete(room.id);
                console.log(`[GC] Sala ${room.id} deletada da memória (Fim de Jogo).`);
            }
        }, 1/2 * 60 * 1000);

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
    
    const player = room.players.find(p => p.socketId === socketId);
    if (!player) return { success: false, message: "Jogador não encontrado." };

    if (!room || room.state !== 'WAITING_FOR_REVEAL' || room.waitingRevealFrom !== player.id) {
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
            
            return { success: true, room, nextStep: 'EXCHANGE', targetId: pendingToExecute.sourceId, drawnCards };
        } 
        
        if (pendingToExecute.actionId === 'ASSASSINAR' && targetPlayer.isAlive) {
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

    const player = room.players.find(p => p.socketId === socketId);
    if (!player) return { success: false, message: "Jogador não encontrado." };

    if (!player.isAlive) {
        return { success: false, message: "Jogadores eliminados não podem bloquear ações." };
    }

    const action = ACTIONS[room.pendingAction.actionId];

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
        sourceId: player.id, // Usa a identidade real
        targetId: originalActionBackup.sourceId, 
        requiredInfluence: blockInfluenceName,
        originalAction: originalActionBackup
    };

    room.state = 'WAITING_FOR_REACTIONS'; 

    return { success: true, pendingAction: room.pendingAction };
}


function resolveExchange(roomId, socketId, keptCards, returnedCards) {
    const room = rooms.get(roomId);

    const player = room.players.find(p => p.socketId === socketId);
    if (!player) return { success: false, message: "Jogador não encontrado." };

    if (!room || room.state !== 'WAITING_FOR_EXCHANGE' || room.waitingExchangeFrom !== player.id) {
        return { success: false, message: "Não é o momento de trocar cartas ou não é a sua vez." };
    }

    if (returnedCards.length !== 2) {
        return { success: false, message: "Você deve devolver exatamente 2 cartas ao baralho." };
    }
    if (keptCards.length !== player.influences.length) {
        return { success: false, message: "Você selecionou uma quantidade inválida de cartas para manter." };
    }

    player.influences = keptCards;
    room.deck.push(...returnedCards);
    room.deck = fisherYatesShuffle(room.deck);

    room.waitingExchangeFrom = null;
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
            // Verifica se sobrou alguém online nesta sala
            const hasOnlinePlayers = room.players.some(p => p.isOnline);
            if (!hasOnlinePlayers) {
                rooms.delete(roomId);
                console.log(`[GC] Sala ${roomId} deletada da memória (Abandonada por todos).`);
            }

            break;
        }
    }

    return { player: disconnectedPlayer, roomId: targetRoomId };
}

function reconnectPlayer(roomId, playerId, newSocketId) {
    const room = rooms.get(roomId);
    if (!room) return { success: false, message: "Sala não encontrada." };

    const player = room.players.find(p => p.id === playerId);
    if (!player) return { success: false, message: "Jogador não encontrado nesta sala." };

    // Atualiza a conexão! O "cérebro" do servidor agora sabe como falar com o jogador novamente.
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

    // --- DESARMANDO A BOMBA DO GARBAGE COLLECTOR ---
    // DESARMANDO O TIMER: Se o host foi rápido e clicou em "Jogar Novamente", 
    // cancelamos a autodestruição de 30 segundos.
    if (room.gcTimerId) {
        clearTimeout(room.gcTimerId);
        room.gcTimerId = null;
        console.log(`[GC] Destruição da sala ${roomId} cancelada. Partida reiniciada.`);
    }
    // -----------------------------------------------

    // Reseta o estado da sala para um novo jogo
    room.state = 'IN_PROGRESS';
    room.winner = null;
    room.publicDeadCards = []; 

    // Gera um baralho novinho
    const deck = generateDeck(room.players.length);
    room.deck = deck;

    // Define o turno (por simplicidade, volta pro primeiro jogador da lista)
    room.currentTurn = room.players[0].id;

    // Ressuscita todo mundo, dá 2 moedas e 2 cartas novas
    room.players.forEach(p => {
        p.coins = 2;
        p.influences = [deck.pop(), deck.pop()];
        p.isAlive = true;
    });

    return { success: true, room };
}

// Lembre-se de adicionar `allowAction` no module.exports lá no final do arquivo!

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
    rooms // Exportamos para caso outros módulos precisem ler o estado
};