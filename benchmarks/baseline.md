# 📊 Baseline de Desempenho e Saúde Técnica — Coup Online

> **Referência:** Commit `898ef02` (`Jogo Coup 1.0`) · **Ambiente:** Linux, Node.js `v24.15.0`, Next.js `16.2.6` (Turbopack), Socket.IO `4.8.3`.
> **Como reexecutar:**
>
> ```bash
> node --expose-gc benchmarks/run_baseline.js
> ```

---

## 1. Motor de Jogo (Backend — CPU & Throughput)

Testado diretamente sobre `backend/game/deck.js` e `backend/game/roomController.js` (com `rankingService` isolado em memória para medir CPU pura sem I/O externo).

| Métrica | Baseline (Antes) | Pós-Refatoração | Delta |
| :--- | :---: | :---: | :---: |
| `generateDeck(6)` throughput (50k iterações) | ~2,70M – 3,97M ops/s (0,25–0,37 µs) | _a medir_ | — |
| `generateDeck(10)` throughput (50k iterações) | ~2,77M – 3,48M ops/s (0,29–0,36 µs) | _a medir_ | — |
| Ciclo completo de partida (4 jogadores, 5 turnos + GC) — throughput | ~120k – 130k partidas/s | _a medir_ | — |
| Latência por partida simulada (p50 / p95 / p99) | `0,005 ms` / `0,013 ms` / `0,052–0,063 ms` | _a medir_ | — |
| Salas residuais após desconexão total | `0` | _a medir_ | — |

---

## 2. Escalabilidade & Memória (`roomController`)

Criação de `R` salas simultâneas (6 jogadores cada) seguida de desconexões no pior caso (últimas salas do `Map`) para medir o custo real de `disconnectPlayerBySocket`.

| Salas Simultâneas (`R`) | Jogadores Totais | Delta de Heap (MB) | Memória / Sala | `disconnectPlayerBySocket` (avg / p95 / p99) | Pós-Refatoração |
| :---: | :---: | :---: | :---: | :---: | :---: |
| `100` | `600` | `0,54 MB` | `~5,57 KB` | `0,009 ms` / `0,019 ms` / `0,081 ms` | _a medir_ |
| `1.000` | `6.000` | `3,15 MB` | `~3,22 KB` | `0,083 ms` / `0,259 ms` / `0,679 ms` | _a medir_ |
| `5.000` | `30.000` | `19,85 MB` | `~4,07 KB` | `0,342 ms` / `0,598 ms` / `3,454 ms` | _a medir_ |

> **Gargalo identificado no baseline:** `disconnectPlayerBySocket` faz varredura linear `O(R * P)` em todas as salas e jogadores (`backend/game/roomController.js:534-559`), fazendo a latência crescer ~38× entre 100 e 5.000 salas. Além disso, ao deletar salas abandonadas, não limpa timers pendentes (`room.timerId` / `room.gcTimerId`).

---

## 3. Tempo Real (Socket.IO — Concorrência, Latência & Payloads)

Cenário: **20 salas simultâneas × 4 jogadores = 80 clientes WebSocket reais**, executando 5 turnos por sala (alternando `RENDA` imediata e `TAXA` com consenso completo) contra `backend/sockets/roomHandler.js`.

| Métrica | Baseline (Antes) | Pós-Refatoração | Delta |
| :--- | :---: | :---: | :---: |
| Tempo total do cenário (80 clientes, 100 turnos) | `220 – 230 ms` | _a medir_ | — |
| RTT `create_room` (p50 / p95) | `2,58–2,96 ms` / `4,80–30,50 ms` | _a medir_ | — |
| RTT `join_room` (p50 / p95) | `2,55–3,20 ms` / `6,17–6,29 ms` | _a medir_ | — |
| RTT `start_game` (p50 / p95) | `2,43–2,90 ms` / `4,62–30,25 ms` | _a medir_ | — |
| E2E `RENDA` broadcast p/ 4 clientes (p50 / p95) | `2,43–3,07 ms` / `5,35–5,74 ms` | _a medir_ | — |
| E2E `TAXA` + consenso p/ 4 clientes (p50 / p95) | `10,37–14,14 ms` / `24,89–37,16 ms` | _a medir_ | — |
| Event Loop Delay (média / p95 / p99) | `10,4–11,1 ms` / `11,1–11,6 ms` / `17,5–36,1 ms` | _a medir_ | — |
| Payload médio `join_room:ack` | `406 bytes` (inclui `socketId` interno) | _a medir_ | — |
| Payload médio `game_started` / `action_executed_*` | `557 – 569 bytes` | _a medir_ | — |
| Salas residuais após desconexão dos 80 sockets | `0` | _a medir_ | — |

---

## 4. Frontend (Build, Bundle, Assets & Lint)

Medido em `frontend/`.

| Métrica | Baseline (Antes) | Pós-Refatoração | Delta |
| :--- | :---: | :---: | :---: |
| Tempo de `npm run build` (Next.js Turbopack) | `4,80 s` (compilação `2,5 s`) | _a medir_ | — |
| Bundle JS estático (`.next/static`, 11 arquivos) | `672,85 KB` raw / `198,93 KB` gzip | _a medir_ | — |
| Bundle CSS estático (2 arquivos) | `11,72 KB` raw / `2,40 KB` gzip | _a medir_ | — |
| Assets em `public/images/` | `180 KB` (5 JPGs) + 5 arquivos `:Zone.Identifier` | _a medir_ | — |
| `npm run lint` (ESLint) | **Falha:** `1 erro` (`react-hooks/set-state-in-effect` em `SocketContext.js:28`) + `5 warnings` (`@next/next/no-img-element` em `page.js`) | _a medir_ | — |

---

## 5. Estrutura, Manutenibilidade & Testes

| Indicador | Baseline (Antes) | Pós-Refatoração |
| :--- | :---: | :---: |
| Total de LOC (código fonte JS/SCSS) | `3.000 linhas` | _a medir_ |
| Maiores arquivos (concentração de responsabilidade) | `page.js` (`898 L`), `roomController.js` (`637 L`), `Home.module.scss` (`581 L`), `roomHandler.js` (`564 L`) | _a medir_ |
| Diretórios de camadas vazios no backend | `dtos/`, `middlewares/`, `validators/` | _a medir_ |
| `npm test` (backend) | Não configurado (`exit 1`) | _a medir_ |
| Testes existentes (`backend/tests/*.js`) | **0/3 executam** — todos quebram com `MODULE_NOT_FOUND` (`require('./game/roomController')` em vez de `../game/roomController`) | _a medir_ |

---

## 📈 Evolução por Etapa

### Checkpoint 1 — Pós-Doc 1 (DevOps: Docker, Compose, Persistência & REST)

> Escopo aplicado: itens 1, 2 e 3 do Doc 1 (item 4 — CI/CD e Testes — reservado para documento posterior).

| Métrica / Aspecto | Antes (Baseline) | Após Doc 1 | Delta / Resultado |
| :--- | :---: | :---: | :--- |
| Artefato de runtime do Frontend no Docker (`node_modules` vs `.next/standalone`) | `450 MB` (`node_modules` completo) | `36 MB` (`.next/standalone`) | **-92% no footprint de runtime** |
| Assets em `frontend/public/images/` | `180 KB` + 5 arquivos `:Zone.Identifier` | `188 KB` (0 arquivos lixo) | Limpeza concluída |
| Multi-stage build & usuário não-root (`USER node`) | Não (`root`, estágio único) | Sim (ambos Dockerfiles) | Segurança e isolamento corrigidos |
| Parametrização `NEXT_PUBLIC_SOCKET_URL` / `API_URL` | Hardcoded (`localhost:3001`) | Parametrizado via `env.js` + `build.args` | Portabilidade corrigida |
| Persistência local & Orquestração (`docker-compose.yml`) | Sem Mongo local, sem volume, sem healthcheck, sem limites Cgroups | `mongo:7.0` + volume `mongo_data`, healthchecks e limites CPU/RAM | Autocontido e resiliente |
| Semântica REST (`/api/health`, `/api/ranking`, erros `400`/`404`/`500`/`503`) | Erro `500` mascarado como `200 []`, sem healthcheck nem validação | 8/8 cenários HTTP validados (`200`, `400`, `404`, `500`, `503`) | Contrato REST corrigido |
| Diretórios vazios no backend | `dtos/`, `middlewares/`, `validators/` | `dtos/` (restam apenas DTOs) | `middlewares/` e `validators/` implementados |
| Engine / Socket.IO (`run_baseline.js`) | `~125k` partidas/s, `220–230 ms` cenário 80 clientes | `125.595` partidas/s, `221,13 ms` cenário 80 clientes | **Sem regressão** |

### Checkpoint 2 — Pós-ZIP (`tutorial-rest-auth`: JWT HS256, RBAC, DTOs & Blindagem Socket.IO)

> Escopo aplicado: autenticação stateless JWT HS256 (fail-fast `JWT_SECRET >= 32 bytes`, `exp` obrigatório, `sub`/`role`), senhas com `scrypt` + salt, RBAC (`authMiddleware` `401` + `adminMiddleware` `403`) no CRUD completo do ranking, DTOs em `backend/dtos/`, autenticação no handshake Socket.IO, anti-sequestro em `reconnect_player`, IDs criptográficos (`crypto.randomBytes`), validação server-side de `blockScope` / troca do Embaixador e tela de Login/Cadastro + ações Admin no frontend.

| Métrica / Aspecto | Antes (Checkpoint 1) | Após ZIP (Auth/RBAC) | Delta / Observação |
| :--- | :---: | :---: | :--- |
| Ciclo completo de partida (4 jog., 5 turnos + GC) | `125.595` partidas/s (`p50 0,0049 ms`) | `53.375` partidas/s (`p50 0,0120 ms`) | Trade-off esperado de `crypto.randomBytes` + validação anti-cheat (`+7 µs`/partida) |
| Cenário Socket.IO (20 salas / 80 clientes, agora **com JWT no handshake**) | `221,13 ms` (sem auth) | `248,73 ms` (80 handshakes JWT HS256) | **~0,34 ms/cliente** de overhead para autenticação real |
| E2E `RENDA` broadcast p/ 4 clientes (p50 / p95) | `2,77 ms` / `5,69 ms` | `2,98 ms` / `5,36 ms` | Praticamente neutro |
| Payload médio `join_room:ack` | `406 bytes` (vazava `socketId`) | `344 bytes` (DTO sanitizado) | **-15,3%** e zero vazamento de `socketId` |
| Bundle JS estático Frontend (raw / gzip) | `673,15 KB` / `199,08 KB` | `678,08 KB` / `200,74 KB` | Apenas **+1,66 KB gzip** para Auth + Login/Cadastro + UI Admin |
| Diretórios vazios no backend | `dtos/` | **Nenhum (`0`)** | `dtos/userDto.js`, `rankingDto.js`, `roomDto.js` implementados |
| Segurança & Autorização | Sem auth, `reconnect_player` sequestrável, `blockScope`/troca sem validação | JWT HS256 + RBAC + Socket auth + anti-cheat validados | **100% dos cenários de segurança aprovados** |

