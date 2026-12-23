// sockets/roomHandler.js
const roomController = require('../game/roomController');
const {
    toLobbyRoomDto,
    toPublicGameStateDto,
    toPrivateStateDto
} = require('../dtos/roomDto');

// Definindo o tempo de reação (2 minutos = 120.000 milissegundos)
const REACTION_TIMEOUT_MS = 120 * 1000;

module.exports = (io, socket) => {
    const authenticatedLogin = socket.user?.login;

    // --- CRIAR SALA ---
    socket.on('create_room', (arg1, arg2) => {
        const callback = typeof arg1 === 'function' ? arg1 : arg2;
        const playerName = authenticatedLogin;

        if (!playerName) {
            if (callback) callback({ success: false, message: 'Sessão não autenticada.' });
            return;
        }

        const result = roomController.createRoom(playerName, socket.id, playerName);

        if (result.success) {
            socket.join(result.roomId);
            const room = roomController.rooms.get(result.roomId);
            console.log(`[Sala] ${playerName} criou a sala ${result.roomId}`);

            if (callback) {
                callback({
                    success: true,
                    playerId: result.playerId,
                    room: toLobbyRoomDto(room)
                });
            }
        } else if (callback) {
            callback(result);
        }
    });

    // --- ENTRAR NA SALA ---
    socket.on('join_room', (roomId, arg2, arg3) => {
        const callback = typeof arg2 === 'function' ? arg2 : arg3;
        const playerName = authenticatedLogin;

        if (!playerName) {
            if (callback) callback({ success: false, message: 'Sessão não autenticada.' });
            return;
        }

        const normalizedRoomId = typeof roomId === 'string' ? roomId.trim().toUpperCase() : '';
        const result = roomController.joinRoom(normalizedRoomId, playerName, socket.id, playerName);

        if (result.success) {
            socket.join(normalizedRoomId);
            const room = roomController.rooms.get(normalizedRoomId);
            const lobbyDto = toLobbyRoomDto(room);

            io.to(normalizedRoomId).emit('lobby_updated', lobbyDto);

            if (callback) {
                callback({
                    success: true,
                    playerId: result.playerId,
                    room: lobbyDto
                });
            }
        } else if (callback) {
            callback(result);
        }
    });

    // --- INICIAR PARTIDA ---
    socket.on('start_game', (roomId, callback) => {
        const result = roomController.startGame(roomId, socket.id);

        if (result.success) {
            const room = roomController.rooms.get(roomId);
            const publicState = toPublicGameStateDto(room);

            // O Segredo do Coup: mandar cartas privadas individualmente para cada jogador
            room.players.forEach((player) => {
                io.to(player.socketId).emit('game_started', {
                    publicState,
                    privateState: toPrivateStateDto(player)
                });
            });

            console.log(`[Sala] Partida iniciada na sala ${roomId}`);
            if (callback) callback({ success: true });
        } else if (callback) {
            callback(result);
        }
    });

    // --- DECLARAR UMA AÇÃO ---
    socket.on('declare_action', (payload, callback) => {
        const { roomId, actionId, targetId, guessedInfluence } = payload || {};
        const result = roomController.declareAction(roomId, socket.id, actionId, targetId, guessedInfluence);

        if (!result.success) {
            if (callback) callback(result);
            return;
        }

        const room = roomController.rooms.get(roomId);
        const actor = room.players.find((p) => p.socketId === socket.id);

        if (result.requiresReaction) {
            io.to(roomId).emit('action_declared', {
                message: `O jogador ${actor.name} declarou ${actionId}.`,
                pendingAction: result.pendingAction,
                actionDetails: result.actionDetails,
                newState: 'WAITING_FOR_REACTIONS',
                timeToReact: REACTION_TIMEOUT_MS
            });

            // INICIA O RELÓGIO (2 minutos)
            room.timerId = setTimeout(() => {
                const execResult = roomController.resolvePendingAction(roomId);

                if (execResult.success) {
                    const updatedPublicState = toPublicGameStateDto(room);

                    if (execResult.needsReveal) {
                        io.to(roomId).emit('waiting_for_reveal', {
                            message: 'O tempo esgotou! A ação foi bem sucedida. O alvo deve escolher uma carta para perder.',
                            loserId: execResult.targetId,
                            newState: 'WAITING_FOR_REVEAL'
                        });
                    } else if (execResult.needsExchange) {
                        io.to(roomId).emit('action_executed_automatically', {
                            actionId: 'TROCAR',
                            message: `O tempo esgotou. ${execResult.sourceName} usou o Embaixador e está trocando cartas.`,
                            publicState: updatedPublicState
                        });

                        const targetPlayer = room.players.find((p) => p.id === execResult.targetId);
                        if (targetPlayer) {
                            io.to(targetPlayer.socketId).emit('waiting_for_exchange', {
                                drawnCards: execResult.drawnCards
                            });
                        }
                    } else {
                        io.to(roomId).emit('action_executed_automatically', {
                            actionId: execResult.actionId,
                            message: `O tempo esgotou. A ação ${execResult.actionId} de ${execResult.sourceName} foi executada.`,
                            publicState: updatedPublicState
                        });
                    }
                }
            }, REACTION_TIMEOUT_MS);
        } else {
            // --- AÇÕES IMEDIATAS (RENDA OU GOLPE DE ESTADO) ---
            const updatedPublicState = toPublicGameStateDto(room);

            if (actionId === 'GOLPE_DE_ESTADO') {
                const targetPlayer = room.players.find((p) => p.id === result.targetId);
                const targetName = targetPlayer ? targetPlayer.name : 'Alvo';
                const sourceName = actor.name;

                if (result.coupResult === 'SUCCESS') {
                    io.to(roomId).emit('action_executed_immediately', {
                        actionId: 'GOLPE_DE_ESTADO',
                        coupResult: 'SUCCESS',
                        message: `Acertou na mosca! ${sourceName} deu um Golpe de Estado e adivinhou que ${targetName} tinha um(a) ${result.guessedInfluence}. A carta foi eliminada e está visível na mesa.`,
                        publicState: updatedPublicState
                    });

                    if (targetPlayer) {
                        io.to(targetPlayer.socketId).emit('private_state_update', toPrivateStateDto(targetPlayer));
                    }
                } else {
                    io.to(roomId).emit('action_executed_immediately', {
                        actionId: 'GOLPE_DE_ESTADO',
                        coupResult: 'FAIL',
                        message: `${sourceName} pagou 7 moedas tentando dar um golpe em ${targetName}, mas errou o palpite.`,
                        publicState: updatedPublicState
                    });
                }
            } else {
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

        if (result.allAllowed) {
            if (room.timerId) {
                clearTimeout(room.timerId);
                room.timerId = null;
            }

            const execResult = roomController.resolvePendingAction(roomId);

            if (execResult.success) {
                const updatedPublicState = toPublicGameStateDto(room);

                if (execResult.isBlock) {
                    io.to(roomId).emit('action_executed_by_consensus', {
                        message: `O bloqueio de ${execResult.sourceName} foi aceito. A ação original foi cancelada.`,
                        publicState: updatedPublicState
                    });
                } else if (execResult.needsReveal) {
                    io.to(roomId).emit('waiting_for_reveal', {
                        message: 'Assassinato permitido! O alvo deve escolher uma carta para perder.',
                        loserId: execResult.targetId,
                        newState: 'WAITING_FOR_REVEAL'
                    });
                } else if (execResult.needsExchange) {
                    io.to(roomId).emit('action_executed_by_consensus', {
                        actionId: 'TROCAR',
                        message: `Todos permitiram. ${execResult.sourceName} usou o Embaixador e está trocando cartas.`,
                        publicState: updatedPublicState
                    });

                    const targetPlayer = room.players.find((p) => p.id === execResult.targetId);
                    if (targetPlayer) {
                        io.to(targetPlayer.socketId).emit('waiting_for_exchange', {
                            drawnCards: execResult.drawnCards
                        });
                    }
                } else {
                    io.to(roomId).emit('action_executed_by_consensus', {
                        actionId: execResult.actionId,
                        message: `Todos permitiram. A ação ${execResult.actionId} de ${execResult.sourceName} foi executada.`,
                        publicState: updatedPublicState
                    });
                }
            }
        } else {
            io.to(roomId).emit('player_allowed_action', {
                message: 'Um jogador permitiu a ação.',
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

        io.to(roomId).emit('challenge_resolved', {
            message: result.message,
            challengeSuccessful: result.challengeSuccessful,
            loserId: room.waitingRevealFrom,
            provedCard: result.provedCard,
            newState: 'WAITING_FOR_REVEAL'
        });

        if (!result.challengeSuccessful && result.actorId) {
            const actor = room.players.find((p) => p.id === result.actorId);
            if (actor) {
                io.to(actor.socketId).emit('private_state_update', toPrivateStateDto(actor));
            }
        }

        if (callback) callback({ success: true });
    });

    // --- REVELAR INFLUÊNCIA (PERDER CARTA) ---
    socket.on('reveal_influence', (payload, callback) => {
        const { roomId, influenceName } = payload || {};
        const result = roomController.revealInfluence(roomId, socket.id, influenceName);

        if (!result.success) {
            if (callback) callback(result);
            return;
        }

        const room = result.room;
        const actingPlayer = room.players.find((p) => p.socketId === socket.id);

        io.to(roomId).emit('influence_lost_secretly', {
            message: 'Um jogador perdeu uma influência secretamente.',
            publicState: toPublicGameStateDto(room)
        });

        if (actingPlayer) {
            socket.emit('private_state_update', toPrivateStateDto(actingPlayer));
        }

        if (result.nextStep === 'EXCHANGE') {
            io.to(roomId).emit('action_executed_immediately', {
                actionId: 'TROCAR',
                message: 'O Embaixador provou sua identidade e agora iniciou a troca.'
            });

            const targetPlayer = room.players.find((p) => p.id === result.targetId);
            if (targetPlayer) {
                io.to(targetPlayer.socketId).emit('waiting_for_exchange', {
                    drawnCards: result.drawnCards
                });
            }
        } else if (result.nextStep === 'REVEAL') {
            io.to(roomId).emit('waiting_for_reveal', {
                message: 'O assassinato foi confirmado! O alvo deve perder sua segunda influência.',
                loserId: result.targetId,
                newState: 'WAITING_FOR_REVEAL'
            });
        }

        if (callback) callback({ success: true });
    });

    // --- BLOQUEAR UMA AÇÃO (DEFESA) ---
    socket.on('block_action', (payload, callback) => {
        const { roomId, blockInfluenceName } = payload || {};
        const result = roomController.blockAction(roomId, socket.id, blockInfluenceName);

        if (!result.success) {
            if (callback) callback(result);
            return;
        }

        const room = roomController.rooms.get(roomId);
        const blocker = room.players.find((p) => p.socketId === socket.id);

        io.to(roomId).emit('action_blocked', {
            message: `O jogador ${blocker.name} declarou um bloqueio usando o(a) ${blockInfluenceName}!`,
            pendingAction: result.pendingAction,
            newState: 'WAITING_FOR_REACTIONS',
            timeToReact: REACTION_TIMEOUT_MS
        });

        room.timerId = setTimeout(() => {
            const execResult = roomController.resolvePendingAction(roomId);
            if (execResult.success) {
                io.to(roomId).emit('block_successful', {
                    message: `O tempo esgotou. O bloqueio de ${execResult.sourceName} venceu e a ação foi cancelada.`,
                    publicState: toPublicGameStateDto(room)
                });
            }
        }, REACTION_TIMEOUT_MS);

        if (callback) callback({ success: true });
    });

    // --- FINALIZAR TROCA DO EMBAIXADOR ---
    socket.on('resolve_exchange', (payload, callback) => {
        const { roomId, keptCards, returnedCards } = payload || {};
        const result = roomController.resolveExchange(roomId, socket.id, keptCards, returnedCards);

        if (!result.success) {
            if (callback) callback(result);
            return;
        }

        const room = roomController.rooms.get(roomId);
        const player = room.players.find((p) => p.socketId === socket.id);

        io.to(roomId).emit('exchange_resolved', {
            message: `O jogador ${player.name} finalizou a troca de cartas.`,
            publicState: toPublicGameStateDto(room)
        });

        socket.emit('private_state_update', toPrivateStateDto(player));

        if (callback) callback({ success: true });
    });

    // --- RECONECTAR (PROTEGIDO PELA IDENTIDADE AUTENTICADA DO JWT) ---
    socket.on('reconnect_player', (payload, callback) => {
        const { roomId, playerId } = payload || {};
        if (!authenticatedLogin) {
            if (callback) callback({ success: false, message: 'Sessão não autenticada.' });
            return;
        }

        const result = roomController.reconnectPlayer(roomId, playerId, socket.id, authenticatedLogin);

        if (result.success) {
            socket.join(roomId);
            console.log(`[Sala] ${result.player.name} reconectou na sala ${roomId}`);

            socket.to(roomId).emit('player_reconnected', {
                message: `${result.player.name} voltou para o jogo.`,
                playerId: playerId
            });

            socket.emit('sync_state', {
                publicState: toPublicGameStateDto(result.room),
                privateState: toPrivateStateDto(result.player)
            });

            if (callback) {
                callback({
                    success: true,
                    room: toLobbyRoomDto(result.room),
                    playerId: result.player.id
                });
            }
            return;
        }

        if (callback) callback(result);
    });

    // --- DESCONECTAR ---
    socket.on('disconnect', () => {
        const { player, roomId } = roomController.disconnectPlayerBySocket(socket.id);

        if (player && roomId) {
            console.log(`[Sala] ${player.name} perdeu a conexão na sala ${roomId}`);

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
        const publicState = toPublicGameStateDto(room);

        room.players.forEach((player) => {
            io.to(player.socketId).emit('game_restarted', {
                publicState,
                privateState: toPrivateStateDto(player)
            });
        });

        console.log(`[Sala] Partida reiniciada na sala ${roomId}`);
        if (callback) callback({ success: true });
    });
};
