/**
 * Interface/classe base do padrão State para o ciclo de vida de uma sala.
 * Por padrão rejeita qualquer operação fora do estado esperado, eliminando
 * cadeias repetitivas de `if (room.state !== ...)`.
 */
class BaseRoomState {
    constructor(name) {
        this.name = name;
    }

    joinRoom() {
        return { success: false, message: 'A partida já começou.' };
    }

    startGame() {
        return { success: false, message: 'A partida já está em andamento.' };
    }

    declareAction() {
        return { success: false, message: 'O jogo não está em andamento.' };
    }

    allowAction() {
        return { success: false, message: 'Não há ação aguardando reações.' };
    }

    blockAction() {
        return { success: false, message: 'Não há nada para bloquear agora.' };
    }

    challengeAction() {
        return { success: false, message: 'Não há ação para contestar.' };
    }

    resolvePendingAction() {
        return { success: false, message: 'Não há ação pendente para resolver.' };
    }

    revealInfluence() {
        return { success: false, message: 'Não é o momento de perder carta ou não é sua vez.' };
    }

    resolveExchange() {
        return { success: false, message: 'Não é o momento de trocar cartas ou não é a sua vez.' };
    }

    rematch() {
        return { success: false, message: 'A partida ainda não acabou.' };
    }
}

module.exports = { BaseRoomState };
