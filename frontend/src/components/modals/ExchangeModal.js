"use client";

import { useState } from 'react';
import styles from '@/app/Home.module.scss';
import CardImage from '@/components/CardImage';

export default function ExchangeModal({ privateHand, exchangeData, onConfirmExchange }) {
  const [selectedIndices, setSelectedIndices] = useState([]);

  if (!exchangeData) {
    return (
      <div className={styles.centerStage}>
        <h4>📜 Troca do Embaixador</h4>
        <p className={styles.waitingText}>Aguardando o Embaixador escolher as cartas...</p>
      </div>
    );
  }

  const allOptions = [...privateHand, ...exchangeData];

  const toggleIndex = (index) => {
    if (selectedIndices.includes(index)) {
      setSelectedIndices((prev) => prev.filter((i) => i !== index));
    } else if (selectedIndices.length < privateHand.length) {
      setSelectedIndices((prev) => [...prev, index]);
    }
  };

  const handleConfirm = () => {
    const keptCards = selectedIndices.map((i) => allOptions[i]);
    const returnedCards = allOptions.filter((_, i) => !selectedIndices.includes(i));
    onConfirmExchange(keptCards, returnedCards);
  };

  return (
    <div className={styles.centerStage}>
      <h4>📜 Troca do Embaixador</h4>
      <p>
        Selecione exatamente <strong>{privateHand.length}</strong> carta(s) para MANTER na sua mão:
      </p>

      <div className={styles.cards} style={{ flexWrap: 'wrap', marginTop: '15px' }}>
        {allOptions.map((carta, index) => {
          const isSelected = selectedIndices.includes(index);

          return (
            <button
              key={index}
              className={styles.playingCard}
              style={{
                cursor: 'pointer',
                borderColor: isSelected ? '#558b2f' : '#555',
                opacity: isSelected ? 1 : 0.5,
                transform: isSelected ? 'translateY(-5px)' : 'none',
                background: isSelected ? '#1a2e12' : '#222',
              }}
              onClick={() => toggleIndex(index)}
            >
              <CardImage cardName={carta} className={styles.cardThumb} />
              <span>{carta}</span>
            </button>
          );
        })}
      </div>

      <button
        className={styles.primaryBtn}
        style={{ marginTop: '20px' }}
        disabled={selectedIndices.length !== privateHand.length}
        onClick={handleConfirm}
      >
        Confirmar Troca
      </button>
    </div>
  );
}
