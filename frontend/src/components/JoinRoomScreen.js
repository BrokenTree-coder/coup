"use client";

import styles from '@/app/Home.module.scss';

export default function JoinRoomScreen({ roomIdInput, onChangeRoomId, onJoinRoom, onBack }) {
  return (
    <div className={styles.step}>
      <h2>Acessar Sala</h2>
      <input
        type="text"
        data-cy="join-room-input"
        placeholder="Digite o código (Ex: ABC123)"
        value={roomIdInput}
        onChange={(e) => onChangeRoomId(e.target.value.toUpperCase())}
      />
      <button data-cy="join-room-submit" className={styles.primaryBtn} onClick={onJoinRoom}>
        Entrar
      </button>
      <button className={styles.backBtn} onClick={onBack}>
        ← Voltar
      </button>
    </div>
  );
}
