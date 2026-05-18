const express = require('express');
const router = express.Router();
const rankingController = require('../controllers/rankingController');

// Define o endpoint de listagem do ranking
router.get('/ranking', rankingController.handleGetRanking);

module.exports = router;