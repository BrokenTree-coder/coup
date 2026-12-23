'use strict';

const { describe, test } = require('node:test');
const assert = require('node:assert/strict');
const { generateDeck, fisherYatesShuffle } = require('../../game/deck');

function countCards(deck) {
    return deck.reduce((acc, card) => {
        acc[card] = (acc[card] || 0) + 1;
        return acc;
    }, {});
}

describe('Deck (generateDeck & fisherYatesShuffle)', () => {
    test('gera 15 cartas (3 cópias de cada influência) para 2 a 6 jogadores', () => {
        for (const playerCount of [2, 4, 6]) {
            const deck = generateDeck(playerCount);
            assert.equal(deck.length, 15);
            assert.deepEqual(countCards(deck), {
                Duque: 3,
                Assassino: 3,
                Capitao: 3,
                Embaixador: 3,
                Condessa: 3
            });
        }
    });

    test('gera 20 cartas (4 cópias) na fronteira de 7 e 8 jogadores', () => {
        for (const playerCount of [7, 8]) {
            const deck = generateDeck(playerCount);
            assert.equal(deck.length, 20);
            assert.deepEqual(countCards(deck), {
                Duque: 4,
                Assassino: 4,
                Capitao: 4,
                Embaixador: 4,
                Condessa: 4
            });
        }
    });

    test('gera 25 cartas (5 cópias) na fronteira de 9 e 10 jogadores', () => {
        for (const playerCount of [9, 10]) {
            const deck = generateDeck(playerCount);
            assert.equal(deck.length, 25);
            assert.deepEqual(countCards(deck), {
                Duque: 5,
                Assassino: 5,
                Capitao: 5,
                Embaixador: 5,
                Condessa: 5
            });
        }
    });

    test('usa 6 jogadores como padrão quando playerCount não é informado', () => {
        const deck = generateDeck();
        assert.equal(deck.length, 15);
    });

    test('fisherYatesShuffle preserva todos os elementos sem mutar o array original', () => {
        const original = ['Duque', 'Assassino', 'Capitao', 'Embaixador', 'Condessa'];
        const snapshot = [...original];

        const shuffled = fisherYatesShuffle(original);

        assert.deepEqual(original, snapshot);
        assert.notEqual(shuffled, original);
        assert.deepEqual([...shuffled].sort(), [...original].sort());
    });
});
