export const INFLUENCES = ['Duque', 'Assassino', 'Capitao', 'Embaixador', 'Condessa'];

export const CARD_METADATA = {
  Duque: {
    label: 'Duque',
    image: '/images/duque.jpg',
    blockBtnStyle: 'startBtn',
  },
  Assassino: {
    label: 'Assassino',
    image: '/images/assassino.jpg',
    blockBtnStyle: 'assassinBtn',
  },
  Capitao: {
    label: 'Capitão',
    image: '/images/capitao.jpg',
    blockBtnStyle: 'capitaoBtn',
  },
  Embaixador: {
    label: 'Embaixador',
    image: '/images/embaixador.jpg',
    blockBtnStyle: 'embaixadorBtn',
  },
  Condessa: {
    label: 'Condessa',
    image: '/images/condessa.jpg',
    blockBtnStyle: 'condessaBtn',
  },
};

export function getCardImage(cardName) {
  return CARD_METADATA[cardName]?.image || '/images/default.png';
}

export function getCardLabel(cardName) {
  return CARD_METADATA[cardName]?.label || cardName;
}
