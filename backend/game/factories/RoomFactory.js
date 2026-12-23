const crypto = require('crypto');
const { generateDeck } = require('../deck');

const INITIAL_COINS = 2;
const INITIAL_INFLUENCES = 2;

class RoomFactory {
    constructor({ deckGenerator = generateDeck } = {}) {
        this.deckGenerator = deckGenerator;
    }

    createPlayerId() {
        return 'player_' + crypto.randomBytes(8).toString('hex');
    }

    createRoomId(hasRoom) {
        let roomId;
        do {
            roomId = crypto.randomBytes(3).toString('hex').toUpperCase();
        } while (hasRoom && hasRoom(roomId));
        return roomId;
    }

    createPlayer({ name, socketId, userId }) {
        return {
            id: this.createPlayerId(),
            userId,
            socketId,
            name,
            isOnline: true
        };
    }

    createRoom({ hostName, hostSocketId, hostUserId, initialState, hasRoom }) {
        const roomId = this.createRoomId(hasRoom);
        const hostPlayer = this.createPlayer({
            name: hostName,
            socketId: hostSocketId,
            userId: hostUserId
        });

        return {
            room: {
                id: roomId,
                host: hostPlayer.id,
                players: [hostPlayer],
                state: initialState.name,
                stateObj: initialState,
                deck: [],
                publicDeadCards: [],
                currentTurn: null,
                winner: null,
                pendingAction: null,
                waitingRevealFrom: null,
                waitingExchangeFrom: null,
                exchangePool: null,
                timerId: null,
                gcTimerId: null
            },
            hostPlayer
        };
    }

    /**
     * Inicializa ou reinicia uma partida (usado tanto por startGame quanto por rematch,
     * eliminando duplicação de código).
     */
    initializeMatch(room, inProgressState) {
        const deck = this.deckGenerator(room.players.length);

        room.state = inProgressState.name;
        room.stateObj = inProgressState;
        room.deck = deck;
        room.winner = null;
        room.publicDeadCards = [];
        room.pendingAction = null;
        room.waitingRevealFrom = null;
        room.waitingExchangeFrom = null;
        room.exchangePool = null;
        room.currentTurn = room.players[0].id;

        room.players.forEach((player) => {
            player.coins = INITIAL_COINS;
            player.influences = Array.from({ length: INITIAL_INFLUENCES }, () => deck.pop());
            player.isAlive = true;
        });

        return room;
    }
}

module.exports = { RoomFactory, INITIAL_COINS, INITIAL_INFLUENCES };
