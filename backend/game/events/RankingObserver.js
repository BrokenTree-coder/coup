/**
 * Observador concreto (Observer + DIP) que persiste vitórias no ranking
 * sem acoplar o motor de jogo ao MongoDB/Mongoose.
 */
class RankingObserver {
    constructor(rankingService) {
        this.rankingService = rankingService;
    }

    onGameFinished({ winner }) {
        if (!winner || !this.rankingService) return;
        Promise.resolve(this.rankingService.saveVictory(winner)).catch((err) => {
            console.error(`[RankingObserver] Falha ao registrar vitória de ${winner}:`, err);
        });
    }
}

module.exports = { RankingObserver };
