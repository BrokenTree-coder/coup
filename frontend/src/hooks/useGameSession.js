"use client";

import { useState, useEffect, useCallback } from 'react';

/**
 * Hook Façade de sessão de jogo (SRP + Façade):
 * encapsula os listeners do Socket.IO e o estado/comandos em tempo real da partida.
 */
export function useGameSession({ socket, user, logout }) {
  const [currentScreen, setCurrentScreen] = useState('ACTION_CHOICE');
  const [roomIdInput, setRoomIdInput] = useState('');

  // Estado da sala e da partida
  const [currentRoom, setCurrentRoom] = useState(null);
  const [myPlayerId, setMyPlayerId] = useState(null);
  const [privateHand, setPrivateHand] = useState([]);
  const [publicGameState, setPublicGameState] = useState(null);

  // Estado de interações da mesa
  const [selectedTargetId, setSelectedTargetId] = useState(null);
  const [reactionRequest, setReactionRequest] = useState(null);
  const [hasReacted, setHasReacted] = useState(false);
  const [revealRequest, setRevealRequest] = useState(null);
  const [pendingCoup, setPendingCoup] = useState(false);
  const [exchangeData, setExchangeData] = useState(null);

  // UX: logs e notificações
  const [chatLogs, setChatLogs] = useState([]);
  const [notification, setNotification] = useState(null);

  const activeScreen = !user ? 'AUTH' : currentScreen;

  const addLog = useCallback((message) => {
    setChatLogs((prev) => [...prev, { id: Date.now() + Math.random(), text: message }]);
  }, []);

  // Auto-dismiss da notificação toast após 4s
  useEffect(() => {
    if (!notification) return undefined;
    const timer = setTimeout(() => setNotification(null), 4000);
    return () => clearTimeout(timer);
  }, [notification]);

  // Listeners Socket.IO
  useEffect(() => {
    if (!socket) return undefined;

    const onLobbyUpdated = (updatedRoom) => setCurrentRoom(updatedRoom);

    const onGameStarted = (data) => {
      setPrivateHand(data.privateState.influences);
      setPublicGameState(data.publicState);
      setCurrentScreen('GAME_BOARD');
    };

    const onActionExecutedImmediately = (data) => {
      if (!(data.actionId === 'GOLPE_DE_ESTADO' && data.coupResult === 'FAIL')) {
        addLog(data.message);
      }
      if (data.publicState) setPublicGameState(data.publicState);
    };

    const onActionDeclared = (data) => {
      setReactionRequest(data);
      setHasReacted(false);
      setPublicGameState((prev) => ({ ...prev, state: data.newState }));
    };

    const onActionResolved = (data) => {
      addLog(data.message);
      setReactionRequest(null);
      if (data.publicState) setPublicGameState(data.publicState);
    };

    const onActionBlocked = (data) => {
      setReactionRequest(data);
      setHasReacted(false);
      setPublicGameState((prev) => ({ ...prev, state: data.newState }));
      addLog(data.message);
    };

    const onChallengeResolved = (data) => {
      addLog(data.message);
      setReactionRequest(null);
      setRevealRequest(data);
      setPublicGameState((prev) => ({ ...prev, state: data.newState }));
    };

    const onInfluenceLost = (data) => {
      addLog(data.message);
      setRevealRequest(null);
      if (data.publicState) setPublicGameState(data.publicState);
    };

    const onPrivateStateUpdate = (data) => setPrivateHand(data.influences);

    const onWaitingForReveal = (data) => {
      if (data.message) addLog(data.message);
      setReactionRequest(null);
      setRevealRequest(data);
      setPublicGameState((prev) => ({ ...prev, state: data.newState }));
    };

    const onWaitingForExchange = (data) => {
      setReactionRequest(null);
      setExchangeData(data.drawnCards);
      setPublicGameState((prev) => ({ ...prev, state: 'WAITING_FOR_EXCHANGE' }));
    };

    const onExchangeResolved = (data) => {
      addLog(data.message);
      setExchangeData(null);
      if (data.publicState) setPublicGameState(data.publicState);
    };

    const onGameRestarted = (data) => {
      setPrivateHand(data.privateState.influences);
      setPublicGameState(data.publicState);
      setChatLogs([]);
      addLog('🔄 Uma nova partida foi iniciada pelo Host!');
      setReactionRequest(null);
      setRevealRequest(null);
      setExchangeData(null);
    };

    socket.on('lobby_updated', onLobbyUpdated);
    socket.on('game_started', onGameStarted);
    socket.on('action_executed_immediately', onActionExecutedImmediately);
    socket.on('action_declared', onActionDeclared);
    socket.on('action_executed_by_consensus', onActionResolved);
    socket.on('action_executed_automatically', onActionResolved);
    socket.on('block_successful', onActionResolved);
    socket.on('action_blocked', onActionBlocked);
    socket.on('challenge_resolved', onChallengeResolved);
    socket.on('influence_lost_secretly', onInfluenceLost);
    socket.on('private_state_update', onPrivateStateUpdate);
    socket.on('waiting_for_reveal', onWaitingForReveal);
    socket.on('waiting_for_exchange', onWaitingForExchange);
    socket.on('exchange_resolved', onExchangeResolved);
    socket.on('game_restarted', onGameRestarted);

    return () => {
      socket.off('lobby_updated', onLobbyUpdated);
      socket.off('game_started', onGameStarted);
      socket.off('action_executed_immediately', onActionExecutedImmediately);
      socket.off('action_declared', onActionDeclared);
      socket.off('action_executed_by_consensus', onActionResolved);
      socket.off('action_executed_automatically', onActionResolved);
      socket.off('block_successful', onActionResolved);
      socket.off('action_blocked', onActionBlocked);
      socket.off('challenge_resolved', onChallengeResolved);
      socket.off('influence_lost_secretly', onInfluenceLost);
      socket.off('private_state_update', onPrivateStateUpdate);
      socket.off('waiting_for_reveal', onWaitingForReveal);
      socket.off('waiting_for_exchange', onWaitingForExchange);
      socket.off('exchange_resolved', onExchangeResolved);
      socket.off('game_restarted', onGameRestarted);
    };
  }, [socket, addLog]);

  const handleLogout = useCallback(() => {
    logout();
    setCurrentRoom(null);
    setPublicGameState(null);
    setPrivateHand([]);
    setChatLogs([]);
    setReactionRequest(null);
    setRevealRequest(null);
    setExchangeData(null);
    setSelectedTargetId(null);
    setPendingCoup(false);
    setCurrentScreen('ACTION_CHOICE');
  }, [logout]);

  // --- Comandos de Sala / Partida (Socket.IO) ---
  const handleCreateRoom = useCallback(() => {
    if (!socket) {
      setNotification('⏳ Conectando ao servidor do jogo, tente novamente em instantes.');
      return;
    }

    socket.emit('create_room', (response) => {
      if (response.success) {
        localStorage.setItem('coupPlayerId', response.playerId);
        setMyPlayerId(response.playerId);
        setCurrentRoom(response.room);
        setCurrentScreen('WAITING_ROOM');
      } else {
        setNotification(`❌ ${response.message}`);
      }
    });
  }, [socket]);

  const handleJoinRoom = useCallback(() => {
    if (!roomIdInput.trim()) {
      setNotification('⚠️ Digite o código da sala.');
      return;
    }
    if (!socket) {
      setNotification('⏳ Conectando ao servidor do jogo, tente novamente em instantes.');
      return;
    }

    socket.emit('join_room', roomIdInput.trim(), (response) => {
      if (response.success) {
        localStorage.setItem('coupPlayerId', response.playerId);
        setMyPlayerId(response.playerId);
        setCurrentRoom(response.room);
        setCurrentScreen('WAITING_ROOM');
      } else {
        setNotification(`❌ ${response.message}`);
      }
    });
  }, [socket, roomIdInput]);

  const handleStartGame = useCallback(() => {
    if (!socket || !currentRoom) return;
    socket.emit('start_game', currentRoom.id, (response) => {
      if (!response.success) setNotification(`❌ ${response.message}`);
    });
  }, [socket, currentRoom]);

  const sendAction = useCallback((actionId) => {
    if (!socket || !currentRoom) return;

    if (actionId === 'GOLPE_DE_ESTADO') {
      if (!selectedTargetId) {
        setNotification('⚠️ Você precisa travar a mira em um alvo antes de dar o Golpe!');
        return;
      }
      setPendingCoup(true);
      return;
    }

    if ((actionId === 'ASSASSINAR' || actionId === 'ROUBAR') && !selectedTargetId) {
      setNotification(
        `⚠️ Você precisa travar a mira em um alvo para ${actionId === 'ROUBAR' ? 'Roubar' : 'Assassinar'}!`
      );
      return;
    }

    socket.emit(
      'declare_action',
      {
        roomId: currentRoom.id,
        actionId,
        targetId: selectedTargetId,
        guessedInfluence: null,
      },
      (response) => {
        if (!response.success) setNotification(response.message);
        setSelectedTargetId(null);
      }
    );
  }, [socket, currentRoom, selectedTargetId]);

  const confirmCoup = useCallback((guessedInfluence) => {
    if (!socket || !currentRoom) return;
    socket.emit(
      'declare_action',
      {
        roomId: currentRoom.id,
        actionId: 'GOLPE_DE_ESTADO',
        targetId: selectedTargetId,
        guessedInfluence,
      },
      (response) => {
        if (!response.success) setNotification(response.message);
        setSelectedTargetId(null);
        setPendingCoup(false);
      }
    );
  }, [socket, currentRoom, selectedTargetId]);

  const allowAction = useCallback(() => {
    if (!socket || !currentRoom) return;
    setHasReacted(true);
    socket.emit('allow_action', currentRoom.id);
  }, [socket, currentRoom]);

  const blockAction = useCallback((blockInfluenceName) => {
    if (!socket || !currentRoom) return;
    setHasReacted(true);
    socket.emit('block_action', { roomId: currentRoom.id, blockInfluenceName });
  }, [socket, currentRoom]);

  const challengeAction = useCallback(() => {
    if (!socket || !currentRoom) return;
    setHasReacted(true);
    socket.emit('challenge_action', currentRoom.id);
  }, [socket, currentRoom]);

  const revealInfluence = useCallback((influenceName) => {
    if (!socket || !currentRoom) return;
    socket.emit('reveal_influence', { roomId: currentRoom.id, influenceName });
  }, [socket, currentRoom]);

  const resolveExchange = useCallback((keptCards, returnedCards) => {
    if (!socket || !currentRoom) return;
    socket.emit('resolve_exchange', {
      roomId: currentRoom.id,
      keptCards,
      returnedCards,
    });
  }, [socket, currentRoom]);

  const playAgain = useCallback(() => {
    if (!socket || !currentRoom) return;
    socket.emit('play_again', currentRoom.id, (response) => {
      if (!response.success) setNotification(response.message);
    });
  }, [socket, currentRoom]);

  return {
    activeScreen,
    setCurrentScreen,
    roomIdInput,
    setRoomIdInput,
    currentRoom,
    myPlayerId,
    privateHand,
    publicGameState,
    selectedTargetId,
    setSelectedTargetId,
    reactionRequest,
    hasReacted,
    revealRequest,
    pendingCoup,
    setPendingCoup,
    exchangeData,
    chatLogs,
    notification,
    setNotification,
    handleLogout,
    handleCreateRoom,
    handleJoinRoom,
    handleStartGame,
    sendAction,
    confirmCoup,
    allowAction,
    blockAction,
    challengeAction,
    revealInfluence,
    resolveExchange,
    playAgain,
  };
}
