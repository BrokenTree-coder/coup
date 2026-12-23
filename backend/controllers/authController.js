const authService = require('../services/authService');

async function handleRegister(req, res) {
    try {
        const { login, password } = req.validatedCredentials;
        const result = await authService.register(login, password);
        return res.status(201).json({
            success: true,
            user: result.user,
            token: result.token
        });
    } catch (error) {
        if (error instanceof authService.AuthServiceError) {
            return res.status(error.statusCode).json({
                success: false,
                message: error.message
            });
        }
        // Proteção contra corrida de índice único do MongoDB
        if (error && error.code === 11000) {
            return res.status(409).json({
                success: false,
                message: 'Este login já está em uso.'
            });
        }
        console.error('[Auth] Erro no cadastro:', error);
        return res.status(500).json({
            success: false,
            message: 'Erro ao criar conta.'
        });
    }
}

async function handleLogin(req, res) {
    try {
        const { login, password } = req.validatedCredentials;
        const result = await authService.login(login, password);
        return res.status(200).json({
            success: true,
            user: result.user,
            token: result.token
        });
    } catch (error) {
        if (error instanceof authService.AuthServiceError) {
            return res.status(error.statusCode).json({
                success: false,
                message: error.message
            });
        }
        console.error('[Auth] Erro no login:', error);
        return res.status(500).json({
            success: false,
            message: 'Erro ao autenticar usuário.'
        });
    }
}

function handleMe(req, res) {
    return res.status(200).json({
        success: true,
        user: req.user
    });
}

module.exports = {
    handleRegister,
    handleLogin,
    handleMe
};
