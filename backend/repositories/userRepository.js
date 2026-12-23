const User = require('../models/user');

async function findByLogin(login) {
    return await User.findOne({ login }).lean();
}

async function createUser({ login, passwordHash, role = 'user' }) {
    const created = await User.create({ login, passwordHash, role });
    return created.toObject();
}

module.exports = { findByLogin, createUser };
