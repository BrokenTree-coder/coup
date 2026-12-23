const DEFAULT_LIMIT = 5;
const MIN_LIMIT = 1;
const MAX_LIMIT = 100;

function isValidVictories(value) {
    return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 1000000;
}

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

function validateCreateRankingBody(req, res, next) {
    const { name, victories } = req.body || {};
    const trimmedName = typeof name === 'string' ? name.trim() : '';

    if (!trimmedName || trimmedName.length > 50) {
        return res.status(400).json({
            success: false,
            message: 'O campo "name" é obrigatório e deve ter entre 1 e 50 caracteres.'
        });
    }

    if (!isValidVictories(victories)) {
        return res.status(400).json({
            success: false,
            message: 'O campo "victories" deve ser um número inteiro maior ou igual a 0.'
        });
    }

    req.validatedRanking = { name: trimmedName, victories };
    return next();
}

function validateUpdateRankingBody(req, res, next) {
    const { victories } = req.body || {};

    if (!isValidVictories(victories)) {
        return res.status(400).json({
            success: false,
            message: 'O campo "victories" é obrigatório e deve ser um inteiro maior ou igual a 0.'
        });
    }

    req.validatedRankingUpdate = { victories };
    return next();
}

function validatePatchRankingBody(req, res, next) {
    const body = req.body;
    if (!body || typeof body !== 'object' || Array.isArray(body) || body.victories === undefined) {
        return res.status(400).json({
            success: false,
            message: 'Informe ao menos o campo "victories" para atualização parcial.'
        });
    }

    if (!isValidVictories(body.victories)) {
        return res.status(400).json({
            success: false,
            message: 'O campo "victories" deve ser um inteiro maior ou igual a 0.'
        });
    }

    req.validatedRankingUpdate = { victories: body.victories };
    return next();
}

module.exports = {
    validateRankingQuery,
    validatePlayerNameParam,
    validateCreateRankingBody,
    validateUpdateRankingBody,
    validatePatchRankingBody
};
