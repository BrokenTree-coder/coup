"use client";

import styles from '@/app/Home.module.scss';

export default function RankingView({
  rankingList,
  isAdmin,
  onDeletePlayer,
  onResetRanking,
  onBack,
}) {
  return (
    <div className={styles.step}>
      <h2>🏆 Hall da Fama</h2>
      <p>Os maiores golpistas deste servidor</p>

      {rankingList.length === 0 ? (
        <p className={styles.waitingText} style={{ textAlign: 'center' }}>
          Nenhum registro de vitória ainda...
        </p>
      ) : (
        <table data-cy="ranking-table" className={styles.rankingTable}>
          <thead>
            <tr>
              <th>Posição</th>
              <th>Jogador</th>
              <th>Vitórias</th>
              {isAdmin && <th>Ações</th>}
            </tr>
          </thead>
          <tbody>
            {rankingList.map((player, idx) => (
              <tr key={player.name || idx}>
                <td>{idx + 1}º</td>
                <td className={styles.playerNameCell}>{player.name}</td>
                <td className={styles.victoryCell}>{player.victories} 🏆</td>
                {isAdmin && (
                  <td>
                    <button
                      className={styles.deleteRowBtn}
                      onClick={() => onDeletePlayer(player.name)}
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

      {isAdmin && rankingList.length > 0 && (
        <button data-cy="btn-reset-ranking" className={styles.startBtn} onClick={onResetRanking}>
          🧹 Zerar Hall da Fama (Admin)
        </button>
      )}

      <button className={styles.backBtn} style={{ marginTop: '10px' }} onClick={onBack}>
        ← Voltar
      </button>
    </div>
  );
}
