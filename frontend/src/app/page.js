"use client";

import { useState, useEffect } from 'react';
import { useAuth } from '@/context/AuthContext';
import { useSocket } from '@/context/SocketContext';
import { API_URL } from '@/config/env';
import styles from './Home.module.scss'; // Vamos criar esse arquivo de estilos a seguir

export default function Home() {
  const { token, user, isAuthLoading, login, register, logout } = useAuth();
  const { socket } = useSocket();
  
  // Estados para autenticação (Login / Cadastro) e entrada de sala
  const [authMode, setAuthMode] = useState('login'); // 'login' | 'register'
  const [loginInput, setLoginInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [authError, setAuthError] = useState(null);
  const [isSubmittingAuth, setIsSubmittingAuth] = useState(false);
  const [roomIdInput, setRoomIdInput] = useState('');

  // Estados da Partida (O que acontece na mesa)
  const [privateHand, setPrivateHand] = useState([]);
  const [publicGameState, setPublicGameState] = useState(null);
  
  // Estados do Jogo (O que o servidor nos devolve)
  const [currentRoom, setCurrentRoom] = useState(null);
  const [myPlayerId, setMyPlayerId] = useState(null);

  const [selectedTargetId, setSelectedTargetId] = useState(null);
  const [reactionRequest, setReactionRequest] = useState(null);

  // Estados de Interface / UX
  const [hasReacted, setHasReacted] = useState(false);
  const [chatLogs, setChatLogs] = useState([]);

  // Estado para notificações individuais (Toast)
  const [notification, setNotification] = useState(null);

  const [revealRequest, setRevealRequest] = useState(null);
  const [pendingCoup, setPendingCoup] = useState(false);

  // Estados para a Troca do Embaixador
  const [exchangeData, setExchangeData] = useState(null); // Guarda as 2 cartas puxadas
  const [selectedForExchange, setSelectedForExchange] = useState([]); // Guarda os índices selecionados

  // Estados para o Hall da Fama (Ranking)
  const [rankingList, setRankingList] = useState([]);

  // Mapeador de imagens das cartas 
  const getCardImage = (cardName) => {
    const map = {
      'Duque': '/images/duque.jpg',
      'Assassino': '/images/assassino.jpg',
      'Capitao': '/images/capitao.jpg',
      'Embaixador': '/images/embaixador.jpg',
      'Condessa': '/images/condessa.jpg'
    };
    return map[cardName] || '/images/default.png'; // Imagem de fallback
  };


  // Função auxiliar para injetar mensagens no chat
  const addLog = (message) => {
    setChatLogs(prev => [...prev, { id: Date.now() + Math.random(), text: message }]);
  };

  // Controle de qual tela estamos mostrando quando autenticado
  // Opções: 'ACTION_CHOICE' -> 'JOIN_INPUT' -> 'WAITING_ROOM' -> 'GAME_BOARD' | 'RANKING_VIEW'
  const [currentScreen, setCurrentScreen] = useState('ACTION_CHOICE');
  const activeScreen = !user ? 'AUTH' : currentScreen;

  // Faz a notificação desaparecer sozinha após 4 segundos
  useEffect(() => {
    if (notification) {
      const timer = setTimeout(() => setNotification(null), 4000);
      return () => clearTimeout(timer);
    }
  }, [notification]);

  // --- OUVINTES DO SERVIDOR (SOCKET LISTENERS) ---
  useEffect(() => {
    if (!socket) return;

    // Quando qualquer coisa mudar na sala (alguém entrou, saiu, etc)
    socket.on('lobby_updated', (updatedRoom) => {
      setCurrentRoom(updatedRoom);
    });

    // Quando o servidor avisa que o jogo começou e entrega as cartas
    socket.on('game_started', (data) => {

      console.log("🎲 Cartas Recebidas do Servidor:", data); // Nosso radar

      setPrivateHand(data.privateState.influences);
      setPublicGameState(data.publicState);
      setCurrentScreen('GAME_BOARD'); // Muda a tela do Lobby para a Mesa!
    });

    // Escuta ações imediatas e atualiza a mesa
    socket.on('action_executed_immediately', (data) => {
      console.log("Ação executada imediatamente:", data.message);
      
      // Se for um Golpe que FALHOU, não joga no Chat lateral
      if (data.actionId === 'GOLPE_DE_ESTADO' && data.coupResult === 'FAIL') {
        // Apenas deixa o estado passar silenciosamente para o jogo rodar
      } else {
        // Renda e Golpes bem-sucedidos entram no log normalmente
        addLog(data.message);
      }

      if (data.publicState) {
        setPublicGameState(data.publicState);
      }
    });


    // Quando alguém faz uma ação que exige reação (ex: Ajuda Externa)
    socket.on('action_declared', (data) => {
      setReactionRequest(data);
      setHasReacted(false);
      // Atualiza o estado da mesa para "pausado"
      setPublicGameState(prev => ({ ...prev, state: data.newState }));
    });

    // Quando todos clicam em "Permitir" e a ação rola
    socket.on('action_executed_by_consensus', (data) => {
      addLog(data.message); // Um aviso rápido do que rolou
      setReactionRequest(null); // Fecha a janela de reações
      if (data.publicState) setPublicGameState(data.publicState); // Atualiza as moedas/turnos
    });

    // Quando o tempo acaba e a ação rola automaticamente
    socket.on('action_executed_automatically', (data) => {
      addLog(data.message); // Manda o aviso pro chat
      setReactionRequest(null); // Fecha a janela de reações que estava travando a tela!
      if (data.publicState) setPublicGameState(data.publicState); // Atualiza os turnos e moedas
    });


    // Quando alguém diz "Eu bloqueio!"
    socket.on('action_blocked', (data) => {
      setReactionRequest(data); // Reutilizamos a janela de reações
      setHasReacted(false); // Destrava os botões para a nova decisão
      setPublicGameState(prev => ({ ...prev, state: data.newState }));
      addLog(data.message);
    });

    // Quando o bloqueio dá certo por falta de contestação
    socket.on('block_successful', (data) => {
      addLog(data.message);
      setReactionRequest(null);
      if (data.publicState) setPublicGameState(data.publicState);
    });

    // Quando alguém grita "DUVIDO!"
    socket.on('challenge_resolved', (data) => {
      addLog(data.message);
      setReactionRequest(null); // Fecha a janela de reações
      setRevealRequest(data); // Abre a janela de perder carta
      setPublicGameState(prev => ({ ...prev, state: data.newState }));
    });

    // Quando a pessoa efetivamente escolhe a carta que perdeu
    socket.on('influence_lost_secretly', (data) => {
      addLog(data.message);
      setRevealRequest(null); // Fecha a janela de perder carta
      if (data.publicState) setPublicGameState(data.publicState);
    });

    // Quando o servidor manda a sua nova mão após perder uma carta
    socket.on('private_state_update', (data) => {
      setPrivateHand(data.influences);
    });

    // Quando o servidor avisa que uma ação mortal funcionou (Assassinar) e alguém precisa perder carta
    socket.on('waiting_for_reveal', (data) => {
      if (data.message) addLog(data.message); // Registra no chat que o alvo foi atingido
      setReactionRequest(null); // Fecha a janela de reações
      setRevealRequest(data); // ABRE A JANELA VERMELHA DE PERDER CARTA
      setPublicGameState(prev => ({ ...prev, state: data.newState }));
    });

    // Quando a mesa permite a ação do Embaixador e ele recebe as 2 cartas do topo
    socket.on('waiting_for_exchange', (data) => {
      setReactionRequest(null);
      setExchangeData(data.drawnCards); // Guarda as 2 cartas que vieram do baralho
      setSelectedForExchange([]); // Limpa qualquer seleção fantasma anterior
      setPublicGameState(prev => ({ ...prev, state: 'WAITING_FOR_EXCHANGE' }));
    });

    // Quando o Embaixador termina a troca e a mesa volta a rodar
    socket.on('exchange_resolved', (data) => {
      addLog(data.message);
      setExchangeData(null);
      if (data.publicState) setPublicGameState(data.publicState);
    });

    // Quando o Host clica em "Jogar Novamente"
    socket.on('game_restarted', (data) => {
      setPrivateHand(data.privateState.influences);
      setPublicGameState(data.publicState);
      
      // Limpa a sujeira da partida anterior
      setChatLogs([]); 
      addLog("🔄 Uma nova partida foi iniciada pelo Host!");
      setReactionRequest(null);
      setRevealRequest(null);
    });

    return () => {
      socket.off('lobby_updated');
      socket.off('game_started');
      socket.off('action_executed_immediately');
      socket.off('action_declared');
      socket.off('action_executed_by_consensus');
      socket.off('action_blocked');
      socket.off('block_successful');
      socket.off('challenge_resolved');
      socket.off('influence_lost_secretly');
      socket.off('private_state_update');
      socket.off('action_executed_automatically');
      socket.off('waiting_for_reveal');
      socket.off('waiting_for_exchange');
      socket.off('exchange_resolved');
      socket.off('game_restarted');
    };
  }, [socket]);

  // --- FUNÇÕES DE COMUNICAÇÃO COM O SERVIDOR ---

  const handleAuthSubmit = async (e) => {
    e.preventDefault();
    setAuthError(null);

    if (!loginInput.trim() || !passwordInput) {
      setAuthError('Preencha login e senha.');
      return;
    }

    setIsSubmittingAuth(true);
    const result = authMode === 'register'
      ? await register(loginInput.trim(), passwordInput)
      : await login(loginInput.trim(), passwordInput);
    setIsSubmittingAuth(false);

    if (result.success) {
      setPasswordInput('');
      setCurrentScreen('ACTION_CHOICE');
    } else {
      setAuthError(result.message);
    }
  };

  const handleLogout = () => {
    logout();
    setCurrentRoom(null);
    setPublicGameState(null);
    setPrivateHand([]);
    setRankingList([]);
    setCurrentScreen('ACTION_CHOICE');
  };

  const handleFetchRanking = async () => {
    try {
      const response = await fetch(`${API_URL}/api/ranking`, {
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${token}`,
        },
      });

      if (response.status === 401) {
        handleLogout();
        setNotification('🔒 Sessão expirada. Faça login novamente.');
        return;
      }

      const data = await response.json();
      
      if (response.ok && data.success) {
        setRankingList(data.ranking);
        setCurrentScreen('RANKING_VIEW');
      } else {
        setNotification(`❌ ${data.message || 'Não foi possível carregar o ranking.'}`);
      }
    } catch (error) {
      console.error("Erro ao buscar ranking:", error);
      setNotification("❌ Erro de conexão ao buscar o ranking.");
    }
  };

  const handleDeleteRankingPlayer = async (targetName) => {
    try {
      const response = await fetch(`${API_URL}/api/ranking/${encodeURIComponent(targetName)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });

      if (response.status === 204) {
        setRankingList(prev => prev.filter(p => p.name !== targetName));
        setNotification(`🗑️ Registro de ${targetName} removido.`);
      } else if (response.status === 401) {
        handleLogout();
        setNotification('🔒 Sessão expirada. Faça login novamente.');
      } else {
        const data = await response.json().catch(() => ({}));
        setNotification(`❌ ${data.message || 'Sem permissão para remover registro.'}`);
      }
    } catch {
      setNotification('❌ Erro de conexão ao remover registro.');
    }
  };

  const handleResetRanking = async () => {
    try {
      const response = await fetch(`${API_URL}/api/ranking`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });

      if (response.status === 204) {
        setRankingList([]);
        setNotification('🧹 Hall da Fama zerado com sucesso.');
      } else if (response.status === 401) {
        handleLogout();
        setNotification('🔒 Sessão expirada. Faça login novamente.');
      } else {
        const data = await response.json().catch(() => ({}));
        setNotification(`❌ ${data.message || 'Sem permissão para zerar o ranking.'}`);
      }
    } catch {
      setNotification('❌ Erro de conexão ao zerar o ranking.');
    }
  };


  const handleCreateRoom = () => {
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
  };

  const handleJoinRoom = () => {
    if (!roomIdInput.trim()) return setNotification('⚠️ Digite o código da sala.');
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
  };


  const handleStartGame = () => {
    // Pede ao servidor para iniciar o jogo nesta sala
    socket.emit('start_game', currentRoom.id, (response) => {
      if (!response.success) {
        alert(response.message);
      }
    });
  };


  const sendAction = (actionId) => {
    let guessedInfluence = null;

    // Se for Golpe de Estado, garantimos que ele escolheu um alvo
    if (actionId === 'GOLPE_DE_ESTADO') {
      if (!selectedTargetId) {
        return setNotification("⚠️ Você precisa travar a mira em um alvo antes de dar o Golpe!");
      }
      // Abre o menu de escolha de cartas na tela
      setPendingCoup(true);
      return;
    }

    // Validação do Assassino/Capitão
    if (actionId === 'ASSASSINAR' || actionId === 'ROUBAR') {
      if (!selectedTargetId) {
        return setNotification(`⚠️ Você precisa travar a mira em um alvo para ${actionId === 'ROUBAR' ? 'Roubar' : 'Assassinar'}!`);
      }
    }

    socket.emit('declare_action', {
      roomId: currentRoom.id,
      actionId: actionId,
      targetId: selectedTargetId,
      guessedInfluence: null
    }, (response) => {
      if (!response.success) setNotification(response.message);

      // Limpa a mira após a ação
      setSelectedTargetId(null); 
    });
    
  };

  //  função acionada pelos botões do Menu do Golpe
  const confirmCoup = (guessedInfluence) => {
    socket.emit('declare_action', {
      roomId: currentRoom.id,
      actionId: 'GOLPE_DE_ESTADO',
      targetId: selectedTargetId,
      guessedInfluence: guessedInfluence
    }, (response) => {
      if (!response.success) setNotification(response.message);
      
      // Limpa a mira e fecha o menu
      setSelectedTargetId(null); 
      setPendingCoup(false);
    });
  }


  // Reorganiza a matriz de jogadores para que você seja sempre o primeiro (posição inferior)
  const getSeatingArrangement = () => {
    if (!publicGameState) return [];
    const players = [...publicGameState.players];
    const myIndex = players.findIndex(p => p.id === myPlayerId);
    if (myIndex === -1) return players; // Caso seja um espectador
    
    // Corta e cola o array para rotacionar a mesa a seu favor
    return [...players.slice(myIndex), ...players.slice(0, myIndex)];
  };

  // --- RENDERIZAÇÃO CONDICIONAL DAS TELAS ---

  return (
    <main className={styles.mainContainer}>
      
      {/* A imagem do jogo: Só aparece nas telas iniciais */}
      {activeScreen !== 'WAITING_ROOM' && activeScreen !== 'GAME_BOARD' && (
        <div className={styles.heroSection}>
           <h1 className={styles.gameTitle}>COUP</h1>
           <p className={styles.subtitle}>Apenas um sobreviverá.</p>
        </div>
      )}

      {/* ENVOLVRO DO LOBBY: O 'Card' só existe se NÃO estivermos na mesa de jogo */}
      {activeScreen !== 'GAME_BOARD' && (
        <div className={styles.card}>

          {/* TELA 1: Autenticação (Login / Criar Conta JWT) */}
          {activeScreen === 'AUTH' && (
            isAuthLoading ? (
              <div className={styles.step}>
                <p>Verificando sessão...</p>
              </div>
            ) : (
              <form className={styles.step} onSubmit={handleAuthSubmit}>
                <div className={styles.authTabs}>
                  <button
                    type="button"
                    className={`${styles.authTab} ${authMode === 'login' ? styles.authTabActive : ''}`}
                    onClick={() => { setAuthMode('login'); setAuthError(null); }}
                  >
                    Entrar
                  </button>
                  <button
                    type="button"
                    className={`${styles.authTab} ${authMode === 'register' ? styles.authTabActive : ''}`}
                    onClick={() => { setAuthMode('register'); setAuthError(null); }}
                  >
                    Criar Conta
                  </button>
                </div>

                <h2>{authMode === 'login' ? 'Acessar Conta' : 'Novo Jogador'}</h2>

                <input
                  type="text"
                  placeholder="Login (3-30 caracteres)"
                  value={loginInput}
                  onChange={(e) => setLoginInput(e.target.value)}
                  autoComplete="username"
                  autoFocus
                />

                <input
                  type="password"
                  placeholder="Senha (mínimo 6 caracteres)"
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  autoComplete={authMode === 'register' ? 'new-password' : 'current-password'}
                />

                {authError && <p className={styles.authError}>{authError}</p>}

                <button
                  type="submit"
                  className={styles.primaryBtn}
                  disabled={isSubmittingAuth}
                >
                  {isSubmittingAuth
                    ? 'Aguarde...'
                    : (authMode === 'login' ? 'Entrar' : 'Criar Conta e Jogar')}
                </button>
              </form>
            )
          )}

          {/* TELA 2: Escolha de Ação */}
          {activeScreen === 'ACTION_CHOICE' && user && (
            <div className={styles.step}>
              <h2>
                Bem-vindo, {user.login}.
                {user.role === 'admin' && <span className={styles.roleBadge}>ADMIN</span>}
              </h2>
              <p>O que deseja fazer?</p>
              <div className={styles.buttonGroup}>

                <button className={styles.primaryBtn} onClick={handleCreateRoom}>
                  Criar Nova Sala
                </button>

                <button className={styles.secondaryBtn} onClick={() => setCurrentScreen('JOIN_INPUT')}>
                  Entrar em uma Sala
                </button>

                <button 
                  className={styles.secondaryBtn} 
                  style={{ borderColor: '#ffd700', color: '#ffd700' }} 
                  onClick={handleFetchRanking}
                >
                  🏆 Ver Hall da Fama
                </button>
              </div>
              <button className={styles.backBtn} onClick={handleLogout}>
                ← Sair da Conta
              </button>
            </div>
          )}

          {/* TELA 3: Input de ID da Sala */}
          {activeScreen === 'JOIN_INPUT' && (
            <div className={styles.step}>
              <h2>Acessar Sala</h2>
              <input 
                type="text" 
                placeholder="Digite o código (Ex: ABC123)" 
                value={roomIdInput}
                onChange={(e) => setRoomIdInput(e.target.value.toUpperCase())}
              />
              <button className={styles.primaryBtn} onClick={handleJoinRoom}>
                Entrar
              </button>
              <button className={styles.backBtn} onClick={() => setCurrentScreen('ACTION_CHOICE')}>
                ← Voltar
              </button>
            </div>
          )}

          {/* TELA: Hall da Fama (Ranking) */}
          {activeScreen === 'RANKING_VIEW' && (
            <div className={styles.step}>
              <h2>🏆 Hall da Fama</h2>
              <p>Os maiores golpistas deste servidor</p>
              
              {rankingList.length === 0 ? (
                <p className={styles.waitingText} style={{ textAlign: 'center' }}>Nenhum registro de vitória ainda...</p>
              ) : (
                <table className={styles.rankingTable}>
                  <thead>
                    <tr>
                      <th>Posição</th>
                      <th>Jogador</th>
                      <th>Vitórias</th>
                      {user?.role === 'admin' && <th>Ações</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {rankingList.map((player, idx) => (
                      <tr key={player.name || idx}>
                        <td>{idx + 1}º</td>
                        <td className={styles.playerNameCell}>{player.name}</td>
                        <td className={styles.victoryCell}>{player.victories} 🏆</td>
                        {user?.role === 'admin' && (
                          <td>
                            <button
                              className={styles.deleteRowBtn}
                              onClick={() => handleDeleteRankingPlayer(player.name)}
                              title={`Remover ${player.name}`}
                            >
                              🗑️
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {user?.role === 'admin' && rankingList.length > 0 && (
                <button className={styles.startBtn} onClick={handleResetRanking}>
                  🧹 Zerar Hall da Fama (Admin)
                </button>
              )}

              <button className={styles.backBtn} style={{ marginTop: '10px' }} onClick={() => setCurrentScreen('ACTION_CHOICE')}>
                ← Voltar
              </button>
            </div>
          )}

          {/* TELA 4: Sala de Espera (Lobby Oficial) */}
          {activeScreen === 'WAITING_ROOM' && currentRoom && (
            <div className={styles.step}>
              <h2>Sala: <span className={styles.highlight}>{currentRoom.id}</span></h2>
              <p>Aguardando o Host iniciar a partida...</p>
              <ul className={styles.playerList}>
                {currentRoom.players.map(p => (
                  <li key={p.id}>{p.name} {p.id === currentRoom.host ? '(Host)' : ''}</li>
                ))}
              </ul>
              {currentRoom.host === myPlayerId && (
                <button className={styles.startBtn} onClick={handleStartGame}>
                  Iniciar Partida
                </button>
              )}
            </div>
          )}

        </div> 
      )} {/* FECHAMENTO CORRETO DO CARD AQUI! */}

      {/* TELA 5: O Virtual Tabletop (VTT) - Agora livre e solto na main! */}
      {activeScreen === 'GAME_BOARD' && publicGameState && (
        <div className={styles.vttLayout}>
          
          {/* ZONA ESQUERDA: A Mesa Redonda */}
          <div className={styles.tableArea}>
            <div className={styles.tableFelt}></div> {/* O background da mesa */}

            {/* CEMITÉRIO PÚBLICO: Mostra as cartas viradas para cima na mesa */}
            {publicGameState.publicDeadCards && publicGameState.publicDeadCards.length > 0 && (
              <div className={styles.publicGraveyard}>
                <h5>☠️ Cartas Eliminadas</h5>
                <div className={styles.graveyardCards}>
                  {publicGameState.publicDeadCards.map((carta, idx) => (
                    <div key={idx} className={styles.deadCard}>
                      <img src={getCardImage(carta)} alt={carta} className={styles.cardThumb} />
                      <span>{carta}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* FASE DE REAÇÕES (Permitir, Bloquear, Duvidar) */}
            {publicGameState.state === 'WAITING_FOR_REACTIONS' && reactionRequest && (
              <div className={styles.centerStage}>
                <h4>⚠️ {reactionRequest.pendingAction.type === 'BLOCK' ? 'Bloqueio Declarado' : 'Ação Declarada'}</h4>
                <p>{reactionRequest.message}</p>
                
                {/* FILTRO DE VIDA: Se você está morto, você só assiste */}
                {!publicGameState.players.find(p => p.id === myPlayerId)?.isAlive ? (
                  <p className={styles.waitingText}>👁️ Você foi eliminado. Assistindo como espectador...</p>
                ) : (
                  <>
                    {/* A. Se for uma AÇÃO normal -> Outros jogadores vivos podem Permitir, Bloquear ou Contestar */}
                    {reactionRequest.pendingAction.type !== 'BLOCK' && reactionRequest.pendingAction.sourceId !== myPlayerId && !hasReacted && (
                      <div className={styles.reactionButtons}>
                        <button className={styles.primaryBtn} onClick={() => {
                          setHasReacted(true); socket.emit('allow_action', currentRoom.id);
                        }}>Permitir</button>
                        
                        {/* Botão de Bloquear (Aparece para Ajuda Externa, etc) */}
                        {reactionRequest.pendingAction.actionId === 'AJUDA_EXTERNA' && (
                          <button className={styles.startBtn} onClick={() => {
                            setHasReacted(true); socket.emit('block_action', { roomId: currentRoom.id, blockInfluenceName: 'Duque' });
                          }}>Bloquear (Duque)</button>
                        )}

                        {/* Botão de Bloquear (Aparece APENAS para o alvo do Assassinato) */}
                        {reactionRequest.pendingAction.actionId === 'ASSASSINAR' && reactionRequest.pendingAction.targetId === myPlayerId && (
                          <button className={styles.condessaBtn} onClick={() => {
                            setHasReacted(true); socket.emit('block_action', { roomId: currentRoom.id, blockInfluenceName: 'Condessa' });
                          }}>Bloquear (Condessa)</button>
                        )}

                        {/* Botões de Bloquear Roubo (Aparecem APENAS para o alvo do Roubo) */}
                        {reactionRequest.pendingAction.actionId === 'ROUBAR' && reactionRequest.pendingAction.targetId === myPlayerId && (
                          <>
                            <button className={styles.capitaoBtn} onClick={() => {
                              setHasReacted(true); socket.emit('block_action', { roomId: currentRoom.id, blockInfluenceName: 'Capitao' });
                            }}>Bloquear (Capitão)</button>
                            
                            <button className={styles.embaixadorBtn} onClick={() => {
                              setHasReacted(true); socket.emit('block_action', { roomId: currentRoom.id, blockInfluenceName: 'Embaixador' });
                            }}>Bloquear (Embaixador)</button>
                          </>
                        )}

                        {/* Botão de Contestar (Aparece se a ação do livro de regras permitir) */}
                        {reactionRequest.actionDetails?.canBeChallenged && (
                          <button className={styles.startBtn} onClick={() => {
                            setHasReacted(true); socket.emit('challenge_action', currentRoom.id);
                          }}>Contestar</button>
                        )}
                      </div>
                    )}

                    {/* B. Se for um BLOQUEIO -> O ALVO do bloqueio pode Aceitar ou Duvidar */}
                    {reactionRequest.pendingAction.type === 'BLOCK' && reactionRequest.pendingAction.targetId === myPlayerId && !hasReacted && (
                      <div className={styles.reactionButtons}>
                        <button className={styles.primaryBtn} onClick={() => {
                          setHasReacted(true); socket.emit('allow_action', currentRoom.id);
                        }}>Aceitar Bloqueio</button>

                        <button className={styles.startBtn} onClick={() => {
                          setHasReacted(true); socket.emit('challenge_action', currentRoom.id);
                        }}>Contestar</button>
                      </div>
                    )}

                    {/* Textos de Espera para quem está vivo */}
                    {hasReacted && <p className={styles.waitingText}>Aguardando os outros...</p>}
                    
                    {reactionRequest.pendingAction.type === 'BLOCK' && reactionRequest.pendingAction.targetId !== myPlayerId && (
                      <p className={styles.waitingText}>Aguardando o jogador bloqueado decidir...</p>
                    )}
                    
                    {reactionRequest.pendingAction.type !== 'BLOCK' && reactionRequest.pendingAction.sourceId === myPlayerId && (
                      <p className={styles.waitingText}>Aguardando a mesa decidir...</p>
                    )}
                  </>
                )}
              </div>
            )}

            {/* 2. FASE DE REVELAÇÃO (Alguém perdeu o desafio e precisa jogar uma carta fora) */}
            {publicGameState.state === 'WAITING_FOR_REVEAL' && revealRequest && (
              <div className={styles.centerStage}>
                 <h4>🩸 Desafio Resolvido</h4>
                 <p>{revealRequest.message}</p>
                 
                 {revealRequest.loserId === myPlayerId ? (
                   <>
                     <p>Escolha qual das suas cartas você vai descartar:</p>
                     <div className={styles.cards} style={{ marginTop: '15px' }}>
                       {privateHand.map((carta, index) => (
                         <button 
                           key={index} 
                           className={styles.playingCard}
                           style={{ cursor: 'pointer', borderColor: '#ff4757', background: '#300' }}
                           onClick={() => socket.emit('reveal_influence', { roomId: currentRoom.id, influenceName: carta })}
                         >
                           <img src={getCardImage(carta)} alt={carta} className={styles.cardThumb} />
                           <span>{carta}</span>
                         </button>
                       ))}
                     </div>
                   </>
                 ) : (
                   <p className={styles.waitingText}>Aguardando o jogador descartar a carta...</p>
                 )}
              </div>
            )}

            {/* 3. MENU DO GOLPE DE ESTADO (Escolher carta do alvo) */}
            {pendingCoup && (
              <div className={styles.centerStage}>
                 <h4>💥 Preparando Golpe de Estado</h4>
                 <p>Qual carta você acha que o alvo tem?</p>
                 <div className={styles.cards} style={{ flexWrap: 'wrap', marginTop: '15px' }}>
                   {['Duque', 'Assassino', 'Capitao', 'Embaixador', 'Condessa'].map(carta => (
                     <button 
                       key={carta} 
                       className={styles.playingCard}
                       style={{ cursor: 'pointer', borderColor: '#ffd700' }}
                       onClick={() => confirmCoup(carta)}
                     >
                       <img src={getCardImage(carta)} alt={carta} className={styles.cardThumb} />
                       <span>{carta}</span>
                     </button>
                   ))}
                 </div>
                 <button 
                   className={styles.backBtn} 
                   style={{ marginTop: '20px' }} 
                   onClick={() => setPendingCoup(false)}
                 >
                   Cancelar
                 </button>
              </div>
            )}

            {/* 4. MENU DE TROCA DO EMBAIXADOR */}
            {publicGameState.state === 'WAITING_FOR_EXCHANGE' && (
              <div className={styles.centerStage}>
                 {exchangeData ? (
                   // A TELA PARA QUEM ESTÁ TROCANDO AS CARTAS
                   <>
                     <h4>📜 Troca do Embaixador</h4>
                     <p>Selecione exatamente <strong>{privateHand.length}</strong> carta(s) para MANTER na sua mão:</p>
                     
                     <div className={styles.cards} style={{ flexWrap: 'wrap', marginTop: '15px' }}>
                       {/* Junta a mão atual com as 2 compradas e renderiza todas */}
                       {[...privateHand, ...exchangeData].map((carta, index) => {
                         const isSelected = selectedForExchange.includes(index);
                         
                         return (
                           <button
                             key={index}
                             className={styles.playingCard}
                             style={{
                               cursor: 'pointer',
                               borderColor: isSelected ? '#558b2f' : '#555', // Fica verde se selecionado
                               opacity: isSelected ? 1 : 0.5, // Apaga as não-selecionadas
                               transform: isSelected ? 'translateY(-5px)' : 'none',
                               background: isSelected ? '#1a2e12' : '#222'
                             }}
                             onClick={() => {
                               if (isSelected) {
                                 // Se já estava clicado, desmarca
                                 setSelectedForExchange(prev => prev.filter(i => i !== index));
                               } else {
                                 // Só deixa selecionar até o limite de cartas que ele tem na mão
                                 if (selectedForExchange.length < privateHand.length) {
                                   setSelectedForExchange(prev => [...prev, index]);
                                 }
                               }
                             }}
                           >
                             <img src={getCardImage(carta)} alt={carta} className={styles.cardThumb} />
                             <span>{carta}</span>
                           </button>
                         );
                       })}
                     </div>
                     
                     <button
                       className={styles.primaryBtn}
                       style={{ marginTop: '20px' }}
                       disabled={selectedForExchange.length !== privateHand.length} // Só habilita se escolher a qtd certa
                       onClick={() => {
                         const allOptions = [...privateHand, ...exchangeData];
                         
                         // Separa o que ele clicou para guardar, e o que sobrou para devolver
                         const keptCards = selectedForExchange.map(i => allOptions[i]);
                         const returnedCards = allOptions.filter((_, i) => !selectedForExchange.includes(i));
                         
                         socket.emit('resolve_exchange', {
                           roomId: currentRoom.id,
                           keptCards: keptCards,
                           returnedCards: returnedCards
                         });
                       }}
                     >
                       Confirmar Troca
                     </button>
                   </>
                 ) : (
                   // A TELA PARA O RESTO DA MESA (ESPECTADORES)
                   <>
                     <h4>📜 Troca do Embaixador</h4>
                     <p className={styles.waitingText}>Aguardando o Embaixador escolher as cartas...</p>
                   </>
                 )}
              </div>
            )}

            {/* 5. TELA DE FIM DE JOGO */}
            {publicGameState.state === 'FINISHED' && (
              <div className={styles.centerStage} style={{ zIndex: 100, border: '2px solid #ffd700', padding: '40px' }}>
                <h2>🏆 FIM DE JOGO!</h2>
                <p>O grande sobrevivente e vencedor é:</p>
                <h1 className={styles.highlight} style={{ fontSize: '3rem', margin: '20px 0' }}>
                  {/* Procura quem é o único jogador com isAlive === true */}
                  {publicGameState.players.find(p => p.isAlive)?.name}
                </h1>
                
                {currentRoom.host === myPlayerId ? (
                  <>
                    <button 
                      className={styles.primaryBtn} 
                      style={{ marginTop: '20px', fontSize: '1.2rem', padding: '15px 30px' }}
                      onClick={() => {
                        socket.emit('play_again', currentRoom.id, (response) => {
                          if (!response.success) setNotification(response.message);
                        });
                      }}
                    >
                      🔄 Jogar Novamente
                    </button>
                    <p style={{ fontSize: '0.8rem', color: '#888', marginTop: '10px' }}>
                      A sala será encerrada em 30 segundos se você não reiniciar.
                    </p>
                  </>
                ) : (
                  <p className={styles.waitingText} style={{ marginTop: '20px' }}>
                    Aguardando o Host ({currentRoom.players.find(p => p.id === currentRoom.host)?.name}) iniciar uma nova partida...
                  </p>
                )}
                
                <button 
                  className={styles.backBtn} 
                  style={{ display: 'block', margin: '20px auto 0 auto' }}
                  onClick={() => window.location.reload()} // Dá um refresh para sair da sala
                >
                  Sair do Jogo
                </button>
              </div>
            )}

            {/* Renderização Geométrica dos Jogadores */}
            {getSeatingArrangement().map((p, index, array) => {
              const total = array.length;
              const angle = (Math.PI / 2) + (index * (2 * Math.PI / total)); 
              // Raio reduzido para 34% para garantir folga na borda da tela
              const radius = 30; 
              
              const topPos = 50 + radius * Math.sin(angle);
              const leftPos = 50 + radius * Math.cos(angle);

              return (
                <div 
                  key={p.id}
                  className={`${styles.playerSeat} ${p.id === selectedTargetId ? styles.selectedTarget : ''} ${!p.isAlive ? styles.deadPlayer : ''}`}
                  style={{ top: `${topPos}%`, left: `${leftPos}%` }}
                  onClick={() => {
                    const isMyTurn = publicGameState.currentTurn === myPlayerId && publicGameState.state === 'IN_PROGRESS';
                    if (isMyTurn && p.isAlive && p.id !== myPlayerId) {
                      setSelectedTargetId(p.id);
                    }
                  }}
                >
                  {/* 1. AS CARTAS (Agora flutuam absolutamente ACIMA do nome) */}
                  {index === 0 && (
                    <div className={styles.myFloatingCards}>
                      {privateHand.map((carta, i) => (
                        <div key={i} className={styles.playingCard}>
                          <img src={getCardImage(carta)} alt={carta} className={styles.cardThumb} />
                          <span>{carta}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* 2. O STATUS PÚBLICO (A ÂNCORA EXATA DA GEOMETRIA) */}
                  <div 
                    className={styles.seatInfo}
                    style={{ cursor: (publicGameState.currentTurn === myPlayerId && publicGameState.state === 'IN_PROGRESS' && p.isAlive && p.id !== myPlayerId) ? 'crosshair' : 'default' }}
                  >
                    <strong>{p.name}</strong> {p.id === myPlayerId && "(Você)"}
                    <br/>🪙 {p.coins} | 🎴 {p.influenceCount}
                    {publicGameState.currentTurn === p.id && <div className={styles.turnIndicator}>⬅️ Turno</div>}
                  </div>

                 {/* 3. OS BOTÕES DE AÇÃO (Agora flutuam absolutamente ABAIXO do nome) */}
                  {index === 0 && publicGameState.currentTurn === myPlayerId && (
                    <div className={styles.myFloatingButtons}>
                      {publicGameState.players.find(pl => pl.id === myPlayerId)?.coins >= 10 ? (
                        <button 
                          className={styles.startBtn} 
                          style={{ margin: 0, width: '100%' }} 
                          onClick={() => sendAction('GOLPE_DE_ESTADO')}
                        >
                          💥 GOLPE DE ESTADO OBRIGATÓRIO (-7)
                        </button>
                      ) : (
                        <div className={styles.actionRowsContainer}>
                          {/* LINHA 1: Ações Universais */}
                          <div className={styles.actionRow}>
                            <button onClick={() => sendAction('RENDA')}>Renda</button>
                            <button onClick={() => sendAction('AJUDA_EXTERNA')}>Ajuda</button>
                            <button onClick={() => sendAction('GOLPE_DE_ESTADO')}>Golpe</button>
                          </div>
                          
                          {/* LINHA 2: Habilidades de Influência (Blefe Livre) */}
                          <div className={styles.actionRow}>

                            {/* Botão de taxa do duque */}
                            <button 
                              className={styles.dukeBtn} 
                              onClick={() => sendAction('TAXA')}
                            >
                              Taxa
                            </button>
                          
                            {/* Botão de ataque do Assassino */}
                            <button 
                              className={styles.assassinBtn} 
                              onClick={() => sendAction('ASSASSINAR')}
                            >
                              Assassinar
                            </button>

                            {/* Botão de roubo do Capitão */}
                            <button 
                              className={styles.capitaoBtn} 
                              onClick={() => sendAction('ROUBAR')}
                            >
                              Roubar
                            </button>
                            {/* Botão de troca do Embaixador */}
                            <button 
                              className={styles.embaixadorBtn} 
                              onClick={() => sendAction('TROCAR')}
                            >
                              Trocar
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* ZONA DIREITA: O Chat / Log de Eventos */}
          <div className={styles.chatSidebar}>
            <h3>Registro da Mesa</h3>
            <div className={styles.logContainer}>
              {chatLogs.map(log => (
                <div key={log.id} className={styles.logEntry}>
                  {log.text}
                </div>
              ))}
            </div>
          </div>
          
        </div>
      )}

      {/* O TOAST DE NOTIFICAÇÃO PRIVADA */}
      {notification && (
        <div className={styles.notificationToast}>
          {notification}
        </div>
      )}
   
    </main>
  );
}