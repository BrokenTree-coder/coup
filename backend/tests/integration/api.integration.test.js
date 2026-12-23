'use strict';

const { describe, test, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const http = require('http');
const { createApp } = require('../../app');
const { createAuthService } = require('../../services/authService');
const { createRankingService } = require('../../services/rankingService');
const { createInMemoryUserAdapter } = require('../../adapters/inMemory/inMemoryUserAdapter');
const { createInMemoryRankingAdapter } = require('../../adapters/inMemory/inMemoryRankingAdapter');
const { RoomStore } = require('../../game/store/RoomStore');

describe('Integração HTTP REST (Express + Auth JWT + RBAC + InMemory Adapters)', () => {
    let server;
    let baseUrl;
    let dbReadyState;
    let rankingAdapter;
    let authService;
    let savedSecret;
    let savedAdminLogin;
    let savedAdminPass;

    beforeEach(async () => {
        savedSecret = process.env.JWT_SECRET;
        savedAdminLogin = process.env.ADMIN_LOGIN;
        savedAdminPass = process.env.ADMIN_PASSWORD;

        process.env.JWT_SECRET = 'integration-test-jwt-secret-key-32-bytes-ok';
        process.env.ADMIN_LOGIN = 'maria_admin';
        process.env.ADMIN_PASSWORD = 'AdminPassword123';

        dbReadyState = 1;
        const userAdapter = createInMemoryUserAdapter();
        rankingAdapter = createInMemoryRankingAdapter();
        authService = createAuthService({ userRepository: userAdapter });
        const rankingService = createRankingService({ rankingRepository: rankingAdapter });
        await authService.seedAdminIfConfigured();

        const app = createApp({
            authService,
            rankingService,
            roomStore: new RoomStore(),
            getDbReadyState: () => dbReadyState
        });

        server = http.createServer(app);
        await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
        baseUrl = `http://127.0.0.1:${server.address().port}`;
    });

    afterEach(async () => {
        await new Promise((resolve) => server.close(resolve));
        if (savedSecret === undefined) delete process.env.JWT_SECRET;
        else process.env.JWT_SECRET = savedSecret;
        if (savedAdminLogin === undefined) delete process.env.ADMIN_LOGIN;
        else process.env.ADMIN_LOGIN = savedAdminLogin;
        if (savedAdminPass === undefined) delete process.env.ADMIN_PASSWORD;
        else process.env.ADMIN_PASSWORD = savedAdminPass;
    });

    async function registerAndGetToken(login, password = 'password123', extra = {}) {
        const res = await fetch(`${baseUrl}/api/auth/register`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ login, password, ...extra })
        });
        return { status: res.status, body: await res.json() };
    }

    async function loginAndGetToken(login, password) {
        const res = await fetch(`${baseUrl}/api/auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ login, password })
        });
        return { status: res.status, body: await res.json() };
    }

    test('health endpoints reportam liveness (200), readiness (200/503) e headers de segurança', async () => {
        const health = await fetch(`${baseUrl}/api/health`);
        assert.equal(health.status, 200);
        assert.equal(health.headers.get('x-powered-by'), null);
        assert.equal(health.headers.get('x-content-type-options'), 'nosniff');
        assert.equal(health.headers.get('x-frame-options'), 'DENY');

        const readyOk = await fetch(`${baseUrl}/api/health/ready`);
        assert.equal(readyOk.status, 200);

        dbReadyState = 0;
        const readyDown = await fetch(`${baseUrl}/api/health/ready`);
        assert.equal(readyDown.status, 503);
    });

    test('cadastro bloqueia escalonamento para admin, rejeita duplicados (409) e valida /me', async () => {
        const reg = await registerAndGetToken('joao', 'senha123', { role: 'admin' });
        assert.equal(reg.status, 201);
        assert.equal(reg.body.user.role, 'user');

        const dup = await registerAndGetToken('joao', 'senha123');
        assert.equal(dup.status, 409);

        const meNoAuth = await fetch(`${baseUrl}/api/auth/me`);
        assert.equal(meNoAuth.status, 401);

        const meOk = await fetch(`${baseUrl}/api/auth/me`, {
            headers: { Authorization: `Bearer ${reg.body.token}` }
        });
        assert.equal(meOk.status, 200);
        assert.equal((await meOk.json()).user.login, 'joao');
    });

    test('login retorna 401 para credenciais erradas e 400 para JSON malformado', async () => {
        const wrong = await loginAndGetToken('maria_admin', 'errada');
        assert.equal(wrong.status, 401);

        const badJson = await fetch(`${baseUrl}/api/auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: '{'
        });
        assert.equal(badJson.status, 400);

        const notFound = await fetch(`${baseUrl}/api/rota-inexistente`);
        assert.equal(notFound.status, 404);
    });

    test('RBAC no CRUD de ranking: 401 sem token, 403 para user em mutações e CRUD completo para admin', async () => {
        const { body: userAuth } = await registerAndGetToken('jogador1');
        const { body: adminAuth } = await loginAndGetToken('maria_admin', 'AdminPassword123');

        // Sem token -> 401
        assert.equal((await fetch(`${baseUrl}/api/ranking`)).status, 401);

        // User comum -> GET permitido (200), mutações negadas (403)
        assert.equal(
            (await fetch(`${baseUrl}/api/ranking`, { headers: { Authorization: `Bearer ${userAuth.token}` } })).status,
            200
        );
        assert.equal(
            (await fetch(`${baseUrl}/api/ranking`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userAuth.token}` },
                body: JSON.stringify({ name: 'jogador1', victories: 5 })
            })).status,
            403
        );
        assert.equal(
            (await fetch(`${baseUrl}/api/ranking`, {
                method: 'DELETE',
                headers: { Authorization: `Bearer ${userAuth.token}` }
            })).status,
            403
        );

        // Admin -> POST 201, conflito 409, PUT 200, PATCH 200, GET 200/404, DELETE 204/404
        const createRes = await fetch(`${baseUrl}/api/ranking`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminAuth.token}` },
            body: JSON.stringify({ name: 'jogador1', victories: 2 })
        });
        assert.equal(createRes.status, 201);

        const conflictRes = await fetch(`${baseUrl}/api/ranking`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminAuth.token}` },
            body: JSON.stringify({ name: 'jogador1', victories: 3 })
        });
        assert.equal(conflictRes.status, 409);

        const putRes = await fetch(`${baseUrl}/api/ranking/jogador1`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminAuth.token}` },
            body: JSON.stringify({ victories: 8 })
        });
        assert.equal(putRes.status, 200);
        assert.equal((await putRes.json()).player.victories, 8);

        const patchRes = await fetch(`${baseUrl}/api/ranking/jogador1`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminAuth.token}` },
            body: JSON.stringify({ victories: 11 })
        });
        assert.equal(patchRes.status, 200);
        assert.equal((await patchRes.json()).player.victories, 11);

        const getOne = await fetch(`${baseUrl}/api/ranking/jogador1`, {
            headers: { Authorization: `Bearer ${userAuth.token}` }
        });
        assert.equal(getOne.status, 200);
        assert.equal((await getOne.json()).player.victories, 11);

        const getMissing = await fetch(`${baseUrl}/api/ranking/ninguem`, {
            headers: { Authorization: `Bearer ${userAuth.token}` }
        });
        assert.equal(getMissing.status, 404);

        const delOne = await fetch(`${baseUrl}/api/ranking/jogador1`, {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${adminAuth.token}` }
        });
        assert.equal(delOne.status, 204);

        const delAgain = await fetch(`${baseUrl}/api/ranking/jogador1`, {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${adminAuth.token}` }
        });
        assert.equal(delAgain.status, 404);

        const delAll = await fetch(`${baseUrl}/api/ranking`, {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${adminAuth.token}` }
        });
        assert.equal(delAll.status, 204);
    });

    test('propaga erro 500 real quando o adaptador de banco falha (não mascara como 200 [])', async () => {
        const { body: userAuth } = await registerAndGetToken('tester_db_err');

        // Força falha no repositório em memória (simulando queda do MongoDB)
        rankingAdapter.fetchTopPlayers = async () => {
            throw new Error('Falha simulada no banco');
        };

        const origErr = console.error;
        console.error = () => {};
        const res = await fetch(`${baseUrl}/api/ranking`, {
            headers: { Authorization: `Bearer ${userAuth.token}` }
        });
        console.error = origErr;

        assert.equal(res.status, 500);
    });
});
