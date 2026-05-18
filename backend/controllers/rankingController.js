const rankingService = require('../services/rankingService');

async function handleGetRanking(req, res) {
    try {
        const topPlayers = await rankingService.getTopPlayers(5); // Busca o Top 5
        return res.status(200).json({ success: true, ranking: topPlayers });
    } catch (error) {
        return res.status(500).json({ success: false, message: 'Erro ao buscar o ranking.' });
    }
}

module.exports = { handleGetRanking };