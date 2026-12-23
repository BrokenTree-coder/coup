/**
 * Subject (Padrão Observer) para desacoplar o motor de jogo de efeitos colaterais
 * externos como persistência de ranking, logs ou métricas.
 */
class GameEventBus {
    constructor() {
        this.listeners = new Map();
    }

    subscribe(eventName, listener) {
        if (!this.listeners.has(eventName)) {
            this.listeners.set(eventName, new Set());
        }
        this.listeners.get(eventName).add(listener);

        return () => {
            const set = this.listeners.get(eventName);
            if (set) set.delete(listener);
        };
    }

    registerObserver(observer) {
        if (!observer || typeof observer !== 'object') return () => {};
        const unsubscribers = [];

        if (typeof observer.onGameFinished === 'function') {
            unsubscribers.push(this.subscribe('game:finished', (payload) => observer.onGameFinished(payload)));
        }
        if (typeof observer.onRoomDeleted === 'function') {
            unsubscribers.push(this.subscribe('room:deleted', (payload) => observer.onRoomDeleted(payload)));
        }

        return () => unsubscribers.forEach((unsub) => unsub());
    }

    emit(eventName, payload) {
        const set = this.listeners.get(eventName);
        if (!set || set.size === 0) return;

        for (const listener of set) {
            try {
                listener(payload);
            } catch (err) {
                console.error(`[GameEventBus] Erro em observador de "${eventName}":`, err);
            }
        }
    }
}

module.exports = { GameEventBus };
