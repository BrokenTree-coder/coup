const Ranking = require('../models/ranking');

async function upsertVictory(playerName) {
    return await Ranking.findOneAndUpdate(
        { name: playerName },
        { $inc: { victories: 1 } },
        { returnDocument: 'after', upsert: true }
    );
}

async function fetchTopPlayers(limit) {
    return await Ranking.find().sort({ victories: -1 }).limit(limit).lean();
}

async function findByName(playerName) {
    return await Ranking.findOne({ name: playerName }).lean();
}

module.exports = { upsertVictory, fetchTopPlayers, findByName };
