const rankingService = require('../services/rankingService');

async function handleGetRanking(req, res) {
    try {
        const limit = req.rankingLimit ?? 5;
        const topPlayers = await rankingService.getTopPlayers(limit);
        return res.status(200).json({ success: true, ranking: topPlayers });
    } catch (error) {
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
    } catch (error) {
        return res.status(500).json({ success: false, message: 'Erro ao buscar o jogador no ranking.' });
    }
}

module.exports = { handleGetRanking, handleGetPlayerRanking };
