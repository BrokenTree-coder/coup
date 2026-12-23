const { verifyToken } = require('../utils/jwt');

function authMiddleware(req, res, next) {
    const authHeader = req.headers.authorization;

    if (typeof authHeader !== 'string' || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({
            success: false,
            message: 'Token ausente ou inválido.'
        });
    }

    const tokenString = authHeader.slice('Bearer '.length).trim();

    try {
        const claims = verifyToken(tokenString);
        req.user = {
            login: claims.sub,
            role: claims.role
        };
        return next();
    } catch (error) {
        return res.status(401).json({
            success: false,
            message: 'Token inválido ou expirado.'
        });
    }
}

module.exports = authMiddleware;
