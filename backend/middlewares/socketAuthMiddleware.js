const { verifyToken } = require('../utils/jwt');

function extractSocketToken(socket) {
    const authToken = socket.handshake?.auth?.token;
    if (typeof authToken === 'string' && authToken.trim()) {
        return authToken.trim();
    }

    const header = socket.handshake?.headers?.authorization;
    if (typeof header === 'string' && header.startsWith('Bearer ')) {
        return header.slice('Bearer '.length).trim();
    }

    return null;
}

function socketAuthMiddleware(socket, next) {
    const token = extractSocketToken(socket);
    if (!token) {
        return next(new Error('UNAUTHORIZED'));
    }

    try {
        const claims = verifyToken(token);
        socket.user = {
            login: claims.sub,
            role: claims.role
        };
        return next();
    } catch {
        return next(new Error('UNAUTHORIZED'));
    }
}

module.exports = socketAuthMiddleware;
