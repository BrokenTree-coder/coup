'use strict';

const { describe, test, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const {
    JwtError,
    assertJwtSecretConfigured,
    signToken,
    verifyToken
} = require('../../utils/jwt');
const { hashPassword, verifyPassword } = require('../../utils/password');

const VALID_SECRET = 'unit-test-jwt-secret-exactly-32b'; // 32 bytes

describe('JWT (HS256 estrito e fail-fast)', () => {
    let savedSecret;
    let savedTtl;

    beforeEach(() => {
        savedSecret = process.env.JWT_SECRET;
        savedTtl = process.env.JWT_EXPIRES_IN_SECONDS;
        process.env.JWT_SECRET = VALID_SECRET;
        delete process.env.JWT_EXPIRES_IN_SECONDS;
    });

    afterEach(() => {
        if (savedSecret === undefined) delete process.env.JWT_SECRET;
        else process.env.JWT_SECRET = savedSecret;
        if (savedTtl === undefined) delete process.env.JWT_EXPIRES_IN_SECONDS;
        else process.env.JWT_EXPIRES_IN_SECONDS = savedTtl;
    });

    test('lança erro quando JWT_SECRET está ausente ou tem 31 bytes (fronteira)', () => {
        delete process.env.JWT_SECRET;
        assert.throws(() => assertJwtSecretConfigured(), /32 bytes/);

        process.env.JWT_SECRET = 'a'.repeat(31);
        assert.throws(() => assertJwtSecretConfigured(), /32 bytes/);
    });

    test('aceita JWT_SECRET com exatamente 32 bytes', () => {
        process.env.JWT_SECRET = 'a'.repeat(32);
        assert.doesNotThrow(() => assertJwtSecretConfigured());
    });

    test('assina e valida token HS256 com claims sub, role e exp', () => {
        const token = signToken({ sub: 'joao', role: 'user' }, { expiresInSeconds: 120 });
        const claims = verifyToken(token);

        assert.equal(claims.sub, 'joao');
        assert.equal(claims.role, 'user');
        assert.equal(claims.exp - claims.iat, 120);
    });

    test('rejeita signToken com sub vazio ou role inválido', () => {
        assert.throws(() => signToken({ sub: '   ', role: 'user' }), JwtError);
        assert.throws(() => signToken({ sub: 'joao', role: 'superadmin' }), JwtError);
    });

    test('rejeita token ausente ou malformado', () => {
        assert.throws(() => verifyToken(''), /ausente/);
        assert.throws(() => verifyToken('apenas.duas'), /malformado/);
        assert.throws(() => verifyToken('!!!.@@@.###'), /malformado/);
    });

    test('rejeita token com algoritmo diferente de HS256 (ex.: alg none)', () => {
        const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
        const payload = Buffer.from(
            JSON.stringify({ sub: 'maria', role: 'admin', exp: Math.floor(Date.now() / 1000) + 600 })
        ).toString('base64url');

        assert.throws(() => verifyToken(`${header}.${payload}.fake`), /Algoritmo/);
    });

    test('rejeita token com assinatura adulterada', () => {
        const token = signToken({ sub: 'joao', role: 'user' });
        const [h, p] = token.split('.');
        assert.throws(() => verifyToken(`${h}.${p}.assinatura_invalida`), /Assinatura/);
    });

    test('rejeita token sem claim exp obrigatória', () => {
        const h = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
        const p = Buffer.from(JSON.stringify({ sub: 'joao', role: 'user' })).toString('base64url');
        const sig = crypto.createHmac('sha256', VALID_SECRET).update(`${h}.${p}`).digest('base64url');

        assert.throws(() => verifyToken(`${h}.${p}.${sig}`), /exp/);
    });

    test('rejeita token expirado', () => {
        const h = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
        const p = Buffer.from(
            JSON.stringify({ sub: 'joao', role: 'user', exp: Math.floor(Date.now() / 1000) - 1 })
        ).toString('base64url');
        const sig = crypto.createHmac('sha256', VALID_SECRET).update(`${h}.${p}`).digest('base64url');

        assert.throws(() => verifyToken(`${h}.${p}.${sig}`), /expirado/);
    });

    test('rejeita token com sub vazio ou role não permitido no payload', () => {
        const h = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
        const p = Buffer.from(
            JSON.stringify({ sub: 'joao', role: 'root', exp: Math.floor(Date.now() / 1000) + 300 })
        ).toString('base64url');
        const sig = crypto.createHmac('sha256', VALID_SECRET).update(`${h}.${p}`).digest('base64url');

        assert.throws(() => verifyToken(`${h}.${p}.${sig}`), /Claims/);
    });
});

describe('Password Hashing (scrypt + salt)', () => {
    test('gera hashes distintos para a mesma senha (salt aleatório) e valida corretamente', async () => {
        const hash1 = await hashPassword('SenhaForte123');
        const hash2 = await hashPassword('SenhaForte123');

        assert.notEqual(hash1, hash2);
        assert.equal(await verifyPassword('SenhaForte123', hash1), true);
        assert.equal(await verifyPassword('SenhaErrada', hash1), false);
    });

    test('retorna false para entradas ou formatos de hash inválidos', async () => {
        assert.equal(await verifyPassword(null, 'salt:hash'), false);
        assert.equal(await verifyPassword('123456', 'sem-dois-pontos'), false);
        assert.equal(await verifyPassword('123456', ':vazio'), false);
        assert.equal(await verifyPassword('123456', 'salt:abcd'), false);
    });
});
