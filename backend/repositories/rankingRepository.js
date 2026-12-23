const Ranking = require('../models/ranking');

async function upsertVictory(playerName) {
    return await Ranking.findOneAndUpdate(
        { name: playerName },
        { $inc: { victories: 1 } },
        { returnDocument: 'after', upsert: true }
    ).lean();
}

async function fetchTopPlayers(limit) {
    return await Ranking.find().sort({ victories: -1 }).limit(limit).lean();
}

async function findByName(playerName) {
    return await Ranking.findOne({ name: playerName }).lean();
}

async function createEntry({ name, victories }) {
    const created = await Ranking.create({ name, victories });
    return created.toObject();
}

async function replaceByName(playerName, { victories }) {
    return await Ranking.findOneAndUpdate(
        { name: playerName },
        { $set: { victories } },
        { returnDocument: 'after', runValidators: true }
    ).lean();
}

async function deleteByName(playerName) {
    return await Ranking.findOneAndDelete({ name: playerName }).lean();
}

async function deleteAll() {
    return await Ranking.deleteMany({});
}

module.exports = {
    upsertVictory,
    fetchTopPlayers,
    findByName,
    createEntry,
    replaceByName,
    deleteByName,
    deleteAll
};
