const rankingRepository = require('../repositories/rankingRepository');

async function saveVictory(playerName) {
    if (!playerName) return;

    try {
        const result = await rankingRepository.upsertVictory(playerName);
        console.log(`[Banco de Dados] Vitória computada para: ${result.name} (Total: ${result.victories})`);
        return result;
    } catch (error) {
        console.error(`[Erro no Banco] Falha ao salvar a vitória de ${playerName}:`, error);
        throw error;
    }
}

async function getTopPlayers(limit = 5) {
    try {
        return await rankingRepository.fetchTopPlayers(limit);
    } catch (error) {
        console.error('[Erro no Banco] Falha ao buscar ranking:', error);
        return [];
    }
}

module.exports = { saveVictory, getTopPlayers };