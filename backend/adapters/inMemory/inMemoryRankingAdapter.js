/**
 * Adaptador em memória (Padrão Adapter + DIP) compatível com o contrato de
 * backend/repositories/rankingRepository.js (Mongoose).
 */
function createInMemoryRankingAdapter(initialEntries = []) {
    const store = new Map();

    for (const entry of initialEntries) {
        store.set(entry.name, {
            name: entry.name,
            victories: entry.victories,
            updatedAt: entry.updatedAt || new Date().toISOString()
        });
    }

    return {
        async upsertVictory(playerName) {
            const existing = store.get(playerName);
            const updated = {
                name: playerName,
                victories: (existing ? existing.victories : 0) + 1,
                updatedAt: new Date().toISOString()
            };
            store.set(playerName, updated);
            return { ...updated };
        },

        async fetchTopPlayers(limit) {
            return [...store.values()]
                .sort((a, b) => b.victories - a.victories)
                .slice(0, limit)
                .map((item) => ({ ...item }));
        },

        async findByName(playerName) {
            const found = store.get(playerName);
            return found ? { ...found } : null;
        },

        async createEntry({ name, victories }) {
            const doc = { name, victories, updatedAt: new Date().toISOString() };
            store.set(name, doc);
            return { ...doc };
        },

        async replaceByName(playerName, { victories }) {
            if (!store.has(playerName)) return null;
            const doc = { name: playerName, victories, updatedAt: new Date().toISOString() };
            store.set(playerName, doc);
            return { ...doc };
        },

        async deleteByName(playerName) {
            const existing = store.get(playerName) || null;
            store.delete(playerName);
            return existing ? { ...existing } : null;
        },

        async deleteAll() {
            store.clear();
        }
    };
}

module.exports = { createInMemoryRankingAdapter };
