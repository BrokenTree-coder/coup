const crypto = require('crypto');

const MIN_SECRET_BYTES = 32;
const DEFAULT_TTL_SECONDS = 3600; // 1 hora (equivalente a time.Hour no exemplo em Go)
const ALLOWED_ROLES = new Set(['user', 'admin']);

class JwtError extends Error {
    constructor(message, code = 'INVALID_TOKEN') {
        super(message);
        this.name = 'JwtError';
        this.code = code;
    }
}

function getJwtSecret() {
    const secret = process.env.JWT_SECRET;
    if (typeof secret !== 'string' || Buffer.byteLength(secret, 'utf8') < MIN_SECRET_BYTES) {
        throw new Error(`JWT_SECRET deve estar definido e conter pelo menos ${MIN_SECRET_BYTES} bytes.`);
    }
    return Buffer.from(secret, 'utf8');
}

function assertJwtSecretConfigured() {
    getJwtSecret();
}

function base64UrlEncode(input) {
    const buf = Buffer.isBuffer(input) ? input : Buffer.from(input, 'utf8');
    return buf.toString('base64url');
}

function base64UrlDecodeJson(segment) {
    try {
        const json = Buffer.from(segment, 'base64url').toString('utf8');
        const parsed = JSON.parse(json);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
            throw new Error('Segmento não é um objeto JSON.');
        }
        return parsed;
    } catch {
        throw new JwtError('Token malformado.', 'MALFORMED_TOKEN');
    }
}

function signToken({ sub, role }, options = {}) {
    if (typeof sub !== 'string' || !sub.trim()) {
        throw new JwtError('Claim "sub" inválida.', 'INVALID_CLAIMS');
    }
    if (!ALLOWED_ROLES.has(role)) {
        throw new JwtError('Claim "role" inválida.', 'INVALID_CLAIMS');
    }

    const secret = getJwtSecret();
    const envTtl = Number.parseInt(process.env.JWT_EXPIRES_IN_SECONDS || '', 10);
    const ttlSeconds = Number.isInteger(options.expiresInSeconds) && options.expiresInSeconds > 0
        ? options.expiresInSeconds
        : (Number.isInteger(envTtl) && envTtl > 0 ? envTtl : DEFAULT_TTL_SECONDS);

    const now = Math.floor(Date.now() / 1000);
    const header = { alg: 'HS256', typ: 'JWT' };
    const payload = {
        sub: sub.trim(),
        role,
        iat: now,
        exp: now + ttlSeconds
    };

    const encodedHeader = base64UrlEncode(JSON.stringify(header));
    const encodedPayload = base64UrlEncode(JSON.stringify(payload));
    const signingInput = `${encodedHeader}.${encodedPayload}`;

    const signature = crypto
        .createHmac('sha256', secret)
        .update(signingInput)
        .digest('base64url');

    return `${signingInput}.${signature}`;
}

function verifyToken(tokenString) {
    if (typeof tokenString !== 'string' || !tokenString.trim()) {
        throw new JwtError('Token ausente ou inválido.', 'MISSING_TOKEN');
    }

    const parts = tokenString.split('.');
    if (parts.length !== 3 || parts.some((p) => !p)) {
        throw new JwtError('Token malformado.', 'MALFORMED_TOKEN');
    }

    const [encodedHeader, encodedPayload, encodedSignature] = parts;
    const header = base64UrlDecodeJson(encodedHeader);

    // Restrição estrita de algoritmo (equivalente a jwt.WithValidMethods([]string{"HS256"}))
    if (header.alg !== 'HS256') {
        throw new JwtError('Algoritmo JWT não permitido.', 'INVALID_ALGORITHM');
    }

    const secret = getJwtSecret();
    const signingInput = `${encodedHeader}.${encodedPayload}`;
    const expectedSig = crypto
        .createHmac('sha256', secret)
        .update(signingInput)
        .digest();

    let providedSig;
    try {
        providedSig = Buffer.from(encodedSignature, 'base64url');
    } catch {
        throw new JwtError('Assinatura JWT inválida.', 'INVALID_SIGNATURE');
    }

    if (
        providedSig.length !== expectedSig.length ||
        !crypto.timingSafeEqual(providedSig, expectedSig)
    ) {
        throw new JwtError('Assinatura JWT inválida.', 'INVALID_SIGNATURE');
    }

    const claims = base64UrlDecodeJson(encodedPayload);

    // Expiração obrigatória (equivalente a jwt.WithExpirationRequired())
    if (typeof claims.exp !== 'number' || !Number.isFinite(claims.exp)) {
        throw new JwtError('Token sem data de expiração (exp).', 'MISSING_EXP');
    }

    const now = Math.floor(Date.now() / 1000);
    if (now >= claims.exp) {
        throw new JwtError('Token expirado.', 'TOKEN_EXPIRED');
    }

    // Validação rigorosa de sub e role
    if (
        typeof claims.sub !== 'string' ||
        claims.sub.trim() === '' ||
        typeof claims.role !== 'string' ||
        !ALLOWED_ROLES.has(claims.role)
    ) {
        throw new JwtError('Claims do token inválidas.', 'INVALID_CLAIMS');
    }

    return {
        sub: claims.sub.trim(),
        role: claims.role,
        iat: claims.iat,
        exp: claims.exp
    };
}

module.exports = {
    ALLOWED_ROLES,
    MIN_SECRET_BYTES,
    JwtError,
    assertJwtSecretConfigured,
    signToken,
    verifyToken
};
