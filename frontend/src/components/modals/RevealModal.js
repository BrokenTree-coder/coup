"use client";

import styles from '@/app/Home.module.scss';
import CardImage from '@/components/CardImage';

export default function RevealModal({ revealRequest, myPlayerId, privateHand, onReveal }) {
  return (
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
                onClick={() => onReveal(carta)}
              >
                <CardImage cardName={carta} className={styles.cardThumb} />
                <span>{carta}</span>
              </button>
            ))}
          </div>
        </>
      ) : (
        <p className={styles.waitingText}>Aguardando o jogador descartar a carta...</p>
      )}
    </div>
  );
}
