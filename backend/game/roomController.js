// game/roomController.js — Ponto de composição padrão da fachada do motor de jogo
const rankingService = require('../services/rankingService');
const { createGameFacade } = require('./GameFacade');
const { RankingObserver } = require('./events/RankingObserver');

const defaultGameFacade = createGameFacade({
    observers: [new RankingObserver(rankingService)]
});

module.exports = defaultGameFacade;
module.exports.createGameFacade = createGameFacade;
