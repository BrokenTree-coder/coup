"use client";

import styles from '@/app/Home.module.scss';
import { INFLUENCES } from '@/config/cards';
import CardImage from '@/components/CardImage';

export default function CoupModal({ onConfirmCoup, onCancel }) {
  return (
    <div className={styles.centerStage}>
      <h4>💥 Preparando Golpe de Estado</h4>
      <p>Qual carta você acha que o alvo tem?</p>
      <div className={styles.cards} style={{ flexWrap: 'wrap', marginTop: '15px' }}>
        {INFLUENCES.map((carta) => (
          <button
            key={carta}
            className={styles.playingCard}
            style={{ cursor: 'pointer', borderColor: '#ffd700' }}
            onClick={() => onConfirmCoup(carta)}
          >
            <CardImage cardName={carta} className={styles.cardThumb} />
            <span>{carta}</span>
          </button>
        ))}
      </div>
      <button className={styles.backBtn} style={{ marginTop: '20px' }} onClick={onCancel}>
        Cancelar
      </button>
    </div>
  );
}
