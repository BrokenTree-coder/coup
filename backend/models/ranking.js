const mongoose = require('mongoose');

const rankingSchema = new mongoose.Schema({
    name: {
        type: String,
        required: true,
        unique: true, // Garante que não terá nomes duplicados no banco
        trim: true
    },
    victories: {
        type: Number,
        default: 1 // A primeira vez que for inserido, já entra com 1 vitória
    }
}, { timestamps: true });

module.exports = mongoose.model('Ranking', rankingSchema);