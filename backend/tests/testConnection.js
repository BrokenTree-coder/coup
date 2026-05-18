const assert = require('assert');
const roomController = require('./game/roomController');

console.log("🔌 Iniciando Testes de Resiliência e Memória (GC)...\n");

try {
    // ==========================================
    // 1. SETUP DO AMBIENTE
    // ==========================================
    console.log("-> Configurando sala e jogadores...");
    const createRes = roomController.createRoom("Jean", "socket_jean_original");
    const roomId = createRes.roomId;
    const jeanId = createRes.playerId;
    
    const joinRes = roomController.joinRoom(roomId, "Maria", "socket_maria_original");
    const mariaId = joinRes.playerId;

    roomController.startGame(roomId, "socket_jean_original");
    
    const room = roomController.rooms.get(roomId);
    const jean = room.players.find(p => p.id === jeanId);
    const maria = room.players.find(p => p.id === mariaId);

    console.log("   Sala iniciada com sucesso!\n");

    // ==========================================
    // 2. TESTE: QUEDA DE CONEXÃO
    // ==========================================
    console.log("-> Teste 1: O celular da Maria bloqueia a tela (Desconexão).");
    const dropRes = roomController.disconnectPlayerBySocket("socket_maria_original");
    
    assert.strictEqual(dropRes.player.id, mariaId, "Erro: O servidor não identificou que foi a Maria que caiu.");
    assert.strictEqual(maria.isOnline, false, "Erro: A flag isOnline da Maria deveria ser false.");
    assert.strictEqual(roomController.rooms.has(roomId), true, "Erro: A sala deveria continuar existindo, pois Jean ainda está nela.");
    
    console.log("   ✓ Teste 1 passou! (A sala sobreviveu e Maria está offline)\n");

    // ==========================================
    // 3. TESTE: RECONEXÃO COM NOVO SOCKET
    // ==========================================
    console.log("-> Teste 2: Maria recarrega a página (Novo Socket ID).");
    const recRes = roomController.reconnectPlayer(roomId, mariaId, "socket_maria_NOVO");
    
    assert.strictEqual(recRes.success, true, "Erro: A reconexão deveria ser aceita.");
    assert.strictEqual(maria.isOnline, true, "Erro: Maria deveria voltar a ficar online.");
    assert.strictEqual(maria.socketId, "socket_maria_NOVO", "Erro: O Socket ID da Maria não foi atualizado.");
    
    console.log("   ✓ Teste 2 passou! (A identidade foi preservada no novo cabo)\n");

    // ==========================================
    // 4. TESTE: GARBAGE COLLECTION (SALA ABANDONADA)
    // ==========================================
    console.log("-> Teste 3: Jean e Maria fecham o jogo de raiva (Abandono Total).");
    
    // Jean cai primeiro
    roomController.disconnectPlayerBySocket("socket_jean_original");
    assert.strictEqual(roomController.rooms.has(roomId), true, "Erro: A sala não deveria sumir só com o Jean caindo, Maria ainda está lá.");
    
    // Agora a Maria (que está com o socket novo) cai também
    roomController.disconnectPlayerBySocket("socket_maria_NOVO");
    
    assert.strictEqual(roomController.rooms.has(roomId), false, "Erro FATAL: Memory Leak! A sala deveria ter sido destruída após o último jogador sair.");
    
    console.log("   ✓ Teste 3 passou! (O Garbage Collector destruiu a sala perfeitamente)\n");

    console.log("🎉 TODOS OS TESTES DE CONEXÃO PASSARAM! O servidor está blindado contra quedas e vazamento de memória.");

} catch (error) {
    console.error("\n❌ FALHA NO TESTE:");
    console.error(error.message);
}