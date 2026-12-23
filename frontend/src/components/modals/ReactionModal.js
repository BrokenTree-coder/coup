"use client";

import styles from '@/app/Home.module.scss';
import { CARD_METADATA, getCardLabel } from '@/config/cards';

export default function ReactionModal({
  reactionRequest,
  myPlayerId,
  isAlive,
  hasReacted,
  onAllow,
  onBlock,
  onChallenge,
}) {
  const { pendingAction, actionDetails, message } = reactionRequest;
  const isBlock = pendingAction.type === 'BLOCK';

  // OCP: regras de bloqueio guiadas pelos metadados vindos da ActionStrategy do servidor
  const blockScope = actionDetails?.blockScope || 'NONE';
  const blockOptions = actionDetails?.canBeBlockedBy || [];
  const canIBlock =
    !isBlock &&
    blockOptions.length > 0 &&
    (blockScope === 'ANYONE' || (blockScope === 'TARGET' && pendingAction.targetId === myPlayerId));

  return (
    <div className={styles.centerStage}>
      <h4>⚠️ {isBlock ? 'Bloqueio Declarado' : 'Ação Declarada'}</h4>
      <p>{message}</p>

      {!isAlive ? (
        <p className={styles.waitingText}>👁️ Você foi eliminado. Assistindo como espectador...</p>
      ) : (
        <>
          {!isBlock && pendingAction.sourceId !== myPlayerId && !hasReacted && (
            <div className={styles.reactionButtons}>
              <button data-cy="btn-allow" className={styles.primaryBtn} onClick={onAllow}>
                Permitir
              </button>

              {canIBlock &&
                blockOptions.map((influence) => {
                  const styleKey = CARD_METADATA[influence]?.blockBtnStyle || 'startBtn';
                  return (
                    <button
                      key={influence}
                      className={styles[styleKey] || styles.startBtn}
                      onClick={() => onBlock(influence)}
                    >
                      Bloquear ({getCardLabel(influence)})
                    </button>
                  );
                })}

              {actionDetails?.canBeChallenged && (
                <button data-cy="btn-challenge" className={styles.startBtn} onClick={onChallenge}>
                  Contestar
                </button>
              )}
            </div>
          )}

          {isBlock && pendingAction.targetId === myPlayerId && !hasReacted && (
            <div className={styles.reactionButtons}>
              <button className={styles.primaryBtn} onClick={onAllow}>
                Aceitar Bloqueio
              </button>
              <button className={styles.startBtn} onClick={onChallenge}>
                Contestar
              </button>
            </div>
          )}

          {hasReacted && <p className={styles.waitingText}>Aguardando os outros...</p>}

          {isBlock && pendingAction.targetId !== myPlayerId && (
            <p className={styles.waitingText}>Aguardando o jogador bloqueado decidir...</p>
          )}

          {!isBlock && pendingAction.sourceId === myPlayerId && (
            <p className={styles.waitingText}>Aguardando a mesa decidir...</p>
          )}
        </>
      )}
    </div>
  );
}
