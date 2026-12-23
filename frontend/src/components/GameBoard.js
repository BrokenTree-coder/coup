"use client";

import styles from '@/app/Home.module.scss';
import CardImage from '@/components/CardImage';
import ChatSidebar from '@/components/ChatSidebar';
import ReactionModal from '@/components/modals/ReactionModal';
import RevealModal from '@/components/modals/RevealModal';
import CoupModal from '@/components/modals/CoupModal';
import ExchangeModal from '@/components/modals/ExchangeModal';
import GameOverModal from '@/components/modals/GameOverModal';

function getSeatingArrangement(players, myPlayerId) {
  const copy = [...players];
  const myIndex = copy.findIndex((p) => p.id === myPlayerId);
  if (myIndex === -1) return copy;
  return [...copy.slice(myIndex), ...copy.slice(0, myIndex)];
}

export default function GameBoard({
  currentRoom,
  myPlayerId,
  privateHand,
  publicGameState,
  selectedTargetId,
  onSelectTarget,
  reactionRequest,
  hasReacted,
  revealRequest,
  pendingCoup,
  onCancelCoup,
  exchangeData,
  chatLogs,
  onSendAction,
  onConfirmCoup,
  onAllowAction,
  onBlockAction,
  onChallengeAction,
  onRevealInfluence,
  onResolveExchange,
  onPlayAgain,
}) {
  const myPlayer = publicGameState.players.find((p) => p.id === myPlayerId);
  const isMyTurn = publicGameState.currentTurn === myPlayerId && publicGameState.state === 'IN_PROGRESS';
  const seatedPlayers = getSeatingArrangement(publicGameState.players, myPlayerId);
  const winnerName = publicGameState.winner || publicGameState.players.find((p) => p.isAlive)?.name;
  const hostName = currentRoom?.players?.find((p) => p.id === currentRoom.host)?.name;

  return (
    <div className={styles.vttLayout}>
      <div className={styles.tableArea}>
        <div className={styles.tableFelt}></div>

        {/* Cemitério Público */}
        {publicGameState.publicDeadCards && publicGameState.publicDeadCards.length > 0 && (
          <div className={styles.publicGraveyard}>
            <h5>☠️ Cartas Eliminadas</h5>
            <div className={styles.graveyardCards}>
              {publicGameState.publicDeadCards.map((carta, idx) => (
                <div key={idx} className={styles.deadCard}>
                  <CardImage cardName={carta} className={styles.cardThumb} width={60} height={84} />
                  <span>{carta}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Modais de fase da máquina de estados */}
        {publicGameState.state === 'WAITING_FOR_REACTIONS' && reactionRequest && (
          <ReactionModal
            reactionRequest={reactionRequest}
            myPlayerId={myPlayerId}
            isAlive={Boolean(myPlayer?.isAlive)}
            hasReacted={hasReacted}
            onAllow={onAllowAction}
            onBlock={onBlockAction}
            onChallenge={onChallengeAction}
          />
        )}

        {publicGameState.state === 'WAITING_FOR_REVEAL' && revealRequest && (
          <RevealModal
            revealRequest={revealRequest}
            myPlayerId={myPlayerId}
            privateHand={privateHand}
            onReveal={onRevealInfluence}
          />
        )}

        {pendingCoup && (
          <CoupModal onConfirmCoup={onConfirmCoup} onCancel={onCancelCoup} />
        )}

        {publicGameState.state === 'WAITING_FOR_EXCHANGE' && (
          <ExchangeModal
            key={exchangeData ? exchangeData.join('-') : 'spectator'}
            privateHand={privateHand}
            exchangeData={exchangeData}
            onConfirmExchange={onResolveExchange}
          />
        )}

        {publicGameState.state === 'FINISHED' && (
          <GameOverModal
            winnerName={winnerName}
            isHost={currentRoom?.host === myPlayerId}
            hostName={hostName}
            onPlayAgain={onPlayAgain}
            onExit={() => window.location.reload()}
          />
        )}

        {/* Renderização geométrica dos assentos */}
        {seatedPlayers.map((p, index, array) => {
          const total = array.length;
          const angle = Math.PI / 2 + index * ((2 * Math.PI) / total);
          const radius = 30;
          const topPos = 50 + radius * Math.sin(angle);
          const leftPos = 50 + radius * Math.cos(angle);
          const canTarget = isMyTurn && p.isAlive && p.id !== myPlayerId;

          return (
            <div
              key={p.id}
              className={`${styles.playerSeat} ${p.id === selectedTargetId ? styles.selectedTarget : ''} ${!p.isAlive ? styles.deadPlayer : ''}`}
              style={{ top: `${topPos}%`, left: `${leftPos}%` }}
              onClick={() => {
                if (canTarget) onSelectTarget(p.id);
              }}
            >
              {index === 0 && (
                <div className={styles.myFloatingCards}>
                  {privateHand.map((carta, i) => (
                    <div key={i} className={styles.playingCard}>
                      <CardImage cardName={carta} className={styles.cardThumb} />
                      <span>{carta}</span>
                    </div>
                  ))}
                </div>
              )}

              <div
                className={styles.seatInfo}
                style={{ cursor: canTarget ? 'crosshair' : 'default' }}
              >
                <strong>{p.name}</strong> {p.id === myPlayerId && '(Você)'}
                <br />🪙 {p.coins} | 🎴 {p.influenceCount}
                {publicGameState.currentTurn === p.id && (
                  <div className={styles.turnIndicator}>⬅️ Turno</div>
                )}
              </div>

              {index === 0 && publicGameState.currentTurn === myPlayerId && (
                <div className={styles.myFloatingButtons}>
                  {myPlayer && myPlayer.coins >= 10 ? (
                    <button
                      className={styles.startBtn}
                      style={{ margin: 0, width: '100%' }}
                      onClick={() => onSendAction('GOLPE_DE_ESTADO')}
                    >
                      💥 GOLPE DE ESTADO OBRIGATÓRIO (-7)
                    </button>
                  ) : (
                    <div className={styles.actionRowsContainer}>
                      <div className={styles.actionRow}>
                        <button data-cy="action-renda" onClick={() => onSendAction('RENDA')}>Renda</button>
                        <button data-cy="action-ajuda" onClick={() => onSendAction('AJUDA_EXTERNA')}>Ajuda</button>
                        <button data-cy="action-golpe" onClick={() => onSendAction('GOLPE_DE_ESTADO')}>Golpe</button>
                      </div>

                      <div className={styles.actionRow}>
                        <button data-cy="action-taxa" className={styles.dukeBtn} onClick={() => onSendAction('TAXA')}>
                          Taxa
                        </button>
                        <button data-cy="action-assassinar" className={styles.assassinBtn} onClick={() => onSendAction('ASSASSINAR')}>
                          Assassinar
                        </button>
                        <button data-cy="action-roubar" className={styles.capitaoBtn} onClick={() => onSendAction('ROUBAR')}>
                          Roubar
                        </button>
                        <button data-cy="action-trocar" className={styles.embaixadorBtn} onClick={() => onSendAction('TROCAR')}>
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

      <ChatSidebar chatLogs={chatLogs} />
    </div>
  );
}
