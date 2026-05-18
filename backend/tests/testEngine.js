const assert = require('assert');
const roomController = require('./game/roomController');

console.log("🧪 Iniciando Bateria de Testes do Coup Engine...\n");

try {
    // ==========================================
    // 1. SETUP DO AMBIENTE
    // ==========================================
    console.log("-> Configurando sala e jogadores...");
    const createRes = roomController.createRoom("Jean", "p1_socket");
    const roomId = createRes.roomId;
    
    roomController.joinRoom(roomId, "Maria", "p2_socket");
    roomController.startGame(roomId, "p1_socket");
    
    const room = roomController.rooms.get(roomId);
    const jean = room.players.find(p => p.socketId === "p1_socket");
    const maria = room.players.find(p => p.socketId === "p2_socket");

    // Manipulando o estado inicial para os testes serem determinísticos
    jean.coins = 3;
    jean.influences = ['Assassino', 'Duque'];
    
    maria.coins = 2;
    maria.influences = ['Capitao', 'Embaixador']; // Maria NÃO tem a Condessa!
    
    room.currentTurn = jean.id; // Garante que é o turno do Jean

    console.log("   Sala configurada com sucesso!\n");


    // ==========================================
    // 2. TESTE: DECLARAÇÃO DE AÇÃO
    // ==========================================
    console.log("-> Teste 1: Jean declara Assassinato em Maria.");
    let result = roomController.declareAction(roomId, jean.socketId, 'ASSASSINAR', maria.id);
    
    assert.strictEqual(result.requiresReaction, true, "Erro: Assassinato deveria pedir reação.");
    assert.strictEqual(jean.coins, 0, "Erro: Jean deveria ter gasto 3 moedas no assassinato.");
    assert.strictEqual(room.state, 'WAITING_FOR_REACTIONS', "Erro: Sala deveria estar esperando reações.");
    
    console.log("   ✓ Teste 1 passou!\n");


    // ==========================================
    // 3. TESTE: BLOQUEIO
    // ==========================================
    console.log("-> Teste 2: Maria blefa um bloqueio com a Condessa.");
    result = roomController.blockAction(roomId, maria.socketId, 'Condessa');
    
    assert.strictEqual(result.success, true, "Erro: O bloqueio deveria ser registrado.");
    assert.strictEqual(room.pendingAction.type, 'BLOCK', "Erro: A ação pendente deveria se transformar em BLOCK.");
    assert.strictEqual(room.pendingAction.sourceId, maria.id, "Erro: O autor do bloqueio deve ser a Maria.");
    
    console.log("   ✓ Teste 2 passou!\n");


    // ==========================================
    // 4. TESTE: CONTESTAÇÃO DE BLOQUEIO
    // ==========================================
    console.log("-> Teste 3: Jean contesta o bloqueio da Maria.");
    result = roomController.challengeAction(roomId, jean.socketId);
    
    assert.strictEqual(result.challengeSuccessful, true, "Erro: Jean deveria ganhar, pois Maria não tem a Condessa.");
    assert.strictEqual(room.state, 'WAITING_FOR_REVEAL', "Erro: Sala deve ir para WAITING_FOR_REVEAL.");
    assert.strictEqual(room.waitingRevealFrom, maria.id, "Erro: Maria deve ser a pessoa a perder a carta.");
    
    console.log("   ✓ Teste 3 passou!\n");


    // ==========================================
    // 5. TESTE: ENCADERRAMENTO DE DANO (DUPLA PERDA)
    // ==========================================
    console.log("-> Teste 4: Maria escolhe perder o Capitão devido ao blefe falho.");
    result = roomController.revealInfluence(roomId, maria.socketId, 'Capitao');
    
    assert.strictEqual(maria.influences.length, 1, "Erro: Maria deveria ficar com apenas 1 carta.");
    
    // O Pulo do Gato: Como o bloqueio da Maria era falso, o Assassinato original tem que rolar AGORA!
    // A máquina deve forçar a Maria a revelar DE NOVO (agora pelo assassinato).
    assert.strictEqual(result.nextStep, 'REVEAL', "Erro: A máquina deveria engatilhar o assassinato e pedir um novo REVEAL.");
    assert.strictEqual(room.waitingRevealFrom, maria.id, "Erro: Maria deveria estar na forca novamente.");

    console.log("   ✓ Teste 4 passou! (O aninhamento funcionou perfeitamente)\n");


    // ==========================================
    // 6. TESTE: MORTE DO JOGADOR
    // ==========================================
    console.log("-> Teste 5: Maria perde a sua última carta (Embaixador) por causa da lâmina do Assassino.");
    result = roomController.revealInfluence(roomId, maria.socketId, 'Embaixador');
    
    assert.strictEqual(maria.influences.length, 0, "Erro: Maria deveria estar sem cartas.");
    assert.strictEqual(maria.isAlive, false, "Erro: Maria deveria estar morta.");
    assert.strictEqual(room.state, 'FINISHED', "Erro: Como Jean é o único vivo, o jogo deveria estar FINISHED.");
    assert.strictEqual(room.winner, jean.name, "Erro: Jean deveria ser declarado o vencedor.");

    console.log("   ✓ Teste 5 passou!\n");

    console.log("🎉 TODOS OS TESTES PASSARAM COM SUCESSO! O motor está impecável.");

} catch (error) {
    console.error("\n❌ FALHA NO TESTE:");
    console.error(error.message);
    // console.error(error.stack); // Descomente se quiser ver a linha exata do erro
}