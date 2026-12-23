const express = require('express');
const defaultRankingController = require('../controllers/rankingController');
const authMiddleware = require('../middlewares/authMiddleware');
const adminMiddleware = require('../middlewares/adminMiddleware');
const {
    validateRankingQuery,
    validatePlayerNameParam,
    validateCreateRankingBody,
    validateUpdateRankingBody,
    validatePatchRankingBody
} = require('../validators/rankingValidator');

function createRankingRoutes({ rankingController = defaultRankingController } = {}) {
    const router = express.Router();

    // Leitura exige autenticação (user ou admin)
    router.get('/ranking', authMiddleware, validateRankingQuery, rankingController.handleGetRanking);
    router.get('/ranking/:name', authMiddleware, validatePlayerNameParam, rankingController.handleGetPlayerRanking);

    // Mutação / administração exige autenticação + papel admin (RBAC)
    router.post('/ranking', authMiddleware, adminMiddleware, validateCreateRankingBody, rankingController.handleCreateRanking);
    router.put('/ranking/:name', authMiddleware, adminMiddleware, validatePlayerNameParam, validateUpdateRankingBody, rankingController.handleUpdateRanking);
    router.patch('/ranking/:name', authMiddleware, adminMiddleware, validatePlayerNameParam, validatePatchRankingBody, rankingController.handleUpdateRanking);
    router.delete('/ranking/:name', authMiddleware, adminMiddleware, validatePlayerNameParam, rankingController.handleDeletePlayerRanking);
    router.delete('/ranking', authMiddleware, adminMiddleware, rankingController.handleResetRanking);

    return router;
}

const defaultRouter = createRankingRoutes();
defaultRouter.createRankingRoutes = createRankingRoutes;

module.exports = defaultRouter;
