const LOGIN_REGEX = /^[a-zA-Z0-9_-]{3,30}$/;

function validateRegisterBody(req, res, next) {
    const { login, password } = req.body || {};

    if (typeof login !== 'string' || typeof password !== 'string') {
        return res.status(400).json({
            success: false,
            message: 'Os campos "login" e "password" são obrigatórios.'
        });
    }

    const trimmedLogin = login.trim();
    if (!LOGIN_REGEX.test(trimmedLogin)) {
        return res.status(400).json({
            success: false,
            message: 'O login deve ter de 3 a 30 caracteres (letras, números, "_" ou "-").'
        });
    }

    if (password.length < 6 || password.length > 128) {
        return res.status(400).json({
            success: false,
            message: 'A senha deve ter entre 6 e 128 caracteres.'
        });
    }

    req.validatedCredentials = { login: trimmedLogin, password };
    return next();
}

function validateLoginBody(req, res, next) {
    const { login, password } = req.body || {};

    if (typeof login !== 'string' || typeof password !== 'string') {
        return res.status(400).json({
            success: false,
            message: 'Os campos "login" e "password" são obrigatórios.'
        });
    }

    const trimmedLogin = login.trim();
    if (!trimmedLogin || !password) {
        return res.status(400).json({
            success: false,
            message: 'Informe login e senha válidos.'
        });
    }

    req.validatedCredentials = { login: trimmedLogin, password };
    return next();
}

module.exports = {
    validateRegisterBody,
    validateLoginBody
};
