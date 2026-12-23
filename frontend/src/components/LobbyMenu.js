"use client";

import styles from '@/app/Home.module.scss';

export default function LobbyMenu({
  user,
  onCreateRoom,
  onGoToJoin,
  onOpenRanking,
  onLogout,
}) {
  return (
    <div className={styles.step}>
      <h2>
        Bem-vindo, {user.login}.
        {user.role === 'admin' && <span className={styles.roleBadge}>ADMIN</span>}
      </h2>
      <p>O que deseja fazer?</p>

      <div className={styles.buttonGroup}>
        <button data-cy="btn-create-room" className={styles.primaryBtn} onClick={onCreateRoom}>
          Criar Nova Sala
        </button>

        <button data-cy="btn-join-room" className={styles.secondaryBtn} onClick={onGoToJoin}>
          Entrar em uma Sala
        </button>

        <button
          data-cy="btn-open-ranking"
          className={styles.secondaryBtn}
          style={{ borderColor: '#ffd700', color: '#ffd700' }}
          onClick={onOpenRanking}
        >
          🏆 Ver Hall da Fama
        </button>
      </div>

      <button data-cy="btn-logout" className={styles.backBtn} onClick={onLogout}>
        ← Sair da Conta
      </button>
    </div>
  );
}
