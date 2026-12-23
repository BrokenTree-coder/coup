const express = require('express');
const router = express.Router();
const rankingController = require('../controllers/rankingController');
const authMiddleware = require('../middlewares/authMiddleware');
const adminMiddleware = require('../middlewares/adminMiddleware');
const {
    validateRankingQuery,
    validatePlayerNameParam,
    validateCreateRankingBody,
    validateUpdateRankingBody,
    validatePatchRankingBody
} = require('../validators/rankingValidator');

// Leitura exige autenticação (user ou admin) — seguindo o padrão do tutorial-rest-auth
router.get('/ranking', authMiddleware, validateRankingQuery, rankingController.handleGetRanking);
router.get('/ranking/:name', authMiddleware, validatePlayerNameParam, rankingController.handleGetPlayerRanking);

// Mutação / administração exige autenticação + papel admin (RBAC)
router.post('/ranking', authMiddleware, adminMiddleware, validateCreateRankingBody, rankingController.handleCreateRanking);
router.put('/ranking/:name', authMiddleware, adminMiddleware, validatePlayerNameParam, validateUpdateRankingBody, rankingController.handleUpdateRanking);
router.patch('/ranking/:name', authMiddleware, adminMiddleware, validatePlayerNameParam, validatePatchRankingBody, rankingController.handleUpdateRanking);
router.delete('/ranking/:name', authMiddleware, adminMiddleware, validatePlayerNameParam, rankingController.handleDeletePlayerRanking);
router.delete('/ranking', authMiddleware, adminMiddleware, rankingController.handleResetRanking);

module.exports = router;
