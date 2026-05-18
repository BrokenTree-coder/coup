// As 5 influências do jogo base
const INFLUENCES = ['Duque', 'Assassino', 'Capitao', 'Embaixador', 'Condessa'];

/**
 * Gera um baralho novo baseado na quantidade de jogadores.
 * @param {number} playerCount - Para definir quantas cópias de cada carta entram.
 * @returns {string[]} Array embaralhado de influências.
 */
function generateDeck(playerCount = 6) {
    const deck = [];
    
    // Define a quantidade de cartas conforme o livro de regras oficial
    let copiesPerCard = 3; // Padrão para até 6 jogadores
    
    if (playerCount >= 9) {
        copiesPerCard = 5; // 9 ou 10 jogadores
    } else if (playerCount >= 7) {
        copiesPerCard = 4; // 7 ou 8 jogadores
    }

    // Popula o array ordenado
    for (const influence of INFLUENCES) {
        for (let i = 0; i < copiesPerCard; i++) {
            deck.push(influence);
        }
    }

    // Retorna o baralho após passar pelo algoritmo de embaralhamento
    return fisherYatesShuffle(deck);
}

/**
 * Algoritmo de Fisher-Yates para embaralhamento não-tendencioso (O(n)).
 */
function fisherYatesShuffle(array) {
    const shuffled = [...array];
    for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled;
}

module.exports = { generateDeck, fisherYatesShuffle };