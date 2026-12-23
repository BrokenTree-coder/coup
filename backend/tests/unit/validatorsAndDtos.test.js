'use strict';

const { describe, test } = require('node:test');
const assert = require('node:assert/strict');
const { toLobbyRoomDto, toPublicGameStateDto, toPrivateStateDto } = require('../../dtos/roomDto');
const { toRankingDto, toRankingListDto } = require('../../dtos/rankingDto');
const { toUserDto } = require('../../dtos/userDto');
const { validateRegisterBody, validateLoginBody } = require('../../validators/authValidator');
const {
    validateRankingQuery,
    validatePlayerNameParam,
    validateCreateRankingBody,
    validateUpdateRankingBody,
    validatePatchRankingBody
} = require('../../validators/rankingValidator');

function runMiddleware(middleware, req) {
    let statusCode = null;
    let jsonBody = null;
    let nextCalled = false;

    const res = {
        status(code) {
            statusCode = code;
            return this;
        },
        json(body) {
            jsonBody = body;
            return this;
        }
    };

    middleware(req, res, () => {
        nextCalled = true;
    });

    return { statusCode, jsonBody, nextCalled };
}

describe('DTOs (sanitização de dados internos)', () => {
    test('roomDto remove socketId, userId, deck e cartas privadas do estado público', () => {
        const room = {
            id: 'ABC123',
            host: 'p1',
            state: 'IN_PROGRESS',
            currentTurn: 'p1',
            deck: ['Duque'],
            publicDeadCards: ['Condessa'],
            players: [
                {
                    id: 'p1',
                    userId: 'jean',
                    socketId: 'secret_sock',
                    name: 'Jean',
                    coins: 4,
                    influences: ['Duque', 'Assassino'],
                    isAlive: true,
                    isOnline: true
                }
            ]
        };

        const lobby = toLobbyRoomDto(room);
        assert.equal(lobby.players[0].socketId, undefined);
        assert.equal(lobby.deck, undefined);

        const pub = toPublicGameStateDto(room);
        assert.equal(pub.players[0].socketId, undefined);
        assert.equal(pub.players[0].influences, undefined);
        assert.equal(pub.players[0].influenceCount, 2);
        assert.deepEqual(pub.publicDeadCards, ['Condessa']);

        const priv = toPrivateStateDto(room.players[0]);
        assert.deepEqual(priv.influences, ['Duque', 'Assassino']);
    });

    test('userDto e rankingDto ocultam passwordHash e campos internos', () => {
        assert.deepEqual(toUserDto({ login: 'ana', role: 'user', passwordHash: 'secret' }), {
            login: 'ana',
            role: 'user'
        });
        assert.equal(toUserDto(null), null);
        assert.equal(toRankingDto(null), null);
        assert.deepEqual(toRankingListDto([{ name: 'ana', victories: 3, __v: 0 }]), [
            { name: 'ana', victories: 3, updatedAt: null }
        ]);
    });
});

describe('Validators (fronteiras de entrada -> 400 Bad Request)', () => {
    test('authValidator rejeita logins inválidos e senhas curtas (< 6) e aceita válidos', () => {
        assert.equal(runMiddleware(validateRegisterBody, { body: { login: 'ab', password: 'password' } }).statusCode, 400);
        assert.equal(runMiddleware(validateRegisterBody, { body: { login: 'joao!', password: 'password' } }).statusCode, 400);
        assert.equal(runMiddleware(validateRegisterBody, { body: { login: 'joao', password: '12345' } }).statusCode, 400);

        const okReg = runMiddleware(validateRegisterBody, { body: { login: ' joao_1 ', password: '123456' } });
        assert.equal(okReg.nextCalled, true);

        assert.equal(runMiddleware(validateLoginBody, { body: { login: '', password: '123' } }).statusCode, 400);
        assert.equal(runMiddleware(validateLoginBody, { body: { login: 'joao', password: '123' } }).nextCalled, true);
    });

    test('rankingValidator valida fronteiras de limit (0, 1, 100, 101, texto) e payloads de mutação', () => {
        const reqDefault = { query: {} };
        assert.equal(runMiddleware(validateRankingQuery, reqDefault).nextCalled, true);
        assert.equal(reqDefault.rankingLimit, 5);

        assert.equal(runMiddleware(validateRankingQuery, { query: { limit: '0' } }).statusCode, 400);
        assert.equal(runMiddleware(validateRankingQuery, { query: { limit: '1' } }).nextCalled, true);
        assert.equal(runMiddleware(validateRankingQuery, { query: { limit: '100' } }).nextCalled, true);
        assert.equal(runMiddleware(validateRankingQuery, { query: { limit: '101' } }).statusCode, 400);
        assert.equal(runMiddleware(validateRankingQuery, { query: { limit: 'abc' } }).statusCode, 400);

        assert.equal(runMiddleware(validatePlayerNameParam, { params: { name: '   ' } }).statusCode, 400);
        assert.equal(runMiddleware(validateCreateRankingBody, { body: { name: 'Ana', victories: -1 } }).statusCode, 400);
        assert.equal(runMiddleware(validateCreateRankingBody, { body: { name: 'Ana', victories: 0 } }).nextCalled, true);
        assert.equal(runMiddleware(validateUpdateRankingBody, { body: { victories: 1.5 } }).statusCode, 400);
        assert.equal(runMiddleware(validatePatchRankingBody, { body: {} }).statusCode, 400);
        assert.equal(runMiddleware(validatePatchRankingBody, { body: { victories: 4 } }).nextCalled, true);
    });
});
