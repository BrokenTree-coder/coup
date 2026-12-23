// sockets/roomHandler.js
const defaultGameFacade = require('../game/roomController');

// Tempo máximo de janela de reação (2 minutos)
const REACTION_TIMEOUT_MS = 120 * 1000;

/**
 * Helper único para despachar o desfecho de uma ação pendente (timeout ou consenso),
 * eliminando duplicação de código nos handlers.
 */
function emitResolvedPendingOutcome(io, roomId, execResult, mode, gameFacade) {
    const publicState = gameFacade.getPublicStateDto(roomId);
    const eventName = mode === 'timeout'
        ? 'action_executed_automatically'
        : 'action_executed_by_consensus';

    if (execResult.isBlock) {
        if (mode === 'timeout') {
            io.to(roomId).emit('block_successful', {
                message: `O tempo esgotou. O bloqueio de ${execResult.sourceName} venceu e a ação foi cancelada.`,
                publicState
            });
        } else {
            io.to(roomId).emit('action_executed_by_consensus', {
                message: `O bloqueio de ${execResult.sourceName} foi aceito. A ação original foi cancelada.`,
                publicState
            });
        }
        return;
    }

    if (execResult.needsReveal) {
        io.to(roomId).emit('waiting_for_reveal', {
            message: mode === 'timeout'
                ? 'O tempo esgotou! A ação foi bem sucedida. O alvo deve escolher uma carta para perder.'
                : 'Assassinato permitido! O alvo deve escolher uma carta para perder.',
            loserId: execResult.targetId,
            newState: 'WAITING_FOR_REVEAL'
        });
        return;
    }

    if (execResult.needsExchange) {
        io.to(roomId).emit(eventName, {
            actionId: 'TROCAR',
            message: mode === 'timeout'
                ? `O tempo esgotou. ${execResult.sourceName} usou o Embaixador e está trocando cartas.`
                : `Todos permitiram. ${execResult.sourceName} usou o Embaixador e está trocando cartas.`,
            publicState
        });

        const targetView = gameFacade.getPlayerViewById(roomId, execResult.targetId);
        if (targetView) {
            io.to(targetView.socketId).emit('waiting_for_exchange', {
                drawnCards: execResult.drawnCards
            });
        }
        return;
    }

    io.to(roomId).emit(eventName, {
        actionId: execResult.actionId,
        message: mode === 'timeout'
            ? `O tempo esgotou. A ação ${execResult.actionId} de ${execResult.sourceName} foi executada.`
            : `Todos permitiram. A ação ${execResult.actionId} de ${execResult.sourceName} foi executada.`,
        publicState
    });
}

function emitMatchStartToPlayers(io, eventName, deliveriesPayload) {
    if (!deliveriesPayload) return;
    const { publicState, deliveries } = deliveriesPayload;
    for (const { socketId, privateState } of deliveries) {
        io.to(socketId).emit(eventName, { publicState, privateState });
    }
}

module.exports = (io, socket, gameFacade = defaultGameFacade) => {
    const authenticatedLogin = socket.user?.login;

    // --- CRIAR SALA ---
    socket.on('create_room', (arg1, arg2) => {
        const callback = typeof arg1 === 'function' ? arg1 : arg2;
        if (!authenticatedLogin) {
            if (callback) callback({ success: false, message: 'Sessão não autenticada.' });
            return;
        }

        const result = gameFacade.createRoom(authenticatedLogin, socket.id, authenticatedLogin);
        if (result.success) {
            socket.join(result.roomId);
            console.log(`[Sala] ${authenticatedLogin} criou a sala ${result.roomId}`);
            if (callback) {
                callback({
                    success: true,
                    playerId: result.playerId,
                    room: result.lobbyRoom
                });
            }
        } else if (callback) {
            callback(result);
        }
    });

    // --- ENTRAR NA SALA ---
    socket.on('join_room', (roomId, arg2, arg3) => {
        const callback = typeof arg2 === 'function' ? arg2 : arg3;
        if (!authenticatedLogin) {
            if (callback) callback({ success: false, message: 'Sessão não autenticada.' });
            return;
        }

        const normalizedRoomId = typeof roomId === 'string' ? roomId.trim().toUpperCase() : '';
        const result = gameFacade.joinRoom(normalizedRoomId, authenticatedLogin, socket.id, authenticatedLogin);

        if (result.success) {
            socket.join(normalizedRoomId);
            io.to(normalizedRoomId).emit('lobby_updated', result.lobbyRoom);

            if (callback) {
                callback({
                    success: true,
                    playerId: result.playerId,
                    room: result.lobbyRoom
                });
            }
        } else if (callback) {
            callback(result);
        }
    });

    // --- INICIAR PARTIDA ---
    socket.on('start_game', (roomId, callback) => {
        const result = gameFacade.startGame(roomId, socket.id);

        if (result.success) {
            emitMatchStartToPlayers(io, 'game_started', gameFacade.getPlayerDeliveries(roomId));
            console.log(`[Sala] Partida iniciada na sala ${roomId}`);
            if (callback) callback({ success: true });
        } else if (callback) {
            callback(result);
        }
    });

    // --- DECLARAR UMA AÇÃO ---
    socket.on('declare_action', (payload, callback) => {
        const { roomId, actionId, targetId, guessedInfluence } = payload || {};
        const result = gameFacade.declareAction(roomId, socket.id, actionId, targetId, guessedInfluence);

        if (!result.success) {
            if (callback) callback(result);
            return;
        }

        const actorView = gameFacade.getPlayerViewBySocket(roomId, socket.id);

        if (result.requiresReaction) {
            io.to(roomId).emit('action_declared', {
                message: `O jogador ${actorView.name} declarou ${actionId}.`,
                pendingAction: result.pendingAction,
                actionDetails: result.actionDetails,
                newState: 'WAITING_FOR_REACTIONS',
                timeToReact: REACTION_TIMEOUT_MS
            });

            gameFacade.scheduleReactionTimeout(roomId, REACTION_TIMEOUT_MS, () => {
                const execResult = gameFacade.resolvePendingAction(roomId);
                if (execResult.success) {
                    emitResolvedPendingOutcome(io, roomId, execResult, 'timeout', gameFacade);
                }
            });
        } else {
            const publicState = gameFacade.getPublicStateDto(roomId);

            if (result.coupResult) {
                const targetView = gameFacade.getPlayerViewById(roomId, result.targetId);
                const targetName = targetView ? targetView.name : 'Alvo';

                if (result.coupResult === 'SUCCESS') {
                    io.to(roomId).emit('action_executed_immediately', {
                        actionId: 'GOLPE_DE_ESTADO',
                        coupResult: 'SUCCESS',
                        message: `Acertou na mosca! ${actorView.name} deu um Golpe de Estado e adivinhou que ${targetName} tinha um(a) ${result.guessedInfluence}. A carta foi eliminada e está visível na mesa.`,
                        publicState
                    });

                    if (targetView) {
                        io.to(targetView.socketId).emit('private_state_update', targetView.privateState);
                    }
                } else {
                    io.to(roomId).emit('action_executed_immediately', {
                        actionId: 'GOLPE_DE_ESTADO',
                        coupResult: 'FAIL',
                        message: `${actorView.name} pagou 7 moedas tentando dar um golpe em ${targetName}, mas errou o palpite.`,
                        publicState
                    });
                }
            } else {
                io.to(roomId).emit('action_executed_immediately', {
                    actionId: result.executedAction,
                    message: `A ação ${result.executedAction} foi executada.`,
                    publicState
                });
            }
        }

        if (callback) callback({ success: true });
    });

    // --- PERMITIR AÇÃO (PASSAR) ---
    socket.on('allow_action', (roomId, callback) => {
        const result = gameFacade.allowAction(roomId, socket.id);

        if (!result.success) {
            if (callback) callback(result);
            return;
        }

        if (result.allAllowed) {
            gameFacade.clearReactionTimeout(roomId);
            const execResult = gameFacade.resolvePendingAction(roomId);
            if (execResult.success) {
                emitResolvedPendingOutcome(io, roomId, execResult, 'consensus', gameFacade);
            }
        } else {
            io.to(roomId).emit('player_allowed_action', {
                message: 'Um jogador permitiu a ação.',
                allowedCount: gameFacade.getAllowedCount(roomId)
            });
        }

        if (callback) callback({ success: true });
    });

    // --- CONTESTAR UMA AÇÃO (DUVIDO!) ---
    socket.on('challenge_action', (roomId, callback) => {
        const result = gameFacade.challengeAction(roomId, socket.id);

        if (!result.success) {
            if (callback) callback(result);
            return;
        }

        io.to(roomId).emit('challenge_resolved', {
            message: result.message,
            challengeSuccessful: result.challengeSuccessful,
            loserId: result.loserId,
            provedCard: result.provedCard,
            newState: 'WAITING_FOR_REVEAL'
        });

        if (!result.challengeSuccessful && result.actorId) {
            const actorView = gameFacade.getPlayerViewById(roomId, result.actorId);
            if (actorView) {
                io.to(actorView.socketId).emit('private_state_update', actorView.privateState);
            }
        }

        if (callback) callback({ success: true });
    });

    // --- REVELAR INFLUÊNCIA (PERDER CARTA) ---
    socket.on('reveal_influence', (payload, callback) => {
        const { roomId, influenceName } = payload || {};
        const result = gameFacade.revealInfluence(roomId, socket.id, influenceName);

        if (!result.success) {
            if (callback) callback(result);
            return;
        }

        io.to(roomId).emit('influence_lost_secretly', {
            message: 'Um jogador perdeu uma influência secretamente.',
            publicState: gameFacade.getPublicStateDto(roomId)
        });

        const actingView = gameFacade.getPlayerViewBySocket(roomId, socket.id);
        if (actingView) {
            socket.emit('private_state_update', actingView.privateState);
        }

        if (result.nextStep === 'EXCHANGE') {
            io.to(roomId).emit('action_executed_immediately', {
                actionId: 'TROCAR',
                message: 'O Embaixador provou sua identidade e agora iniciou a troca.'
            });

            const targetView = gameFacade.getPlayerViewById(roomId, result.targetId);
            if (targetView) {
                io.to(targetView.socketId).emit('waiting_for_exchange', {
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
        const result = gameFacade.blockAction(roomId, socket.id, blockInfluenceName);

        if (!result.success) {
            if (callback) callback(result);
            return;
        }

        const blockerView = gameFacade.getPlayerViewBySocket(roomId, socket.id);

        io.to(roomId).emit('action_blocked', {
            message: `O jogador ${blockerView.name} declarou um bloqueio usando o(a) ${blockInfluenceName}!`,
            pendingAction: result.pendingAction,
            newState: 'WAITING_FOR_REACTIONS',
            timeToReact: REACTION_TIMEOUT_MS
        });

        gameFacade.scheduleReactionTimeout(roomId, REACTION_TIMEOUT_MS, () => {
            const execResult = gameFacade.resolvePendingAction(roomId);
            if (execResult.success) {
                emitResolvedPendingOutcome(io, roomId, execResult, 'timeout', gameFacade);
            }
        });

        if (callback) callback({ success: true });
    });

    // --- FINALIZAR TROCA DO EMBAIXADOR ---
    socket.on('resolve_exchange', (payload, callback) => {
        const { roomId, keptCards, returnedCards } = payload || {};
        const result = gameFacade.resolveExchange(roomId, socket.id, keptCards, returnedCards);

        if (!result.success) {
            if (callback) callback(result);
            return;
        }

        const playerView = gameFacade.getPlayerViewBySocket(roomId, socket.id);

        io.to(roomId).emit('exchange_resolved', {
            message: `O jogador ${playerView.name} finalizou a troca de cartas.`,
            publicState: gameFacade.getPublicStateDto(roomId)
        });

        socket.emit('private_state_update', playerView.privateState);

        if (callback) callback({ success: true });
    });

    // --- RECONECTAR ---
    socket.on('reconnect_player', (payload, callback) => {
        const { roomId, playerId } = payload || {};
        if (!authenticatedLogin) {
            if (callback) callback({ success: false, message: 'Sessão não autenticada.' });
            return;
        }

        const result = gameFacade.reconnectPlayer(roomId, playerId, socket.id, authenticatedLogin);

        if (result.success) {
            socket.join(roomId);
            console.log(`[Sala] ${result.player.name} reconectou na sala ${roomId}`);

            socket.to(roomId).emit('player_reconnected', {
                message: `${result.player.name} voltou para o jogo.`,
                playerId
            });

            socket.emit('sync_state', {
                publicState: result.publicState,
                privateState: result.privateState
            });

            if (callback) {
                callback({
                    success: true,
                    room: result.lobbyRoom,
                    playerId: result.player.id
                });
            }
            return;
        }

        if (callback) callback(result);
    });

    // --- DESCONECTAR ---
    socket.on('disconnect', () => {
        const { player, roomId } = gameFacade.disconnectPlayerBySocket(socket.id);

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
        const result = gameFacade.rematch(roomId, socket.id);

        if (!result.success) {
            if (callback) callback(result);
            return;
        }

        emitMatchStartToPlayers(io, 'game_restarted', gameFacade.getPlayerDeliveries(roomId));
        console.log(`[Sala] Partida reiniciada na sala ${roomId}`);
        if (callback) callback({ success: true });
    });
};
