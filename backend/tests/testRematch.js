const assert = require('assert');
const roomController = require('./game/roomController');

console.log("🔄 Iniciando Testes de Fim de Jogo e Rematch...\n");

try {
    // ==========================================
    // 1. SETUP DO AMBIENTE
    // ==========================================
    console.log("-> Configurando sala e jogadores...");
    const createRes = roomController.createRoom("Jean", "socket_jean");
    const roomId = createRes.roomId;
    
    roomController.joinRoom(roomId, "Maria", "socket_maria");
    roomController.startGame(roomId, "socket_jean");
    
    const room = roomController.rooms.get(roomId);
    const jean = room.players.find(p => p.socketId === "socket_jean");
    const maria = room.players.find(p => p.socketId === "socket_maria");

    // "Cheat code" para acelerar o teste: Jean fica rico e sabemos a mão da Maria
    jean.coins = 14; 
    maria.influences = ['Capitao', 'Embaixador'];
    room.currentTurn = jean.id; // Garante que é o turno do Jean

    console.log("   Sala iniciada com sucesso!\n");


    // ==========================================
    // 2. TESTE: MORTE NATURAL E FIM DE JOGO
    // ==========================================
    console.log("-> Teste 1: Jean elimina Maria com dois Golpes de Estado precisos.");
    
    // Primeiro Golpe (Acerta o Capitão)
    roomController.declareAction(roomId, jean.socketId, 'GOLPE_DE_ESTADO', maria.id, 'Capitao');
    
    // Agora é o turno da Maria, ela apenas pega Renda para passar o turno de volta pro Jean
    roomController.declareAction(roomId, maria.socketId, 'RENDA');
    
    // Segundo Golpe (Acerta o Embaixador)
    roomController.declareAction(roomId, jean.socketId, 'GOLPE_DE_ESTADO', maria.id, 'Embaixador');

    // Validações do Fim de Jogo
    assert.strictEqual(maria.isAlive, false, "Erro: Maria deveria estar morta.");
    assert.strictEqual(room.state, 'FINISHED', "Erro: A sala não mudou para FINISHED.");
    assert.strictEqual(room.winner, jean.name, "Erro: Jean não foi declarado vencedor.");
    assert.ok(room.gcTimerId !== undefined && room.gcTimerId !== null, "Erro: A bomba do Garbage Collection NÃO foi armada!");

    console.log("   ✓ Teste 1 passou! (Jogo terminou, vencedor definido e GC armado para 30s)\n");


    // ==========================================
    // 3. TESTE: SEGURANÇA DO REMATCH
    // ==========================================
    console.log("-> Teste 2: Maria (Não-Host) tenta reiniciar a partida.");
    const failRes = roomController.rematch(roomId, maria.socketId);
    
    assert.strictEqual(failRes.success, false, "Erro: Maria não deveria conseguir dar rematch.");
    assert.strictEqual(room.state, 'FINISHED', "Erro: O estado da sala não deveria ter mudado.");

    console.log("   ✓ Teste 2 passou! (Apenas o Host tem autoridade para reiniciar)\n");


    // ==========================================
    // 4. TESTE: REMATCH COM SUCESSO
    // ==========================================
    console.log("-> Teste 3: Jean (Host) clica em 'Jogar Novamente'.");
    const successRes = roomController.rematch(roomId, jean.socketId);

    assert.strictEqual(successRes.success, true, "Erro: O rematch deveria ter funcionado.");
    assert.strictEqual(room.state, 'IN_PROGRESS', "Erro: A sala deveria voltar para IN_PROGRESS.");
    
    // O MAIS IMPORTANTE: A bomba foi desarmada?
    assert.strictEqual(room.gcTimerId, null, "Erro FATAL: O timer do GC não foi desarmado. A sala vai explodir no meio do jogo!");
    
    // Validações de Reset da Mesa
    assert.strictEqual(jean.coins, 2, "Erro: As moedas de Jean não foram resetadas.");
    assert.strictEqual(maria.influences.length, 2, "Erro: Maria não recebeu 2 cartas novas.");
    assert.strictEqual(maria.isAlive, true, "Erro: Maria não foi ressuscitada.");
    assert.strictEqual(room.publicDeadCards.length, 0, "Erro: O cemitério público não foi limpo.");

    console.log("   ✓ Teste 3 passou! (Mesa limpa, GC desarmado e novo jogo iniciado perfeitamente)\n");

    console.log("🎉 TODOS OS TESTES PASSARAM! O ciclo de vida do seu servidor está finalizado com maestria.");

} catch (error) {
    console.error("\n❌ FALHA NO TESTE:");
    console.error(error.message);
}