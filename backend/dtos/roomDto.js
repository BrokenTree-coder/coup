function toLobbyRoomDto(room) {
    return {
        id: room.id,
        host: room.host,
        state: room.state,
        players: room.players.map((p) => ({
            id: p.id,
            name: p.name,
            isOnline: p.isOnline
        }))
    };
}

function toPublicGameStateDto(room) {
    return {
        state: room.state,
        currentTurn: room.currentTurn,
        winner: room.winner || null,
        players: room.players.map((p) => ({
            id: p.id,
            name: p.name,
            coins: p.coins,
            influenceCount: p.influences ? p.influences.length : 0,
            isAlive: p.isAlive,
            isOnline: p.isOnline
        })),
        publicDeadCards: room.publicDeadCards || []
    };
}

function toPrivateStateDto(player) {
    return {
        influences: player && Array.isArray(player.influences) ? [...player.influences] : []
    };
}

module.exports = {
    toLobbyRoomDto,
    toPublicGameStateDto,
    toPrivateStateDto
};
