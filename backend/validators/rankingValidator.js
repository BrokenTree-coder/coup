const DEFAULT_LIMIT = 5;
const MIN_LIMIT = 1;
const MAX_LIMIT = 100;

function validateRankingQuery(req, res, next) {
    const rawLimit = req.query.limit;

    if (rawLimit === undefined || rawLimit === '') {
        req.rankingLimit = DEFAULT_LIMIT;
        return next();
    }

    if (typeof rawLimit !== 'string' || !/^\d+$/.test(rawLimit)) {
        return res.status(400).json({
            success: false,
            message: `O parâmetro "limit" deve ser um inteiro entre ${MIN_LIMIT} e ${MAX_LIMIT}.`
        });
    }

    const parsed = Number.parseInt(rawLimit, 10);
    if (parsed < MIN_LIMIT || parsed > MAX_LIMIT) {
        return res.status(400).json({
            success: false,
            message: `O parâmetro "limit" deve estar entre ${MIN_LIMIT} e ${MAX_LIMIT}.`
        });
    }

    req.rankingLimit = parsed;
    return next();
}

function validatePlayerNameParam(req, res, next) {
    const rawName = req.params.name;
    const trimmed = typeof rawName === 'string' ? rawName.trim() : '';

    if (!trimmed || trimmed.length > 50) {
        return res.status(400).json({
            success: false,
            message: 'Nome do jogador inválido (deve ter entre 1 e 50 caracteres).'
        });
    }

    req.playerName = trimmed;
    return next();
}

module.exports = {
    validateRankingQuery,
    validatePlayerNameParam
};
