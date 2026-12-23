# 📊 Baseline & Comparativo Final — Coup Online

> **Referência inicial:** Commit `898ef02` (`Jogo Coup 1.0`) · **Ambiente:** Linux, Node.js `v24.15.0`, Next.js `16.2.6` (Turbopack), Socket.IO `4.8.3`.
> **Como reexecutar:**
>
> ```bash
> node --expose-gc benchmarks/run_baseline.js
> ```

---

## 1. Motor de Jogo (Backend — CPU & Throughput)

Testado diretamente sobre `backend/game/deck.js` e `GameFacade` (`createGameFacade({ observers: [] })`, agora via DIP puro sem monkey-patch em `require.cache`).

| Métrica | Baseline (Antes) | Pós-Refatoração (Final) | Delta / Análise |
| :--- | :---: | :---: | :--- |
| `generateDeck(6)` throughput (50k iterações) | ~2,70M – 3,97M ops/s (0,25–0,37 µs) | ~2,0M – 3,5M ops/s (0,28–0,51 µs) | Inalterado (mesmo algoritmo Fisher-Yates) |
| `generateDeck(10)` throughput (50k iterações) | ~2,77M – 3,48M ops/s (0,29–0,36 µs) | ~2,3M – 3,1M ops/s (0,32–0,43 µs) | Inalterado |
| Ciclo completo de partida (4 jogadores, 5 turnos + GC) — throughput | ~120k – 130k partidas/s | ~36k – 49k partidas/s | Trade-off medido de `crypto.randomBytes` + anti-cheat + State/Strategy |
| Latência por partida simulada (p50 / p95 / p99) | `0,005 ms` / `0,013 ms` / `0,052–0,063 ms` | `0,015–0,018 ms` / `0,036–0,056 ms` / `0,082–0,121 ms` | `+10–13 µs`/partida inteira (~0,018 ms) |
| Salas residuais após desconexão total | `0` | `0` | Zero vazamento de memória |

---

## 2. Escalabilidade & Memória (`RoomStore` / `GameFacade`)

Criação de `R` salas simultâneas (6 jogadores cada) seguida de desconexões no pior caso (últimas salas do `Map`) para medir o custo real de `disconnectPlayerBySocket`.

| Salas Simultâneas (`R`) | Jogadores Totais | Delta de Heap (Antes → Depois) | `disconnectPlayerBySocket` Antes (avg / p95 / p99) | `disconnectPlayerBySocket` Final (avg / p95 / p99) | Ganho |
| :---: | :---: | :---: | :---: | :---: | :---: |
| `100` | `600` | `0,54 MB` → `1,40 MB` | `0,009 ms` / `0,019 ms` / `0,081 ms` | **`0,0013 ms` / `0,0018 ms` / `0,0112 ms`** | **~7× mais rápido** |
| `1.000` | `6.000` | `3,15 MB` → `12,36 MB` | `0,083 ms` / `0,259 ms` / `0,679 ms` | **`0,0026 ms` / `0,0040 ms` / `0,0395 ms`** | **~32× mais rápido** |
| `5.000` | `30.000` | `19,85 MB` → `24,72 MB` (`5,06 KB/sala`) | `0,342 ms` / `0,598 ms` / `3,454 ms` | **`0,0015 ms` / `0,0021 ms` / `0,0182 ms`** | **~228× mais rápido (`O(1)`)** |

> **Gargalo resolvido:** a varredura linear `O(R * P)` foi substituída pelo índice reverso `socketId -> { roomId, playerId }` em `backend/game/store/RoomStore.js`, estabilizando a desconexão em **~1,5–2,6 µs constantes** mesmo com 30.000 jogadores simultâneos, além de limpar automaticamente `timerId` e `gcTimerId` na exclusão da sala.

---

## 3. Tempo Real (Socket.IO — Concorrência, Latência & Payloads)

Cenário: **20 salas simultâneas × 4 jogadores = 80 clientes WebSocket reais**, executando 5 turnos por sala contra `backend/sockets/roomHandler.js`. No estado final, **todos os 80 clientes autenticam via JWT HS256 no handshake**.

| Métrica | Baseline (Sem Auth) | Pós-Refatoração (Com JWT HS256 + DTOs) | Delta |
| :--- | :---: | :---: | :--- |
| Tempo total do cenário (80 clientes, 100 turnos) | `220 – 230 ms` | `249 – 286 ms` | `+29–56 ms` (80 handshakes JWT reais) |
| RTT `create_room` (p50 / p95) | `2,58–2,96 ms` / `4,80–30,50 ms` | `3,61–3,78 ms` / `14,13–30,44 ms` | ~`+0,8 ms` com `crypto.randomBytes` + DTO |
| RTT `join_room` (p50 / p95) | `2,55–3,20 ms` / `6,17–6,29 ms` | `3,62–3,78 ms` / `6,59–7,16 ms` | Praticamente estável |
| RTT `start_game` (p50 / p95) | `2,43–2,90 ms` / `4,62–30,25 ms` | `3,56–3,65 ms` / `13,90–29,96 ms` | Estável |
| E2E `RENDA` broadcast p/ 4 clientes (p50 / p95) | `2,43–3,07 ms` / `5,35–5,74 ms` | `3,52–3,56 ms` / `5,63–6,03 ms` | Estável |
| E2E `TAXA` + consenso p/ 4 clientes (p50 / p95) | `10,37–14,14 ms` / `24,89–37,16 ms` | `14,48–15,10 ms` / `22,83–41,11 ms` | Estável |
| Event Loop Delay (média / p95 / p99) | `10,4–11,1 ms` / `11,1–11,6 ms` / `17,5–36,1 ms` | `10,7–11,1 ms` / `11,3–11,9 ms` / `18,2–28,9 ms` | Estável / cauda p99 menor |
| Payload médio `join_room:ack` | `406 bytes` (vazava `socketId`) | **`344 bytes`** (DTO sanitizado) | **-15,3%** e sem vazamento |
| Payload médio `game_started` / `action_executed_*` | `557 – 569 bytes` | `611 – 644 bytes` | Inclui `winner` e `publicDeadCards` consistentes |
| Salas residuais após desconexão dos 80 sockets | `0` | `0` | Zero vazamento |

---

## 4. Frontend & DevOps (Build, Bundle, Imagem Docker, Assets & Lint)

Medido em `frontend/` e `docker-compose.yml`.

| Métrica | Baseline (Antes) | Pós-Refatoração (Final) | Delta |
| :--- | :---: | :---: | :--- |
| Tempo de `npm run build` (Next.js Turbopack) | `4,80 s` (compilação `2,5 s`) | **`4,69 s`** (compilação **`2,3 s`**) | Mais rápido mesmo com Auth + modularização |
| Artefato de runtime no Docker (`node_modules` vs `.next/standalone`) | `450 MB` (`node_modules` completo, `root`, single-stage) | **`36 MB`** (`.next/standalone`, `USER node`, multi-stage) | **-92%** no runtime do contêiner |
| Bundle JS estático (`.next/static`) | `672,85 KB` raw / `198,93 KB` gzip | `697,95 KB` raw / `207,82 KB` gzip | `+8,89 KB` gzip (Auth + RBAC + `next/image` + 13 módulos) |
| Bundle CSS estático (2 arquivos) | `11,72 KB` raw / `2,40 KB` gzip | `12,70 KB` raw / `2,58 KB` gzip | `+0,18 KB` gzip |
| Assets em `public/images/` | `180 KB` + 5 arquivos `:Zone.Identifier` | `188 KB` (**0 arquivos lixo**) | Limpo |
| `npm run lint -- --max-warnings=0` (ESLint) | **Falha:** `1 erro` + `5 warnings` | **Passou: `0 erros`, `0 warnings`** | **100% limpo** |

---

## 5. Estrutura, Arquitetura, Testes & CI

| Indicador | Baseline (Antes) | Pós-Refatoração (Final) |
| :--- | :--- | :--- |
| Maiores arquivos (concentração de responsabilidade) | `page.js` (`898 L`), `roomController.js` (`637 L`), `roomHandler.js` (`564 L`) | `page.js` (**`135 L`**), `roomController.js` (**`11 L`**) / `GameFacade.js` (`365 L`), `roomHandler.js` (`419 L`) |
| Padrões de projeto & SOLID aplicados | Nenhum formal | `State` (6 estados), `Strategy` + `Template Method` (7 ações), `Observer` (`GameEventBus` + `RankingObserver`), `Façade`, `Factory`, `Adapter` + DIP |
| Autenticação & Autorização | Inexistentes (`reconnect_player` sequestrável, `blockScope`/troca sem checagem no servidor) | JWT `HS256` estrito (fail-fast `JWT_SECRET >= 32 bytes`), senhas `scrypt` + salt, RBAC `401`/`403` no CRUD completo do ranking, Socket.IO auth + anti-cheat |
| Diretórios de camadas vazios no backend | `dtos/`, `middlewares/`, `validators/` | **0 diretórios vazios** |
| `npm test` (backend) | Não configurado (`exit 1`) | **51 testes / 13 suítes (`node:test`) — 51 pass, 0 fail em 866 ms** |
| Pirâmide de Testes | `0/3` scripts quebrados (`MODULE_NOT_FOUND`) | **Unidade (6 suítes) + Integração HTTP & Socket.IO (2 suítes) + Fuzz Testing (1 suíte) + E2E Cypress (3/3 passando em 2 s com `data-cy`)** |
| Cobertura automatizada (`npm run test:coverage`) | Não medida (`0%`) | **85,87% linhas · 78,12% branches · 90,08% funções** (thresholds `>= 80%` linhas / `>= 75%` branches) |
| Integração Contínua (CI) | Inexistente | `.github/workflows/ci.yml` (testes + cobertura + lint `--max-warnings=0` + build standalone + smoke de benchmark) |

---

## 📈 Resumo da Evolução por Documento

1. **Checkpoint 1 — Doc 1 (DevOps: Docker, Compose, Persistência & REST):** multi-stage builds com `USER node` e `ENTRYPOINT` direto (`-92%` no runtime do frontend), `mongo:7.0` com volume nomeado `mongo_data`, healthchecks + limites Cgroups, remoção de URLs hardcoded e correção do contrato REST (`/api/health`, `400`/`404`/`500`/`503`).
2. **Checkpoint 2 — ZIP (`tutorial-rest-auth`: Autenticação & RBAC):** JWT `HS256` estrito + fail-fast `>= 32 bytes`, senhas com `scrypt`, RBAC `401`/`403` em todo o CRUD de ranking, DTOs sanitizados (`-15,3%` no `join_room:ack` sem vazar `socketId`), autenticação WebSocket, anti-sequestro no `reconnect_player`, validação server-side de `blockScope`/troca e tela de Login/Cadastro + ações Admin no frontend.
3. **Checkpoint 3 — Doc 3 (SOLID & Padrões de Projeto):** `State`, `Strategy`/`Template Method`, `Observer`, `Façade`, `Factory`, `Adapter`/DIP na persistência (eliminando hacks de `require.cache`), `RoomStore` com índice reverso `O(1)` (**~228×** mais rápido em 5.000 salas) e modularização SRP do frontend (`page.js` reduzido em ~87%, hooks `useGameSession` + `useRanking` separados).
4. **Checkpoint 4 — Doc 4 (Testes, Cap. 8) + Doc 1 Item 4 (CI):** pirâmide completa em `node:test` (51 testes AAA/FIRST com Mocks e Fuzz Testing), cobertura de **85,87% linhas / 78,12% branches / 90,08% funções**, ESLint com **0 erros e 0 warnings** (`next/image`), seletores `data-cy` + spec Cypress E2E e pipeline de CI no GitHub Actions.
