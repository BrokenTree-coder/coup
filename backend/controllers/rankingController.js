const defaultRankingService = require('../services/rankingService');

function createRankingController({ rankingService = defaultRankingService } = {}) {
    async function handleGetRanking(req, res) {
        try {
            const limit = req.rankingLimit ?? 5;
            const topPlayers = await rankingService.getTopPlayers(limit);
            return res.status(200).json({ success: true, ranking: topPlayers });
        } catch {
            return res.status(500).json({ success: false, message: 'Erro ao buscar o ranking.' });
        }
    }

    async function handleGetPlayerRanking(req, res) {
        try {
            const player = await rankingService.getPlayerRanking(req.playerName);
            if (!player) {
                return res.status(404).json({
                    success: false,
                    message: 'Jogador não encontrado no ranking.'
                });
            }

            return res.status(200).json({ success: true, player });
        } catch {
            return res.status(500).json({ success: false, message: 'Erro ao buscar o jogador no ranking.' });
        }
    }

    async function handleCreateRanking(req, res) {
        try {
            const created = await rankingService.createPlayerRanking(req.validatedRanking);
            return res.status(201).json({ success: true, player: created });
        } catch (error) {
            if (error instanceof rankingService.RankingServiceError) {
                return res.status(error.statusCode).json({
                    success: false,
                    message: error.message
                });
            }
            if (error && error.code === 11000) {
                return res.status(409).json({
                    success: false,
                    message: 'Jogador já existe no ranking.'
                });
            }
            return res.status(500).json({ success: false, message: 'Erro ao criar registro no ranking.' });
        }
    }

    async function handleUpdateRanking(req, res) {
        try {
            const updated = await rankingService.updatePlayerRanking(
                req.playerName,
                req.validatedRankingUpdate
            );
            if (!updated) {
                return res.status(404).json({
                    success: false,
                    message: 'Jogador não encontrado no ranking.'
                });
            }

            return res.status(200).json({ success: true, player: updated });
        } catch {
            return res.status(500).json({ success: false, message: 'Erro ao atualizar registro no ranking.' });
        }
    }

    async function handleDeletePlayerRanking(req, res) {
        try {
            const deleted = await rankingService.deletePlayerRanking(req.playerName);
            if (!deleted) {
                return res.status(404).json({
                    success: false,
                    message: 'Jogador não encontrado no ranking.'
                });
            }

            return res.status(204).send();
        } catch {
            return res.status(500).json({ success: false, message: 'Erro ao remover jogador do ranking.' });
        }
    }

    async function handleResetRanking(req, res) {
        try {
            await rankingService.resetRanking();
            return res.status(204).send();
        } catch {
            return res.status(500).json({ success: false, message: 'Erro ao resetar o ranking.' });
        }
    }

    return {
        handleGetRanking,
        handleGetPlayerRanking,
        handleCreateRanking,
        handleUpdateRanking,
        handleDeletePlayerRanking,
        handleResetRanking
    };
}

const defaultRankingController = createRankingController();

module.exports = {
    ...defaultRankingController,
    createRankingController
};
