const express = require('express');
const router = express.Router();
const rankingController = require('../controllers/rankingController');
const {
    validateRankingQuery,
    validatePlayerNameParam
} = require('../validators/rankingValidator');

// Lista o ranking (aceita ?limit=1..100, padrão 5)
router.get('/ranking', validateRankingQuery, rankingController.handleGetRanking);

// Consulta um jogador específico no ranking (200 ou 404)
router.get('/ranking/:name', validatePlayerNameParam, rankingController.handleGetPlayerRanking);

module.exports = router;
