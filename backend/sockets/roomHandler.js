// sockets/roomHandler.js
const roomController = require('../game/roomController');

// Definindo o tempo de reação (2 minutos = 120.000 milissegundos)
const REACTION_TIMEOUT_MS = 120 * 1000;

module.exports = (io, socket) => {
    
    // --- CRIAR SALA ---
    socket.on('create_room', (playerName, callback) => {
        const result = roomController.createRoom(playerName, socket.id);
        
        if (result.success) {
            socket.join(result.roomId); // Conecta no canal da rede
            const room = roomController.rooms.get(result.roomId);
            console.log(`[Sala] ${playerName} criou a sala ${result.roomId}`);
            
            // Retorna explicitamente o playerId para o Front-end salvar no cache
            if (callback) callback({ 
                success: true, 
                playerId: result.playerId ,
                room: room
            });
        } else {
            if (callback) callback(result);
        }
    });

    // --- ENTRAR NA SALA ---
   socket.on('join_room', (roomId, playerName, callback) => {
        // Agora usamos roomId e playerName diretamente, sem o "data."
        const result = roomController.joinRoom(roomId, playerName, socket.id);
        
        if (result.success) {
            socket.join(roomId);
            const room = roomController.rooms.get(roomId);
            
            // O Grito: Avisa todos que a sala atualizou
            io.to(roomId).emit('lobby_updated', room);
            
            // Devolvemos a versão enxuta e sem redundância
            callback({ 
                success: true, 
                playerId: result.playerId, 
                room: room 
            });
        } else {
            callback(result);
        }
    });

    // --- INICIAR PARTIDA ---
    socket.on('start_game', (roomId, callback) => {
        const result = roomController.startGame(roomId, socket.id);
        
        if (result.success) {
            const room = roomController.rooms.get(roomId);

            // O Segredo do Coup: Mandar mensagens individuais para cada jogador!
            room.players.forEach(player => {
                
                // O que todo mundo pode ver na mesa (O estado público)
                const publicPlayers = room.players.map(p => ({
                    id: p.id,
                    name: p.name,
                    coins: p.coins,
                    influenceCount: p.influences.length, // Quantas cartas ele tem
                    isAlive: p.isAlive,
                    isOnline: p.isOnline
                }));

                // Dispara a mensagem apenas para o "cabo" (socketId) específico deste jogador
                io.to(player.socketId).emit('game_started', {
                    publicState: {
                        state: room.state,
                        currentTurn: room.currentTurn,
                        players: publicPlayers,
                        publicDeadCards: []
                    },
                    privateState: {
                        influences: player.influences // O segredo dele!
                    }
                });
            });

            console.log(`[Sala] Partida iniciada na sala ${roomId}`);
            if (callback) callback({ success: true });
        } else {
            if (callback) callback(result);
        }
    });


// --- DECLARAR UMA AÇÃO ---
    socket.on('declare_action', ({ roomId, actionId, targetId, guessedInfluence }, callback) => {
        const result = roomController.declareAction(roomId, socket.id, actionId, targetId, guessedInfluence);

        if (!result.success) {
            if (callback) callback(result);
            return;
        }

        // Pega a sala da memória para podermos injetar o Timer nela e pegar os nomes
        const room = roomController.rooms.get(roomId); 

        // Descobre o nome de quem declarou a ação usando o socketId atual
        const actor = room.players.find(p => p.socketId === socket.id);

        if (result.requiresReaction) {
            io.to(roomId).emit('action_declared', {
                message: `O jogador ${actor.name} declarou ${actionId}.`,
                pendingAction: result.pendingAction,
                actionDetails: result.actionDetails,
                newState: 'WAITING_FOR_REACTIONS',
                timeToReact: REACTION_TIMEOUT_MS // Informa ao front-end que a barra de tempo deve durar 2 minutos
            });

            // INICIA O RELÓGIO (2 minutos)
            room.timerId = setTimeout(() => {
                const execResult = roomController.resolvePendingAction(roomId);
                
                if (execResult.success) {
                    // Monta o estado atualizado para a mesa andar após o tempo esgotar
                    const updatedPublicState = {
                        state: room.state, currentTurn: room.currentTurn,
                        players: room.players.map(p => ({
                            id: p.id, name: p.name, coins: p.coins,
                            influenceCount: p.influences.length, isAlive: p.isAlive, isOnline: p.isOnline
                        }))
                    };

                    if (execResult.needsReveal) {
                        io.to(roomId).emit('waiting_for_reveal', {
                            message: `O tempo esgotou! A ação foi bem sucedida. O alvo deve escolher uma carta para perder.`,
                            loserId: execResult.targetId,
                            newState: 'WAITING_FOR_REVEAL'
                        });
                    } else if (execResult.needsExchange) {
                        io.to(roomId).emit('action_executed_automatically', {
                            actionId: 'TROCAR',
                            message: `O tempo esgotou. ${execResult.sourceName} usou o Embaixador e está trocando cartas.`,
                            publicState: updatedPublicState
                        });
                        
                        // Traduzindo para o Socket ID
                        const targetPlayer = room.players.find(p => p.id === execResult.targetId);
                        if (targetPlayer) {
                            io.to(targetPlayer.socketId).emit('waiting_for_exchange', {
                                drawnCards: execResult.drawnCards
                            });
                        }

                    } else {
                        // Execução normal (Ajuda Externa, Taxa, Roubo)
                        io.to(roomId).emit('action_executed_automatically', {
                            actionId: execResult.actionId,
                            message: `O tempo esgotou. A ação ${execResult.actionId} de ${execResult.sourceName} foi executada.`,
                            publicState: updatedPublicState // Adicionado!
                        });
                    }
                }
            }, REACTION_TIMEOUT_MS); 
            
        } else {
            // --- AÇÕES IMEDIATAS (RENDA OU GOLPE DE ESTADO) ---
            
            const updatedPublicState = {
                state: room.state,
                currentTurn: room.currentTurn,
                players: room.players.map(p => ({
                    id: p.id,
                    name: p.name,
                    coins: p.coins,
                    influenceCount: p.influences.length,
                    isAlive: p.isAlive,
                    isOnline: p.isOnline
                })),
                publicDeadCards: room.publicDeadCards // Injetando o cemitério atualizado!
            };

            if (actionId === 'GOLPE_DE_ESTADO') {
                const targetName = room.players.find(p => p.id === result.targetId).name;
                const sourceName = room.players.find(p => p.socketId === socket.id).name;

                if (result.coupResult === 'SUCCESS') {
                    io.to(roomId).emit('action_executed_immediately', {
                        actionId: 'GOLPE_DE_ESTADO',
                        coupResult: 'SUCCESS', // Marcador de sucesso
                        message: `Acertou na mosca! ${sourceName} deu um Golpe de Estado e adivinhou que ${targetName} tinha um(a) ${result.guessedInfluence}. A carta foi eliminada e está visível na mesa.`,
                        publicState: updatedPublicState
                    });

                    // Avisa a vítima para ela apagar a carta da própria tela
                    const targetPlayer = room.players.find(p => p.id === result.targetId);
                    if (targetPlayer) {
                        io.to(targetPlayer.socketId).emit('private_state_update', { influences: targetPlayer.influences });
                    }
                } else {
                    io.to(roomId).emit('action_executed_immediately', {
                        actionId: 'GOLPE_DE_ESTADO',
                        coupResult: 'FAIL', // Marcador de falha
                        message: `${sourceName} pagou 7 moedas tentando dar um golpe em ${targetName}, mas errou o palpite.`,
                        publicState: updatedPublicState
                    });
                }
            } else {
                // Renda
                io.to(roomId).emit('action_executed_immediately', {
                    actionId: result.executedAction,
                    message: `A ação ${result.executedAction} foi executada.`,
                    publicState: updatedPublicState
                });
            }
        }

        if (callback) callback({ success: true });
    });

    // --- PERMITIR AÇÃO (PASSAR) ---
    socket.on('allow_action', (roomId, callback) => {
        const result = roomController.allowAction(roomId, socket.id);

        if (!result.success) {
            if (callback) callback(result);
            return;
        }

        const room = roomController.rooms.get(roomId);

        // Se todo mundo concordou...
        if (result.allAllowed) {
            // MATA O RELÓGIO IMEDIATAMENTE
            if (room.timerId) {
                clearTimeout(room.timerId);
                room.timerId = null;
            }

            // Resolve a ação pendente
            const execResult = roomController.resolvePendingAction(roomId);
            
            if (execResult.success) {
                // Monta o estado atualizado
                const updatedPublicState = {
                    state: room.state, currentTurn: room.currentTurn,
                    players: room.players.map(p => ({
                        id: p.id, name: p.name, coins: p.coins,
                        influenceCount: p.influences.length, isAlive: p.isAlive, isOnline: p.isOnline
                    }))
                };

                // SE FOI UM BLOQUEIO PERMITIDO
                if (execResult.isBlock) {
                    io.to(roomId).emit('action_executed_by_consensus', {
                        message: `O bloqueio de ${execResult.sourceName} foi aceito. A ação original foi cancelada.`,
                        publicState: updatedPublicState
                    });
                } 
                // SE FOI UM ASSASSINATO PERMITIDO
                else if (execResult.needsReveal) {
                    io.to(roomId).emit('waiting_for_reveal', {
                        message: `Assassinato permitido! O alvo deve escolher uma carta para perder.`,
                        loserId: execResult.targetId,
                        newState: 'WAITING_FOR_REVEAL'
                    });
                } 
                // JÁ DEIXANDO PRONTO PARA O EMBAIXADOR
                else if (execResult.needsExchange) {
                    io.to(roomId).emit('action_executed_by_consensus', {
                        actionId: 'TROCAR',
                        message: `Todos permitiram. ${execResult.sourceName} usou o Embaixador e está trocando cartas.`,
                        publicState: updatedPublicState
                    });
                    
                    // Pega o Socket ID real do jogador para mandar a mensagem secreta
                    const targetPlayer = room.players.find(p => p.id === execResult.targetId);
                    if (targetPlayer) {
                        io.to(targetPlayer.socketId).emit('waiting_for_exchange', {
                            drawnCards: execResult.drawnCards
                        });
                    }
                } 
                // AÇÕES NORMAIS (Taxa, etc)
                else {
                    io.to(roomId).emit('action_executed_by_consensus', {
                        actionId: execResult.actionId,
                        message: `Todos permitiram. A ação ${execResult.actionId} de ${execResult.sourceName} foi executada.`,
                        publicState: updatedPublicState
                    });
                }
            }
        } else {
            // Se ainda faltam pessoas, podemos avisar o frontend para atualizar um contador (ex: "2/4 Permitiram")
            io.to(roomId).emit('player_allowed_action', {
                message: "Um jogador permitiu a ação.",
                allowedCount: room.pendingAction.allowedBy.length
            });
        }

        if (callback) callback({ success: true });
    });


    // --- CONTESTAR UMA AÇÃO (DUVIDO!) ---
    socket.on('challenge_action', (roomId, callback) => {
        const result = roomController.challengeAction(roomId, socket.id);

        if (!result.success) {
            if (callback) callback(result);
            return;
        }

        const room = roomController.rooms.get(roomId);

        // Dispara para a sala inteira o drama do que acabou de acontecer
        io.to(roomId).emit('challenge_resolved', {
            message: result.message,
            challengeSuccessful: result.challengeSuccessful,
            loserId: room.waitingRevealFrom, // O Frontend vai usar isso para saber de quem cobrar a carta
            provedCard: result.provedCard,
            newState: 'WAITING_FOR_REVEAL'
        });

        // Se a contestação falhou, o ator provou que tinha a carta e comprou uma nova.
        // Precisamos mandar a nova mão secreta APENAS para o ator!
        if (!result.challengeSuccessful && result.actorId) {
            const actor = room.players.find(p => p.id === result.actorId);
            if (actor) {
                // Manda a mão atualizada no ouvido do jogador que sofreu o Duvido
                io.to(actor.socketId).emit('private_state_update', { influences: actor.influences });
            }
        }

        if (callback) callback({ success: true });
    });


    // --- REVELAR INFLUÊNCIA (PERDER CARTA) ---
    socket.on('reveal_influence', ({ roomId, influenceName }, callback) => {
        const result = roomController.revealInfluence(roomId, socket.id, influenceName);

        if (!result.success) {
            if (callback) callback(result);
            return;
        }

        const room = result.room;

        // Avisa sobre a perda da carta (House Rule)
        io.to(roomId).emit('influence_lost_secretly', {
            message: `Um jogador perdeu uma influência secretamente.`,
            publicState: {
                players: room.players.map(p => ({
                    id: p.id,
                    name: p.name,
                    coins: p.coins,
                    influenceCount: p.influences.length,
                    isAlive: p.isAlive
                })),
                currentTurn: room.currentTurn,
                state: room.state
            }
        });

        // Atualiza a mão secreta (privada) do jogador que acabou de perder a carta!
        socket.emit('private_state_update', { influences: result.room.players.find(p => p.socketId === socket.id).influences });

        // Trata o encadeamento do Embaixador ou Assassino
        if (result.nextStep === 'EXCHANGE') {
            io.to(roomId).emit('action_executed_immediately', {
                actionId: 'TROCAR',
                message: `O Embaixador provou sua identidade e agora iniciou a troca.`
            });

            // Traduzindo para o Socket ID
            const targetPlayer = room.players.find(p => p.id === result.targetId);
            if (targetPlayer) {
                io.to(targetPlayer.socketId).emit('waiting_for_exchange', {
                    drawnCards: result.drawnCards
                });
            }
        } 
        else if (result.nextStep === 'REVEAL') {
            io.to(roomId).emit('waiting_for_reveal', {
                message: `O assassinato foi confirmado! O alvo deve perder sua segunda influência.`,
                loserId: result.targetId,
                newState: 'WAITING_FOR_REVEAL'
            });
        }

        if (callback) callback({ success: true });
    });

    // --- BLOQUEAR UMA AÇÃO (DEFESA) ---
    socket.on('block_action', ({ roomId, blockInfluenceName }, callback) => {
        const result = roomController.blockAction(roomId, socket.id, blockInfluenceName);

        if (!result.success) {
            if (callback) callback(result);
            return;
        }

        const room = roomController.rooms.get(roomId);
        const blocker = room.players.find(p => p.socketId === socket.id);

        // Avisa a mesa que o jogador levantou o escudo
        io.to(roomId).emit('action_blocked', {
            message: `O jogador ${blocker.name} declarou um bloqueio usando o(a) ${blockInfluenceName}!`,
            pendingAction: result.pendingAction,
            newState: 'WAITING_FOR_REACTIONS',
            timeToReact: REACTION_TIMEOUT_MS // Reinicia a barra de tempo para 2 minutos
        });

        // INICIA O RELÓGIO DO BLOQUEIO
        room.timerId = setTimeout(() => {
            const execResult = roomController.resolvePendingAction(roomId);
            if (execResult.success) {
                const updatedPublicState = {
                    state: room.state, currentTurn: room.currentTurn,
                    players: room.players.map(p => ({
                        id: p.id, name: p.name, coins: p.coins,
                        influenceCount: p.influences.length, isAlive: p.isAlive, isOnline: p.isOnline
                    }))
                };
                io.to(roomId).emit('block_successful', {
                    message: `O tempo esgotou. O bloqueio de ${execResult.sourceName} venceu e a ação foi cancelada.`,
                    publicState: updatedPublicState
                });
            }
        }, REACTION_TIMEOUT_MS);

        if (callback) callback({ success: true });
    });


    // --- FINALIZAR TROCA DO EMBAIXADOR ---
    socket.on('resolve_exchange', ({ roomId, keptCards, returnedCards }, callback) => {
        const result = roomController.resolveExchange(roomId, socket.id, keptCards, returnedCards);

        if (!result.success) {
            if (callback) callback(result);
            return;
        }

        const room = roomController.rooms.get(roomId);
        const player = room.players.find(p => p.socketId === socket.id);

        // Monta o estado público completo, incluindo a matriz de jogadores
        const updatedPublicState = {
            state: room.state, 
            currentTurn: room.currentTurn,
            players: room.players.map(p => ({
                id: p.id, name: p.name, coins: p.coins,
                influenceCount: p.influences.length, isAlive: p.isAlive, isOnline: p.isOnline
            }))
        };

        // Avisa a mesa que o turno do Embaixador acabou
        io.to(roomId).emit('exchange_resolved', {
            message: `O jogador ${player.name} finalizou a troca de cartas.`,
            publicState: updatedPublicState
        });

        // Opcional: Você pode querer mandar as cartas atualizadas para o próprio Embaixador aqui
        socket.emit('private_state_update', { influences: player.influences });

        if (callback) callback({ success: true });
    });


    // (Lembre-se de ajustar os callbacks de create_room e join_room para enviar o result.playerId de volta para o cliente)

    // --- RECONECTAR ---
    socket.on('reconnect_player', ({ roomId, playerId }, callback) => {
        const result = roomController.reconnectPlayer(roomId, playerId, socket.id);
        
        if (result.success) {
            socket.join(roomId);
            console.log(`[Sala] ${result.player.name} reconectou na sala ${roomId}`);
            
            // Avisa a mesa que ele voltou
            socket.to(roomId).emit('player_reconnected', {
                message: `${result.player.name} voltou para o jogo.`,
                playerId: playerId
            });

            // Manda o estado atualizado da partida apenas para quem acabou de voltar
            socket.emit('sync_state', {
                publicState: {
                    state: result.room.state,
                    currentTurn: result.room.currentTurn,
                    players: result.room.players.map(p => ({
                        id: p.id,
                        name: p.name,
                        coins: p.coins,
                        influenceCount: p.influences ? p.influences.length : 0,
                        isAlive: p.isAlive,
                        isOnline: p.isOnline // Agora o React pode desenhar um ícone de "Offline"
                    }))
                },
                privateState: {
                    influences: result.player.influences
                }
            });
        }
        
        if (callback) callback(result);
    });

    // --- DESCONECTAR ---
    // Esse evento é nativo do Socket.io, ele dispara sozinho se a conexão cair
    socket.on('disconnect', () => {
        const { player, roomId } = roomController.disconnectPlayerBySocket(socket.id);
        
        if (player && roomId) {
            console.log(`[Sala] ${player.name} perdeu a conexão na sala ${roomId}`);
            
            // Avisa a mesa que o jogador caiu
            io.to(roomId).emit('player_disconnected', {
                message: `${player.name} perdeu a conexão.`,
                playerId: player.id
            });
        }
    });


    // --- JOGAR NOVAMENTE (REMATCH) ---
    socket.on('play_again', (roomId, callback) => {
        const result = roomController.rematch(roomId, socket.id);
        
        if (!result.success) {
            if (callback) callback(result);
            return;
        }

        const room = result.room;

        // Distribui as novas mãos secretas e o novo estado público para todos os jogadores
        room.players.forEach(player => {
            const publicPlayers = room.players.map(p => ({
                id: p.id,
                name: p.name,
                coins: p.coins,
                influenceCount: p.influences.length,
                isAlive: p.isAlive,
                isOnline: p.isOnline
            }));

            // Usamos o evento 'game_started' ou um novo 'game_restarted' para avisar o React para limpar a tela de vitória
            io.to(player.socketId).emit('game_restarted', {
                publicState: {
                    state: room.state,
                    currentTurn: room.currentTurn,
                    players: publicPlayers
                },
                privateState: {
                    influences: player.influences
                }
            });
        });

        console.log(`[Sala] Partida reiniciada na sala ${roomId}`);
        if (callback) callback({ success: true });
    });

};