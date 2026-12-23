const defaultUserRepository = require('../repositories/userRepository');
const { hashPassword, verifyPassword } = require('../utils/password');
const { signToken } = require('../utils/jwt');
const { toUserDto } = require('../dtos/userDto');

class AuthServiceError extends Error {
    constructor(message, statusCode) {
        super(message);
        this.name = 'AuthServiceError';
        this.statusCode = statusCode;
    }
}

function createAuthService({ userRepository = defaultUserRepository } = {}) {
    async function register(login, password) {
        const existing = await userRepository.findByLogin(login);
        if (existing) {
            throw new AuthServiceError('Este login já está em uso.', 409);
        }

        const passwordHash = await hashPassword(password);
        // Papel sempre forçado para 'user' no auto-cadastro
        const created = await userRepository.createUser({
            login,
            passwordHash,
            role: 'user'
        });

        const user = toUserDto(created);
        const token = signToken({ sub: user.login, role: user.role });

        return { user, token };
    }

    async function login(loginName, password) {
        const userRecord = await userRepository.findByLogin(loginName);
        if (!userRecord) {
            throw new AuthServiceError('Credenciais inválidas.', 401);
        }

        const isPasswordValid = await verifyPassword(password, userRecord.passwordHash);
        if (!isPasswordValid) {
            throw new AuthServiceError('Credenciais inválidas.', 401);
        }

        const user = toUserDto(userRecord);
        const token = signToken({ sub: user.login, role: user.role });

        return { user, token };
    }

    async function seedAdminIfConfigured() {
        const adminLogin = (process.env.ADMIN_LOGIN || '').trim();
        const adminPassword = process.env.ADMIN_PASSWORD || '';

        if (!adminLogin || !adminPassword) {
            return;
        }

        try {
            const existing = await userRepository.findByLogin(adminLogin);
            if (existing) {
                return;
            }

            const passwordHash = await hashPassword(adminPassword);
            await userRepository.createUser({
                login: adminLogin,
                passwordHash,
                role: 'admin'
            });
            console.log(`[Auth] Conta administradora "${adminLogin}" inicializada.`);
        } catch (error) {
            console.error('[Auth] Falha ao inicializar conta administradora:', error);
        }
    }

    return {
        AuthServiceError,
        register,
        login,
        seedAdminIfConfigured
    };
}

const defaultAuthService = createAuthService();

module.exports = {
    ...defaultAuthService,
    createAuthService
};
