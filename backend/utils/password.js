const crypto = require('crypto');

const SALT_BYTES = 16;
const KEY_LENGTH = 64;

function scryptAsync(password, salt) {
    return new Promise((resolve, reject) => {
        crypto.scrypt(password, salt, KEY_LENGTH, (err, derivedKey) => {
            if (err) return reject(err);
            return resolve(derivedKey);
        });
    });
}

async function hashPassword(plainPassword) {
    const salt = crypto.randomBytes(SALT_BYTES).toString('hex');
    const derivedKey = await scryptAsync(plainPassword, salt);
    return `${salt}:${derivedKey.toString('hex')}`;
}

async function verifyPassword(plainPassword, storedHash) {
    if (typeof plainPassword !== 'string' || typeof storedHash !== 'string') {
        return false;
    }

    const parts = storedHash.split(':');
    if (parts.length !== 2) {
        return false;
    }

    const [salt, keyHex] = parts;
    if (!salt || !keyHex) {
        return false;
    }

    let expectedKey;
    try {
        expectedKey = Buffer.from(keyHex, 'hex');
    } catch {
        return false;
    }

    const derivedKey = await scryptAsync(plainPassword, salt);
    if (derivedKey.length !== expectedKey.length) {
        return false;
    }

    return crypto.timingSafeEqual(derivedKey, expectedKey);
}

module.exports = { hashPassword, verifyPassword };
