// script utilitario pra resetar o ranking se necessário
const mongoose = require('mongoose');
const Ranking = require('../models/ranking'); 
const path = require('path');

require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const MONGO_URI = process.env.MONGO_URI;

if (!MONGO_URI) {
    console.error('❌ Erro: A variável MONGO_URI não foi encontrada no arquivo .env');
    process.exit(1);
}

async function runReset() {
    try {
        console.log('🔄 Conectando ao MongoDB Atlas para realizar a limpeza...');
        await mongoose.connect(MONGO_URI, { dbName: 'coup_game' });
        
        // Remove TODOS os documentos da coleção rankings no Atlas
        const result = await Ranking.deleteMany({});
        
        console.log(`🧹 Sucesso! O Hall da Fama foi zerado. Removidos ${result.deletedCount} registros.`);
    } catch (error) {
        console.error('❌ Erro ao resetar o ranking no Atlas:', error);
    } finally {
        // Desconecta com segurança
        await mongoose.disconnect();
        console.log('🔌 Conexão com o Atlas encerrada.');
        process.exit(0);
    }
}

runReset();