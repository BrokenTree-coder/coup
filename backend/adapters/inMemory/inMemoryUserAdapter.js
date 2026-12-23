/**
 * Adaptador em memória (Padrão Adapter + DIP) que implementa exatamente o mesmo
 * contrato de backend/repositories/userRepository.js (Mongoose), permitindo testes
 * e benchmarks sem banco externo nem monkey-patch em require.cache.
 */
function createInMemoryUserAdapter(initialUsers = []) {
    const store = new Map();

    for (const u of initialUsers) {
        store.set(u.login, { ...u });
    }

    return {
        async findByLogin(login) {
            const found = store.get(login);
            return found ? { ...found } : null;
        },

        async createUser({ login, passwordHash, role = 'user' }) {
            const now = new Date().toISOString();
            const doc = { login, passwordHash, role, createdAt: now, updatedAt: now };
            store.set(login, doc);
            return { ...doc };
        },

        clear() {
            store.clear();
        }
    };
}

module.exports = { createInMemoryUserAdapter };
