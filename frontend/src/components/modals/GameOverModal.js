"use client";

import styles from '@/app/Home.module.scss';

export default function GameOverModal({
  winnerName,
  isHost,
  hostName,
  onPlayAgain,
  onExit,
}) {
  return (
    <div
      className={styles.centerStage}
      style={{ zIndex: 100, border: '2px solid #ffd700', padding: '40px' }}
    >
      <h2>🏆 FIM DE JOGO!</h2>
      <p>O grande sobrevivente e vencedor é:</p>
      <h1 className={styles.highlight} style={{ fontSize: '3rem', margin: '20px 0' }}>
        {winnerName}
      </h1>

      {isHost ? (
        <>
          <button
            className={styles.primaryBtn}
            style={{ marginTop: '20px', fontSize: '1.2rem', padding: '15px 30px' }}
            onClick={onPlayAgain}
          >
            🔄 Jogar Novamente
          </button>
          <p style={{ fontSize: '0.8rem', color: '#888', marginTop: '10px' }}>
            A sala será encerrada em 30 segundos se você não reiniciar.
          </p>
        </>
      ) : (
        <p className={styles.waitingText} style={{ marginTop: '20px' }}>
          Aguardando o Host ({hostName}) iniciar uma nova partida...
        </p>
      )}

      <button
        className={styles.backBtn}
        style={{ display: 'block', margin: '20px auto 0 auto' }}
        onClick={onExit}
      >
        Sair do Jogo
      </button>
    </div>
  );
}
