const defaultRankingRepository = require('../repositories/rankingRepository');
const { toRankingDto, toRankingListDto } = require('../dtos/rankingDto');

class RankingServiceError extends Error {
    constructor(message, statusCode) {
        super(message);
        this.name = 'RankingServiceError';
        this.statusCode = statusCode;
    }
}

function createRankingService({ rankingRepository = defaultRankingRepository } = {}) {
    async function saveVictory(playerName) {
        if (!playerName) return null;

        try {
            const result = await rankingRepository.upsertVictory(playerName);
            console.log(`[Banco de Dados] Vitória computada para: ${result.name} (Total: ${result.victories})`);
            return toRankingDto(result);
        } catch (error) {
            console.error(`[Erro no Banco] Falha ao salvar a vitória de ${playerName}:`, error);
            throw error;
        }
    }

    async function getTopPlayers(limit = 5) {
        try {
            const docs = await rankingRepository.fetchTopPlayers(limit);
            return toRankingListDto(docs);
        } catch (error) {
            console.error('[Erro no Banco] Falha ao buscar ranking:', error);
            throw error;
        }
    }

    async function getPlayerRanking(playerName) {
        try {
            const doc = await rankingRepository.findByName(playerName);
            return toRankingDto(doc);
        } catch (error) {
            console.error(`[Erro no Banco] Falha ao buscar jogador ${playerName}:`, error);
            throw error;
        }
    }

    async function createPlayerRanking({ name, victories }) {
        try {
            const existing = await rankingRepository.findByName(name);
            if (existing) {
                throw new RankingServiceError('Jogador já existe no ranking.', 409);
            }
            const created = await rankingRepository.createEntry({ name, victories });
            return toRankingDto(created);
        } catch (error) {
            if (error instanceof RankingServiceError) throw error;
            console.error(`[Erro no Banco] Falha ao criar registro de ranking para ${name}:`, error);
            throw error;
        }
    }

    async function updatePlayerRanking(playerName, { victories }) {
        try {
            const updated = await rankingRepository.replaceByName(playerName, { victories });
            return toRankingDto(updated);
        } catch (error) {
            console.error(`[Erro no Banco] Falha ao atualizar ranking de ${playerName}:`, error);
            throw error;
        }
    }

    async function deletePlayerRanking(playerName) {
        try {
            const deleted = await rankingRepository.deleteByName(playerName);
            return Boolean(deleted);
        } catch (error) {
            console.error(`[Erro no Banco] Falha ao remover ${playerName} do ranking:`, error);
            throw error;
        }
    }

    async function resetRanking() {
        try {
            await rankingRepository.deleteAll();
        } catch (error) {
            console.error('[Erro no Banco] Falha ao resetar ranking:', error);
            throw error;
        }
    }

    return {
        RankingServiceError,
        saveVictory,
        getTopPlayers,
        getPlayerRanking,
        createPlayerRanking,
        updatePlayerRanking,
        deletePlayerRanking,
        resetRanking
    };
}

const defaultRankingService = createRankingService();

module.exports = {
    ...defaultRankingService,
    createRankingService
};
