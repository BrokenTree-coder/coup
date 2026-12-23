const { WaitingForPlayersState } = require('./WaitingForPlayersState');
const { InProgressState } = require('./InProgressState');
const { WaitingForReactionsState } = require('./WaitingForReactionsState');
const { WaitingForRevealState } = require('./WaitingForRevealState');
const { WaitingForExchangeState } = require('./WaitingForExchangeState');
const { FinishedState } = require('./FinishedState');

// Instâncias stateless compartilhadas (zero custo extra de memória por sala)
const ROOM_STATES = Object.freeze({
    WAITING_FOR_PLAYERS: new WaitingForPlayersState(),
    IN_PROGRESS: new InProgressState(),
    WAITING_FOR_REACTIONS: new WaitingForReactionsState(),
    WAITING_FOR_REVEAL: new WaitingForRevealState(),
    WAITING_FOR_EXCHANGE: new WaitingForExchangeState(),
    FINISHED: new FinishedState()
});

function getState(stateName) {
    const state = ROOM_STATES[stateName];
    if (!state) {
        throw new Error(`Estado de sala desconhecido: ${stateName}`);
    }
    return state;
}

module.exports = { ROOM_STATES, getState };
