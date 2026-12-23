"use client";

import styles from '@/app/Home.module.scss';

export default function WaitingRoom({ currentRoom, myPlayerId, onStartGame }) {
  return (
    <div className={styles.step}>
      <h2>
        Sala: <span data-cy="waiting-room-code" className={styles.highlight}>{currentRoom.id}</span>
      </h2>
      <p>Aguardando o Host iniciar a partida...</p>
      <ul data-cy="waiting-players-list" className={styles.playerList}>
        {currentRoom.players.map((p) => (
          <li key={p.id}>
            {p.name} {p.id === currentRoom.host ? '(Host)' : ''}
          </li>
        ))}
      </ul>
      {currentRoom.host === myPlayerId && (
        <button data-cy="btn-start-game" className={styles.startBtn} onClick={onStartGame}>
          Iniciar Partida
        </button>
      )}
    </div>
  );
}
