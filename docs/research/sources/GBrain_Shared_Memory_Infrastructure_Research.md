# Deep Technical Research: GBrain — Shared Long-Term Memory Infrastructure для SuperAgents OS

**Дата:** 2026-12-10 · **Объект исследования:** GBrain (`garrytan/gbrain`) · **Целевая система интеграции:** SuperAgents OS (`egilyad/ai-os-new`, v4.5.0) · **Язык:** русский
**Метод:** клон обоих репозиториев + два исследовательских агента (построчная верификация `файл:строка`) + **первичная проверка ключевых фактов автором** (глаголы протокола, benchmark-проигрыши, single-writer, trust-тиры, RRF, OpenCode-доки) + чтение DESIGN/SECURITY/proof/ENGINES/BOOTSTRAP-документации GBrain.

> **Уточнение по репозиторию (как в двух предыдущих отчётах):** ссылка из ТЗ `donikgilyad-a11y/ai-os-new-main` ведёт на «Gridpost» (клиент соцсетей). Настоящий SuperAgents OS — `github.com/egilyad/ai-os-new` (v4.5.0); все выводы о нашей системе подтверждены его кодом. Профиль окружения — из его `OPENCODE_PROFILE.md` (Windows 10, AMD E-350 2×1.6 ГГц, 11.6 ГБ RAM, OpenCode Desktop 1.19.4).

**Маркировка утверждений:** `[ФАКТ]` — проверено по исходникам (`файл:строка`); `[LAB-мин]` — подтверждено мини-экспериментом; `[ПРЕДЛОЖЕНИЕ]` — проектная рекомендация; `[UNVERIFIED]` — не подтверждено кодом/доком.

---

## 1. Executive Summary

**GBrain идентифицирован точно:** `github.com/garrytan/gbrain`, v0.60.832.0, MIT, «Postgres-native personal knowledge brain with hybrid RAG search» (`package.json:4`). Это НЕ нейросеть GBrain от GoodAI и НЕ одноимённый npm-пакет (авторы прямо предупреждают: «The `gbrain` package on npm is unrelated», `README.md`). Стек: Bun + TypeScript, PGLite (WASM-Postgres, keyless по умолчанию) или Postgres+pgvector, MCP (stdio/HTTP+OAuth) + CLI, 140 таблиц, 348 миграций, ~700 модулей ядра, TLA+-спецификации конкурентных протоколов, 480 файлов behavior-changes — это один из самых инженерно дисциплинированных репозиториев, которые мы исследовали.

**Главный вывод:** главная ценность GBrain для SuperAgents OS — **не его движок** (Postgres/PGLite непереносим в браузер, а бинарники выпускаются только под macOS/Linux — на Windows 10 пользователя GBrain нативно не запустится, `README.md:65`), а **пять переносимых архитектурных решений**, каждое из которых не зависит ни от модели, ни от провайдера, ни от СУБД:

1. **Замороженный Memory Protocol из 7 глаголов** (`recall, remember, entity, synthesize, forget, context_pack, delta`, `src/core/verbs.ts:42`, `docs/protocol/MEMORY_VERBS_v1.md`) — «контракт, на который может опираться любой harness так же, как любой Postgres-клиент опирается на wire-протокол», с тестом на соответствие сторонних реализаций (`gbrain protocol conformance`).
2. **Дисциплина keyless-деградации**: каждая функция точно определяет поведение без API-ключей — `remember/entity/recall/forget/context_pack/delta/search/backlinks/traverse/find_conflicts` работают **без единого LLM-вызова**; `synthesize` честно падает типизированной ошибкой; векторное плечо помечает результаты `facts_degraded: keyword_only_no_embedding_provider`. Это и есть рецепт «памяти, не зависящей от модели».
3. **6-уровневая решётка доверия** (`TRUST_TIERS`: user_confirmed 6 → external_untrusted 1, `src/core/trust/tier.ts:19-31`) с проставлением тира **триггером на записи** и `min_trust`-полом на чтение — плюс обязательный `provenance`-стринг в `remember` (≤500 символов, `verbs.ts:135-155`).
4. **Декларативные типизированные рёбра** из frontmatter (`FRONTMATTER_LINK_MAP`: person.company→works_at, meeting.attendees→attended и т.д., `link-extraction.ts:1609-1637`) + **расширяемые schema packs** — регекс-эвристики без LLM.
5. **Цикл консолидации** (lint→backlinks→sync→…→consolidate→purge, «Never DELETE», `src/core/cycle.ts:13-50`) с soft-delete + 72-часовым окном восстановления и tombstone-изъятием фактов.

**SuperAgents OS: диагностика (всё проверено кодом).** У нас уже есть сильные заготовки: RRF-фузия **k=60 — та же константа, что у GBrain** (`rag/hybrid-retrieval-service.ts:47,116` против `search/hybrid.ts:59`), кириллический BM25, SPO-триплеты с confidence, типизированные единицы знания (18 отношений), reviewState в frontmatter, доказательная цепочка crystals+provenance, HippoRAG-ассоциации. Но: **четыре несвязанных хранилища знаний** (wiki-brain / project-graph / topic-graph / memories — отдельные Dexie-БД без общих read-API), **hash-эмбеддинги 384-dim по умолчанию** (провайдерные выключены, `config-registry.ts:279-286`), **EventBus документированно lossy** (`event-bus.ts:237-254`) — все зеркала в графы fire-and-forget без реплея, **нет автоматической ингестии результатов агентов в wiki**, **внешний OpenCode не имеет ни одного инструмента памяти** (`cli/tasks-mcp-server.mjs` — только таски; `opencode.jsonc` — без memory-MCP).

**Рекомендация (MVP = Вариант B-lite):** не внедрять GBrain как продукт (Bun, macOS/Linux, Postgres-центричность — конфликт с нашими Dexie/IndexedDB и Windows-железом) и не заменять Wiki-Brain, а **реализовать наш собственный Memory Protocol** — те же 7 глаголов как MCP-инструменты над существующими хранилищами (единый Agent Memory Gateway), добавить trust-тиры + обязательный provenance в существующие таблицы (без новой БД), типизировать рёбра frontmatter-маппой в wiki-links (без третьей системы графов) и закрыть главный риск консистентности — **outbox-запись зеркал вместо lossy-событий**. Roadmap — 7 фаз (§12), MVP — фазы 1–3 (~3 недели), окупается уже тем, что внешний OpenCode-агент впервые получает читаемую/пишущую общую память.

---

## 2. Архитектура GBrain (по исходникам, [ФАКТ])

### 2.1 Идентификация, стек, окружение

| Атрибут              | Значение                                                                                                                                                                                                                                            | Доказательство                                                                               |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Репозиторий          | `github.com/garrytan/gbrain`                                                                                                                                                                                                                        | клон 2026-12-10                                                                              |
| Версия               | 0.60.832.0                                                                                                                                                                                                                                          | `VERSION`, `package.json`                                                                    |
| Описание             | «Postgres-native personal knowledge brain with hybrid RAG search»                                                                                                                                                                                   | `package.json:4`                                                                             |
| Лицензия             | MIT                                                                                                                                                                                                                                                 | `LICENSE`                                                                                    |
| Рантайм              | **Bun ≥1.4.4 (required)**, `engines.bun`; TS без сборки, `bun build --compile --bytecode`                                                                                                                                                           | `package.json` engines, `src/core/bun-floor.ts:1-31`                                         |
| Платформы бинарников | macOS Apple Silicon, Linux x86-64 glibc — **Windows нет**                                                                                                                                                                                           | `README.md:65`, `docs/INSTALL.md` («macOS or Linux»)                                         |
| MCP SDK              | `@modelcontextprotocol/sdk 1.32.1`; transports: stdio (8 МБ буфер) + Streamable HTTP (`/mcp`, OAuth/PKCE, DCR) + Unix CLI-socket                                                                                                                    | `mcp/stdio-lifecycle.ts:29-30`, `commands/serve-http-mcp.ts:11`, `mcp/http-transport.ts:395` |
| AI-провайдеры        | рецепты для anthropic/openai/voyage (дефолт `voyage-4`+`rerank-3-lite`)/google/groq/deepseek/mistral/moonshot/zhipu/minimax/nvidia/together/openrouter/perplexity/azure/dashscope/litellm + **ollama и llama-server (локально, keyless-семантика)** | `src/core/ai/recipes/` (`ollama.ts:16-26`)                                                   |
| Vendor               | postgres.js 3.4.9 **запатентован внутри репо** (отменяемые транзакции, pipelining, LIFO-пул, hardened TLS)                                                                                                                                          | `vendor/README.md:1-15`, `patches/postgres@3.4.9.patch`                                      |
| Rust                 | опциональный экспериментальный движок (off by default, `engine: 'rust'`), TLA+-проверенный                                                                                                                                                          | `rust/README.md:1-8`, `spec/tla/README.md:1-10`                                              |

**Ключевой продукт-принцип:** «Markdown на диске, индекс в Postgres/PGLite» (`README:188`): Git-репозиторий с Markdown — каноничная человеческая поверхность; БД — индекс; **write-through** означает, что memory-записи публикуются как правки Markdown-файлов (а `forget` отказывает при выключенном write-through, `persistence/memory-mutations.ts:513-514`).

### 2.2 BrainEngine — единая абстракция двух движков

`interface BrainEngine` (`src/core/engine.ts:1009`, 3701 строк интерфейсов) реализуют `PostgresEngine` (3920 строк) и `PGLiteEngine` (3550 строк); **общий SQL-слой** `engine-sql/<domain>.ts` (~80 модулей) даёт паритет, который гоняется e2e-тестом `test/e2e/engine-parity.test.ts`. Дискриминатор: `kind: 'postgres'|'pglite'|'rust'` + `capabilities` («спроси capabilities, а не ветвись по kind», `engine.ts:1011-1012`). `engine-factory.ts:12-18` — динамический импорт, чтобы WASM PGLite не грузился у Postgres-пользователей. `engine-open.ts` — **экспериментальная поверхность для встраивания GBrain в чужой процесс** (`embedded_core: true`, off by default; хост передаёт всё через settings, сам делает `initSchema()` — «connect is not a migration»).

Различия движков (`docs/ENGINES.md:25-56`): PGLite — single-process (kernel-lock, §8), pgvector-HNSW с WASM-потолком 2 GiB (~250–300K чанков, при превышении — отказ `pglite_vector_index_too_large` с автопадением в exact-scan), без RLS, WAL-авторемонт; Postgres — пул, RLS, HNSW без потолка, PgBouncer-friendly.

### 2.3 Что работает БЕЗ ключей, а что требует моделей (центральный вопрос ТЗ §1)

| Keyless (PGLite по умолчанию, ноль LLM)                                                                                                                                                                                                     | Требует внешних моделей                                                                                                                                                                                                                             |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `remember` (дедуп: cosine fast-path **выключен** без эмбеддингов → `degraded_dedup: true`), `forget`, `correct`                                                                                                                             | `synthesize` — жёсткая типизированная ошибка «synthesize needs an LLM… Meanwhile recall and entity work without one» (`verbs.ts:404-413`); при непустом gather — **extractive fallback** (цитаты без LLM, `synthesis_status:'extractive_fallback'`) |
| `recall` (факты — полностью; `question`/`query` — ранжирование keyword-only с пометкой `facts_degraded.reason=keyword_only_no_embedding_provider`)                                                                                          | векторное плечо search/query (ключ эмбеддингов ИЛИ локальный Ollama/llama-server)                                                                                                                                                                   |
| `entity` («Entity card, zero LLM»), `context_pack`, `delta`                                                                                                                                                                                 | rerank (ключ reranker'а или self-hosted llama-server/TEI)                                                                                                                                                                                           |
| `search`/`query` — настоящее Postgres FTS: `tsvector` (веса A/B через триггер `update_chunk_search_vector()`, `schema.sql:429-441`) + `websearch_to_tsquery` + `ts_rank`; CJK-сплиттер `gbrain_fts_input()`                                 | `extract_facts` из диалогов (без chat-модели возвращает `skipped: extraction_unavailable` + `agent_action` — инструкцию делать `remember` самому, `ops/facts.ts:77`)                                                                                |
| `get_backlinks`, `traverse_graph` (BFS через рекурсивный CTE), `find_conflicts` (**детерминированный, zero-LLM** — «атрибуты, где 2+ значения, свежее вперёд, с цитатами page#paragraph или fact», `ops/views.ts:68-93`), `entity_timeline` | ночные фазы цикла chronicle/dream-synthesize/enrich (без ключа — no-op с warning, `autopilot.ts:603-623`); quote-верификация синтезов                                                                                                               |
| типизация рёбер (регекс-эвристики, FRONTMATTER_LINK_MAP), дедуп людей/компаний (`--no-embed`, proof.md: 77/77 при 100% precision), trust/permissions/write-gate, git-sync + write-through, maintenance-цикл (LLM-фазы no-op)                |                                                                                                                                                                                                                                                     |

**Вывод для нас:** GBrain спроектирован так, что **вся память (запись, чтение, граф, доверие, изъятие) живёт без моделей**, а модели — только надстройка (синтез, семантика, извлечение из сырых диалогов). Это прямой ответ на ключевой вопрос ТЗ «как не привязать память к провайдеру»: протокол + индекс + граф — keyless; LLM — опциональный ускоритель каждого этапа.

### 2.4 Схема хранения (главные таблицы, `src/schema.sql` — 140 таблиц)

- `pages` (:99-140): `source_id+slug` UNIQUE, `type`, `page_kind` (markdown|code|image), **`compiled_truth`** (дистиллированное тело), `frontmatter JSONB`, `content_hash`, **`deleted_at` soft-delete + автопurga через 72 ч** (:120-124), `effective_date(+source)`, `generation BIGINT` + statement-level `page_generation_clock` для инвалидации кэшей, `database_only_reason`.
- `content_chunks` (:357-403): `chunk_text`, `embedding vector(1536)` (OpenAI) + `embedding_image vector(1024)` + `embedding_multimodal vector(1024)` (Voyage), **`search_vector TSVECTOR`**, код-чанки с `language/symbol_name/parent_symbol_path/doc_comment` (tree-sitter).
- `links` (:552-585): `link_type`, `link_source` (wikilink/frontmatter/mentions/derived), `link_kind` (plain|typed_ner), `resolution_type` (qualified|unqualified), **`assertion_tense` (present|past — временные рёбра!)**, UNIQUE NULLS NOT DISTINCT. Плюс `wanted_links` — ссылки на несуществующие цели (автосоздание заготовок).
- `facts` (миграция v045): `kind` CHECK (event|preference|commitment|belief|fact|idea), `visibility`, **`valid_from/valid_until/expired_at`**, `superseded_by`, `consolidated_at/consolidated_into`, `source` (provenance), `confidence`, embedding+HNSW, **trust_tier/write_origin проставляются BEFORE ROW-триггером** `gbrain_stamp_trust_tier`.
- Надстроечные: `belief_events` (append-only ledger с state-hashes, `schema.sql:3729-3759`), `write_gate_receipts/holds` (:3616-3660 — карантин страниц), `fact_purges`/`fact_withdrawals` (tombstones), `pinned_questions`, `page_versions`, `minion_jobs/minion_inbox` (фоновая очередь), `gbrain_cycle_locks` (row-lock цикла).

### 2.5 Hybrid Search — точный конвейер

`src/core/search/hybrid.ts:1082-1180` (именованный порядок из заголовка): request → векторное плечо (модальности+расширение) → лексические плечи → реляционное плечо → **RRF-фузия (`RRF_K=60`, score = Σ 1/(60+rank))** → нормализация → пост-фузионные бусты (backlink `1+k·ln(1+n)` с **демпфированием хабов** `1/(1+((n-1)/H)²)`, salience, recency, title, supersede-downrank, граф-сигналы) → дедуп → rerank+pin. Keyless: `searchWithoutEmbeddings`/`searchVectorFallback` (:1122-1130). Чанкинг: рекурсивный 5-уровневый, **300 слов / 50 overlap**, жёсткие потолки 6000 символов и токен-кэп против 8192; contextual-retrieval-префикс добавляется **just-in-time при эмбеддинге**, канонический `chunk_text` не меняется. Ранжирование фактов: «cosine + term share + 0.1 когда датировано» (`fact-relevance.ts:18,811`).

### 2.6 Trust, Provenance, Permissions ([ФАКТ])

- **6 тиров** (§1) с rank 6→1; эффективный тир пишущего вычисляет `effectiveWriteTrust`, в БД попадает через транзакционно-локальные `gbrain.write_trust_tier`/`write_origin`, **клампится BEFORE ROW-триггером** — агент не может «поручить» себе user_confirmed; `content_origin: 'user_said'` **никогда** не даёт авторитета владельца (`tier.ts:134-136`). Пол `min_trust` — на каждой операции чтения и на каждого OAuth-клиента (`trust/min-trust.ts:1-5`).
- **Provenance**: `remember` требует непустой `provenance` ≤500 символов (`verbs.ts:135-155`); цитаты в ответах — `[slug]`/`[slug#row]` (regex в `think/cite-render.ts:18-58`), структурные `citations[]` source-qualified; «цитаты, не найденные в evidence, разкавычиваются и помечаются [unverified]» (`verbs.ts:814`). Страницы, написанные машиной, несут `provenance: "generated"`.
- **Forget-правило доверия**: удалённый (remote) вызывающий не может забыть факт **довереннее его собственных записей** (`memory-mutations.ts:470-480`).
- **Permissions**: OAuth-скоупы (`read|write|admin|agent|memory_confirm|known_names…`, `core/scope.ts:22-33`), пер-source доступы, `federated_read TEXT[]`, fence-операции для bounded-клиентов, «remote видит только world-visibility факты» (`worldOnlyFacts(ctx.remote)`, `ops/facts.ts:376-377`), frontmatter `access: private` + папочные правила; PGLite без RLS, Postgres с RLS.
- **Write Gate** (#5575): блокирующий детектор над pages/facts — вердикты flag/quarantine, карантин скрыт от remote-читателей.

### 2.7 Фоновые pipelines: minions и цикл

«Minions» — долговременная очередь заданий (`minion_jobs/minion_inbox`, 40+ хендлеров: embed, extract-ner, enrich, backlinks, orphans, purge, reindex, lint-fix, facts-absorb, connector-sync…, `core/minions/`), с **лейнами** (длинные задания не морят короткие, `minions/lanes.ts:17-36`), backoff, idempotency, quiet-hours, LLM-halt-cooldown, и **agent-лейном** `submit_agent/get_agent_job` (агентный луп в локальном процессе, требует OAuth `agent`-скоуп). **Maintenance-цикл** (`cycle.ts:13-50`): ~30 фаз (lint → backlinks → sync → fence_repair → content_repair → unindexed_files → synthesize → extract → extract_atoms → … → consolidate → … → claim_conflicts → chronicle → embed → orphans → purge…), вход — `gbrain dream` (cron) / `gbrain autopilot` (демон) / minion-хендлер; координация: Postgres row-lock `gbrain_cycle_locks` TTL 30 мин (работает через PgBouncer) или PGLite file-lock `~/.gbrain/cycle.lock` PID+mtime. **Consolidate: «cluster unconsolidated facts per (source_id, entity_slug); mark consolidated_at/consolidated_into. Never DELETE»** (`cycle.ts:173-181`).

## 3. Сравнение GBrain ↔ Wiki-Brain (и остальная память SuperAgents OS)

### 3.1 Реальность SuperAgents OS: пять хранилищ, ноль общих интерфейсов [ФАКТ]

| Хранилище         | Dexie-БД                                                  | Ключевая схема                                                                                                                                                                                                              | Роль                                                                                                                                          |
| ----------------- | --------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| **Wiki-Brain**    | отдельная `aios-wiki-brain` (`wiki-brain-dexie.ts:14-17`) | v3: `pages ('id, &slug, [frontmatter.type], frontmatter.updatedAt, *frontmatter.tags, sha256')`, `links`, `sources (sha256-дедуп)`, `queue`, `issues`, `log`; v2 `+wikiEmbeddings`; v3 `+knowledgeUnits/knowledgeRelations` | LLM-вики: analyze (SPO-триплеты+confidence) → generate (Karpathy-паттерн) → persist; чанкер 3200/200; BM25-кириллица; reviewState frontmatter |
| **Memory-mesh**   | главная `super_agents_os_v4`                              | `memories ('id, content, [metadata.source], [metadata.type], [metadata.timestamp]')`                                                                                                                                        | 7 типизированных сторов (episodic 10k, semantic 100k…), Orama в worker, Ebbinghaus-реранк, maxEntries 1000                                    |
| **Project Graph** | отдельная `aios-project-graph`                            | `nodes/edges` c 15 kinds, 18 relations, `validFrom/validTo`, strength                                                                                                                                                       | проекция из событий (включая `WIKI_PAGE_WRITTEN` → `knowledge`-узел)                                                                          |
| **Topic Graph**   | отдельная `aios-topic-graph`                              | topics/claims/concepts/relations/evidence/conflicts                                                                                                                                                                         | SimHash64-дедуп, LLM-верификация противоречий                                                                                                 |
| **Persona/LT**    | главная                                                   | `ltMemories ('id, ownerId, tier, createdAt')` + `memoryLinks`, `sharedContexts/contextEntries`                                                                                                                              | HippoRAG-PPR ассоциативная память чата                                                                                                        |

Разрывы: (1) **ни одного общего read-API** между БД; (2) `WikiBrainMcpServer` (`wiki-brain-mcp-server.ts:27`, инструменты wiki.search/read_page/graph_query/add_knowledge_unit) **не смонтирован ни в одной фазе** — неживой код `[UNVERIFIED как смонтированный]`; (3) гибрид на wiki **заявлен контрактом** (`wiki-query.service.ts:16` `mode:'hybrid'`), но реализация различает только semantic-only vs BM25 (`wiki-query.service.ts:31-34`); (4) `graphIn/graphOut` frontmatter-поля всегда 0; (5) assistant-контекст собирается из wiki+memory вручную с бюджетом 12 000 символов (`assistant-service.ts:312`).

### 3.2 Сравнительная таблица (ТЗ §2: реализовано / частично / отсутствует)

| Возможность                   | GBrain [файл:строка]                                                               | SuperAgents OS [файл:строка]                                                                                                                                        | Что можно улучшить                                                                                              |
| ----------------------------- | ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Markdown-память + frontmatter | ✅ pages+frontmatter JSONB, git-sync, write-through в файлы                        | 🟡 wiki-pages + hand-rolled YAML; FSAA-vault export/import 30с (`wiki-vault-sync.service.ts:195`)                                                                   | перенять write-through-принцип: запись памяти = правка Markdown                                                 |
| Полнотекстовый поиск          | ✅ Postgres tsvector+ts_rank (взвешенные A/B), CJK                                 | 🟡 самописный BM25 k1=1.2/b=0.75 с **кириллическим** токенайзером (`rag/bm25-service.ts:15,30-31`); Orama — только в worker памяти                                  | сохранить BM25 (уже хорош для RU), добавить веса полей A/B как у GBrain                                         |
| Векторный поиск               | ✅ pgvector HNSW + потолки + fallback                                              | 🟡 **hash-384 по умолчанию** (`default-embedding-service.ts:31`), провайдерные выключены (`config-registry.ts:279-286`), косинус — полный in-memory скан            | включить провайдерные эмбеддинги опционально; хранить вектор при записи (сейчас ленивое пере-эмбеддингирование) |
| Hybrid Search                 | ✅ RRF K=60 + бусты + hub-dampening + rerank                                       | ✅ **RRF K=60 уже есть** в RAG (`hybrid-retrieval-service.ts:47,116`), но не на wiki; reranker есть, не подключён по умолчанию (phase54:27)                         | применить существующую RRF-фузию к wiki-search — почти бесплатное улучшение                                     |
| Типизированный граф           | ✅ link_type+assertion_tense, schema packs, wanted_links                           | 🟡 knowledgeRelations (18 типов, `types.ts:127-146`), project-graph 18 relations + validFrom/To; но wiki-links без типов (`kind: wikilink/mention/citation` только) | добавить FRONTMATTER_LINK_MAP-маппу в wiki-link-экстракцию — типизация без LLM                                  |
| Wikilinks + backlinks         | ✅ get_backlinks, wanted_pages, basename-index                                     | 🟡 links-таблица + `linksTo`-запрос (`store.dexie.ts:90-92`) — единственный механизм; «backlink» нигде больше                                                       | облагородить: backlink-буст в ранжировании (паттерн GBrain `hybrid.ts:280-298`)                                 |
| Временность фактов            | ✅ valid_from/until, assertion_tense past/present, known-as-of                     | 🟡 validFrom/validTo только в project-graph-рёбрах; в wiki — нет                                                                                                    | добавить валидность в knowledgeUnits                                                                            |
| Конфликтующие факты           | ✅ find_conflicts zero-LLM + claim-conflicts фаза + correct                        | 🟡 wiki-contradiction-detector; topicConflicts; Open Question в памяти                                                                                              | объединить: детерминированный скан по (атрибут, сущность) как GBrain                                            |
| Провенанс                     | ✅ обязательный provenance в remember; citations [slug#row]; attribution-триггеры  | 🟡 sha256 источников, provenanceNodes/Edges для синтеза, crystals originId; в memories — только source-стринг                                                       | сделать provenance **обязательным полем** пути записи памяти                                                    |
| Trust-метки                   | ✅ 6 тиров, клампинг триггером, min_trust-пол                                      | ❌ trustScores-таблица есть, но не применяется к памяти                                                                                                             | главный перенос: решётка тиров + минимальный порог на чтение                                                    |
| Memory Permissions            | ✅ скоупы, worldOnlyFacts, write-gate, fences                                      | ❌ namespaces — фильтры без enforcement («roleId not enforced automatically», wiki-memory-audit.ts:106)                                                             | ACL на глаголах remember/recall                                                                                 |
| Дедуп                         | ✅ cosine fast-path + classifier; SimHash — нет                                    | 🟡 sha256 источников; SimHash64 в topic-graph (Hamming≤12); id = content-hash в памяти                                                                              | добавить дедуп на уровне фактов/единиц, не только источников                                                    |
| Консолидация                  | ✅ цикл ~30 фаз, «Never DELETE», consolidate+consolidated_into                     | 🟡 MemoryOrchestrator.consolidateAll + LLM-сводки; wiki-decay (180 дней) — только скоринг                                                                           | перенять «mark, never delete» + ночные фазы как cron                                                            |
| Forget/withdrawal             | ✅ fact-expiry + tombstones + 72h soft-delete + семантический ревью овернайт       | 🟡 memory.delete без истории; wiki page deleted без окна восстановления                                                                                             | tombstone + окно восстановления                                                                                 |
| Conversation ingestion        | ✅ capture → inbox-страница; extract_facts (LLM) или agent_action-фолбэк           | 🟡 chat autoStore (каждое сообщение, importance 0.5); **агентные результаты не инжестятся автоматически**                                                           | главный разрыв: инжестия результатов агентов                                                                    |
| Доступ внешних агентов (MCP)  | ✅ 7 глаголов + 199 инструментов, поверхности verbs/core/starter/full, --advertise | ❌ для внешних: только task-tools; memory-MCP (`memory://` resources) — только внутренний                                                                           | второй главный перенос: memory-MCP для OpenCode                                                                 |
| Синтез с цитатами             | ✅ runThink: gather→compose, gaps, [unverified], cost                              | ✅ синтез есть (SynthesisEngineService, crystals), но без цитатной дисциплины                                                                                       | цитатная дисциплина + gaps-репорт                                                                               |
| Параллельная запись           | ✅ Postgres: пул+RLS+lease; PGLite: single-writer + форвардинг                     | 🟡 Dexie rw-транзакции точечно; EventBus lossy; кэши по вкладкам независимы                                                                                         | outbox-паттерн вместо fire-and-forget (§7)                                                                      |
| Бенчмарки                     | ✅ docs/proof.md: 10 побед/6 честных проигрышей, судьи kappa≥0.83                  | ❌ нет eval-суита для памяти                                                                                                                                        | перенять eval-методологию (§9)                                                                                  |

### 3.3 Самые поучительные отличия

1. **«Never DELETE» против нашей атомарной замены страниц.** GBrain никогда не уничтожает факты: superseded/consolidated_into/expired_at + tombstones. У нас wiki-commit заменяет страницу целиком, memory.delete — физическое удаление. Для «памяти агентов» разница принципиальна: agent не должен уметь стирать чужую работу — только дожимать (supersede).
2. **Trust как триггер, а не фильтр записи.** У GBrain тир проставляется на INSERT в зависимости от писавшего и клампится — «плохой» писатель не может поднять себе тир. У нас тегов доверия нет вовсе.
3. **Keyless как проектная дисциплина.** Каждый API GBrain отвечает на вопрос «что будет без ключей» — типизированной деградацией с флагом в ответе. Наши API такой семантики не имеют.
4. **Frozen wire protocol + conformance-тест.** GBrain вынес память в протокол (как Postgres wire) и тестирует **чужие** реализации на соответствие. Наша память — внутренние сервисы без стабильного контракта.

## 4. Shared Memory Architecture (ТЗ §3)

### 4.1 Сценарий «сквозной памяти» (трассировка по реальным механизмам)

**Постановка:** OpenCode Agent реализует фичу и фиксирует техническое решение. Research Agent должен найти его. Debate Agent использует в споре. Synthesis Agent обновляет знания. Coding Agent берёт обновлённый контекст. Всё — на разных моделях.

```mermaid
sequenceDiagram
    participant OC as OpenCode Agent<br/>(mercury-3, внешний)
    participant GW as Agent Memory Gateway<br/>(memory-mcp, stdio)
    participant MP as Memory Protocol<br/>(7 verbs)
    participant WB as Wiki-Brain<br/>(Dexie, pages/links)
    participant RG as Research Agent<br/>(gemini-3.1-flash)
    participant DE as Debate Agent<br/>(пер-модельный состав)
    participant SY as Synthesis Agent
    participant CD as Coding Agent<br/>(opus/gpt)
    OC->>GW: remember{fact, provenance:"commit a1b2c3:<br/>tasks/T-12: choose worktree-per-agent", entity:"memory-architecture"}
    GW->>MP: доверие=agent_written(3), дедуп, write-through
    MP->>WB: knowledgeUnit + wiki-page patch + links(worktree→memory-architecture)
    RG->>GW: recall{question:"how do we isolate agents?", min_trust:3}
    GW-->>RG: факты+цитаты [slug#row], provenance=origin, флаги деградации
    DE->>GW: recall{entity:"memory-architecture"} + context_pack{session}
    GW-->>DE: entity-card: aka, summary, открытые threads, рёбра
    SY->>GW: synthesize (через существующий SynthesisEngineService)
    SY->>SY: crystals:originId=synthesis://id, confidence
    SY->>MP: правильнее supersede факта, а не правка
    CD->>GW: context_pack{session:"task-T-13"} + recall по entity
    GW-->>CD: собранный контекст ≤ бюджета (12k chars, assistant-service.ts:312)
```

**Модель-независимость** гарантируется тем, что: (а) в хранилище нет ничего от конкретной модели — только текст, provenance-стринги, тир, векторы (пересчитываемые); (б) глаголы — чистые контракты; (в) эмбеддинги — опциональное плечо с флагом деградации; (г) хеш-эмбеддинги (384-dim, `default-embedding-service.ts:31`) уже сейчас провайдер-независимы — общая база ищется и без ключей (только хуже по семантике).

### 4.2 Архитектура: Agent Memory Gateway над существующими хранилищами [ПРЕДЛОЖЕНИЕ]

Принцип из ТЗ соблюдён: **не создаём ни вторую OS, ни вторую Wiki-Brain, ни третью систему графов** — один новый сервисный слой (Gateway) реализует протокол поверх того, что есть, и добавляет ровно две новые Dexie-таблицы (тиры+provenance — как поля существующих строк, tombstones — новая таблица).

- **Kernel → Services → Panels:** Gateway — Service в kernel (`src/kernel/services/memory-protocol/`), реестрация ленивым factory в новой фазе `phase115-memory-protocol.ts` (по образцу phase72/81); панель — вкладка в существующую WikiBrainPanel (UI доверия: тир-фильтр, журнал withdrawals).
- **Куда пишут агенты:** `remember` → (a) knowledgeUnit в wiki-brain (SPO с confidence уже есть) + (b) memory-mesh entry (source='protocol', важно для t-search) + (c) при `write_through` — Markdown-правка в attached vault (FSAA уже умеет писать, `wiki-vault-sync.service.ts:225-234`).
- **Откуда читают:** `recall` = существующая RRF-фузия (перемножить на wiki-коллекцию) + memory-mesh; `entity` = карточка из wiki-links + knowledgeUnits; `context_pack` = ассемблер по образцу `assistant-service.ts:160-324` (уже собирает wiki+memory+graph — формализовать его как глагол).
- **Trust:** новое поле `trustTier` на knowledgeUnits/memories/crystals + `provenance` обязателен в Gateway API; min_trust — параметр recall; на UI — «проверено пользователем» кнопка (tir→user_confirmed).

## 5. Memory Protocol Specification (ТЗ §5) [ПРЕДЛОЖЕНИЕ на базе [ФАКТ]-контракта GBrain]

### 5.1 Почему стоит принять протокол GBrain, а не изобретать свой

`docs/protocol/MEMORY_VERBS_v1.md` — «контракт, на который любой harness может опираться, как любой Postgres-клиент на wire-протокол — и контракт, который любая ДРУГАЯ память может реализовать и сертифицировать (`gbrain protocol conformance --target <endpoint>`)». Приняв те же глаголы, мы получаем: совместимость с экосистемой (Claude Code, Codex, OpenCode, ChatGPT документированы GBrain), готовый дизайн вырожденных случаев (деградация без ключей) и путь миграции: если однажды понадобится настоящий GBrain-сервер (на VPS, не на E-350), наши агенты не заметят подмены — тот же протокол. Изменения против v1: `synthesize` у нас делегирует существующему `SynthesisEngineService` (не требует своего LLM-ключа — использует LLMRegistry с фолбэками), `entity` строится из wiki-links вместо pages-таблицы.

### 5.2 TypeScript-интерфейсы (ядро)

```typescript
// src/kernel/contracts/memory-protocol/types.ts
export const MEMORY_PROTOCOL_VERSION = 1;
export const VERB_NAMES = [
  'recall',
  'remember',
  'entity',
  'synthesize',
  'forget',
  'context_pack',
  'delta',
] as const;
export type MemoryVerb = (typeof VERB_NAMES)[number];

// Решётка доверия — перенос TRUST_TIERS (gbrain tier.ts:19-31), 6→1
export type TrustTier =
  | 'user_confirmed'
  | 'operator_curated'
  | 'tool_observed'
  | 'agent_written'
  | 'unknown'
  | 'external_untrusted';
export const TRUST_TIER_RANK: Record<TrustTier, number> = {
  user_confirmed: 6,
  operator_curated: 5,
  tool_observed: 4,
  agent_written: 3,
  unknown: 2,
  external_untrusted: 1,
};

export interface MemoryActor {
  // кто обращается — от человека до внешнего CLI
  kind: 'user' | 'agent' | 'tool' | 'external';
  id: string; // agentId / userId / clientId
  sessionId?: string;
  model?: string; // только метаданные, НЕ ключ к хранению
}
export interface Provenance {
  // обязательный (как у GBrain в remember)
  origin: string; // 'task:T-12', 'debate:d-33', 'wiki:slug', 'git:a1b2c3'
  cite?: { slug: string; anchor?: string }; // [slug#row]-аналог
  capturedAt: string;
}
export interface RememberInput {
  fact: string; // ≤ 8000 (наш MAX_CONTENT_CHARS, memory-mcp-server.ts:22)
  provenance: Provenance; // REQUIRED — отклонять zod'ом
  entity?: string; // canonical slug ('memory-architecture')
  kind?: 'event' | 'preference' | 'commitment' | 'belief' | 'fact' | 'idea';
  visibility?: 'world' | 'private';
  replaces?: string; // factId → supersede, не delete
  validFrom?: string;
  validUntil?: string;
  confidence?: number; // 0..1 — уже есть в SPO-анализе wiki
}
export type RememberStatus =
  'inserted' | 'duplicate' | 'superseded' | 'degraded_dedup';
export interface RememberResult {
  status: RememberStatus;
  factId: string;
  trustTier: TrustTier;
  degraded?: { reason: 'keyword_only_no_embedding_provider' };
}

export interface RecallInput {
  query?: string; // вопрос — ранжирование
  entity?: string;
  since?: string;
  sessionId?: string;
  minTrust?: TrustTier; // пол на чтение (default 'unknown')
  budgetTokens?: number;
  budgetPolicy?: 'facts_first' | 'query_first';
  namespace?: { agentId?: string; projectId?: string }; // существующие фильтры memory-search-utils.ts:33-77
}
export interface RecalledFact {
  factId: string;
  fact: string;
  entity: string;
  kind: string;
  trustTier: TrustTier;
  provenance: Provenance;
  score: number;
  evidence?: { slug: string; quote: string }[];
  supersededBy?: string;
  validUntil?: string; // temporal-семантика на чтении
}
export interface RecallResult {
  facts: RecalledFact[];
  degraded?: { reason: string }; // keyless-деградация
  citations: { slug: string; anchor?: string }[];
}

export interface EntityCard {
  // 'entity card, zero LLM' — из wiki-links/knowledgeUnits
  slug: string;
  aka: string[];
  summary?: string;
  openThreads: string[];
  edges: { to: string; relation: string; tense?: 'present' | 'past' }[];
  backlinkCount: number;
  activeFactCount: number;
  referencedBy: string[];
}

export interface SynthesizeInput {
  question: string;
  minTrust?: TrustTier;
  gatherBudget?: number;
}
export interface SynthesizeResult {
  answer: string;
  sources: string[];
  citations: { slug: string; anchor?: string }[];
  gaps: string[];
  status: 'composed' | 'extractive_fallback'; // GBrain: fallback без LLM
  cost?: { model: string; inputTokens: number; outputTokens: number };
}

export interface ForgetInput {
  factId: string;
  reason: string; // координированное изъятие
  actor: MemoryActor;
} // GBrain-правило: actor не может забыть факт довереннее себя (memory-mutations.ts:470-480)
export interface ContextPackInput {
  sessionId: string;
  actor: MemoryActor;
  includeProfile?: boolean;
}
export interface DeltaInput {
  cursor?: string;
  since?: string;
} // change-feed для длинных сессий
```

### 5.3 API, MCP-инструменты и EventBus-события

```typescript
// src/kernel/services/memory-protocol/memory-gateway.service.ts
export interface IMemoryGateway {
  remember(inp: RememberInput, actor: MemoryActor): Promise<RememberResult>;
  recall(inp: RecallInput, actor: MemoryActor): Promise<RecallResult>;
  entity(
    slug: string,
    actor: MemoryActor,
  ): Promise<EntityCard | { found: false; near: string[] }>;
  synthesize(
    inp: SynthesizeInput,
    actor: MemoryActor,
  ): Promise<SynthesizeResult>;
  forget(
    inp: ForgetInput,
  ): Promise<{ withdrawn: boolean; tombstoneId: string }>;
  contextPack(inp: ContextPackInput): Promise<AssembledContext>; // бюджет 12k (assistant-service.ts:312)
  delta(
    inp: DeltaInput,
    actor: MemoryActor,
  ): Promise<{ cursor: string; changes: Change[] }>;
}
```

**MCP-инструменты** (в существующий `memory-mcp-server.ts` + новый stdio-сервер для внешних агентов, по образцу `cli/tasks-mcp-server.mjs`, чтобы OpenCode подключал его через `opencode.jsonc`): `memory.remember`, `memory.recall`, `memory.entity`, `memory.synthesize`, `memory.forget`, `memory.context_pack`, `memory.delta` — имена аналогичны существующим `memory.search/store/recall` (`memory-mcp-server.ts:87-167`), чтобы внутренние вызовы не ломались.

**EventBus-события** (регистрация в существующий event-registry, группа knowledge):

```
memory:fact:remembered   { factId, entity, trustTier, actorId }
memory:fact:superseded   { factId, byFactId }             // «Never DELETE»
memory:fact:withdrawn    { factId, tombstoneId, reason }   // forget
memory:conflict:found    { entity, attribute, factIds[] }   // детерминированный find_conflicts
memory:pack:assembled    { sessionId, tokens, sources }     // телеметрия контекста
```

Замечание о событиях: EventBus у нас lossy по контракту (`event-bus.ts:237-254`) — потому **события только уведомляют, а консистентность обеспечивается outbox-записью** (§7.3), не подписками.

## 6. Memory Graph: объединение, а не третья система (ТЗ §6)

[ПРЕДЛОЖЕНИЕ] Единый граф не строим — **прокладываем мосты между тремя существующими** так, чтобы рёбра стали типизированными и временными на манер GBrain, без дублирования узлов:

1. **Типизация wiki-links через FRONTMATTER_LINK_MAP** (перенос `link-extraction.ts:1609-1637`): декларативная маппа в контракте wiki (`field → (pageType, edgeType, direction)`): `decision.implements→implements`, `decision.supersedes→supersedes` (уже есть в project-graph relations!), `page.sources→cites`, `meeting.attendees→attended`, `task.relates→connected_to`. Регекс-экстракция при ingest/write-through — ноль LLM. Существующие 18 отношений knowledgeUnits — канонический словарь типов рёбер (`types.ts:127-146`).
2. **Временность:** `assertion_tense`-аналог — поля `validFrom/validUntil` уже есть в project-graph-рёбрах (`project-types.ts:197-211`); добавляем их в knowledgeUnits + supersede-цепочки (supersededBy) для «изменившихся фактов» — это закрывает главный проигрыш GBrain («quietly changed facts 29.7% vs 53.6%», `proof.md:21,67`) — у нас будет та же слабая сторона, если не хранить историю замен.
3. **Backlinks + traversal:** wiki `linksTo` (`store.dexie.ts:90-92`) уже даёт обратные ссылки; добавляем `traverse` над wiki-links (BFS глубина ≤4 — параметры уже есть в `wiki-query.service.ts:84-110`) с типами рёбер и temporal-политикой «на дату» (valid-time read, паттерн `ops/known-as-of.ts`).
4. **Project Graph остаётся проекцией** (не хранилищем памяти): outbox-гарантия вместо fire-and-forget для `WIKI_PAGE_WRITTEN`-зеркалирования (сейчас потерянное событие = потерянный узел графа навсегда).
5. **Topic Graph остаётся исследовательским** контуром: его claims→knowledgeUnits-мост (одна функция `claimToKnowledgeUnit`) — чтобы верифицированные claim'ы становились фактами общей памяти с provenance 'topic-graph'.

## 7. Multi-agent Concurrency (ТЗ §7)

### 7.1 Ограничения GBrain [ФАКТ]

- **PGLite — single-writer by design**: «Only one process opens a PGLite brain at a time» (`docs/ENGINES.md:82-84`); ядро — kernel-lock с native-аддоном, marker-файлом `<dataDir>.gbrain-owner.json`, 30-секундным таймаутом/heartbeat, реапинг мёртвых владельцев с детекцией PID-reuse; ошибки типизированы `pglite_busy (timeout|live_serve|legacy_owner_unverified)`.
- **Пока `serve` жив — CLI форвардит** (все чтения и `put`/`remember` пересылаются в резидентный сервер; админ-команды отказывают с `pglite_busy (live_serve)`) — т.е. модель PGLite: ровно **один** процесс-владелец, остальные — клиенты.
- **Postgres-режим**: пул + RLS + row-lease (`gbrain_cycle_locks` TTL 30 мин, обновляемый, `LockStolenError`) + пер-джоб lease + TLA+-спецификации drain-lease/refresh-barrier с mutant-тестингом.
- **Вывод**: GBrain сам честно говорит — для десятков параллельных писателей нужен Postgres или один общий HTTP-сервер.

### 7.2 Наша реальность [ФАКТ]

Dexie/IndexedDB: браузерная вкладка — уже «один процесс» с гарантиями IndexedDB-транзакций; наши точки гонки другие: (а) EventBus lossy ⇒ зеркала fire-and-forget; (б) memory-cache и Orama-индекс — in-memory копии по вкладкам без синхронизации (CrossTabStateSync синхронизирует только настройки/чаты); (в) wiki-puts не транзакциональны (crash между страницей и эмбеддингом — лечится пере-эмбеддингом, `wiki-search-adapter.ts:188-204`); (г) внешние писатели (OpenCode) идут через REST sync-server `:3001` — там `/api/tasks/next` уже делает атомарный claim с lockedBy.

### 7.3 Архитектура для десятков агентов [ПРЕДЛОЖЕНИЕ]

1. **Single-writer в браузере = Gateway-сервис** (аналог резидентного `gbrain serve`): все `remember/forget` идут через единую очередь Gateway (promise-chain mutex уже есть — паттерн `memory.worker.ts:251-258`), записывает Dexie-транзакцией `rw!` — страницы+links+units одним атомарным набором.
2. **Outbox вместо событий**: зеркала (project-graph node, provenance, memory-mesh) пишутся в той же транзакции в таблицу `memoryOutbox ('++id, status, createdAt')`; воркер-проекция (в существующем scheduler, паттерн `task-lock-sweeper-service.ts`) забирает и помечает done — упавший mirror догоняется, реплей бесплатный. Это прямой ответ на «потерянное событие = потерянный граф».
3. **Внешние агенты — через REST-гейт синхронизации** (`:3001`, добавив `/api/memory/*` в `tasks-router.mjs`-стиле): claim-семантика как в `/api/tasks/next` — сериализация бесплатно; OpenCode→MCP stdio→REST→sync-очередь→Dexie той же вкладки (наш предыдущий research: sync-server уже зеркало AGEMS; расширяем до memory).
4. **Идемпотентность**: factId = content-hash (уже так в memory-engine, `memory-engine.ts:561`) + `replaces`-цепочки делают повторную доставку безопасной (дедуп по статусу duplicate).
5. **Не нужен Postgres** (соблюдение §11 ТЗ): IndexedDB-транзакции + единая точка записи + outbox дают consistency-one-writer, а «десятки агентов» у нас — десятки **читателей** (read-write ratio памяти ≈ 20:1) — чтения же у Dexie масштабируются свободно.

## 8. Memory Lifecycle: 13 этапов (ТЗ §4)

| #   | Этап                    | Реализация [ПРЕДЛОЖЕНИЕ]                                                                              | Основа в коде SuperAgents OS                                                                    | Паттерн GBrain                             |
| --- | ----------------------- | ----------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | ------------------------------------------ |
| 1   | Ingestion               | Gateway.remember + task-completion hook (`agentExecutions` → listener) + chat autoStore + debate-sync | `wiki-ingest.service.ts:151-180`, `chat-send-message.ts:177-198`, `debate-knowledge-sync.ts:20` | capture→inbox, conversation-parser         |
| 2   | Normalization           | zod-схемы протокола, slug-нормализация entity                                                         | `wiki-edit.service.ts` slug-валидация                                                           | pages.slug+frontmatter JSONB               |
| 3   | Deduplication           | content-hash id + cosine fast-path при включённых эмбеддингах; `degraded_dedup:true` иначе            | `memory-engine.ts:561` computeId; sha256 источников                                             | cosine+classifier, 77/77 keyless-дедуп     |
| 4   | Entity Extraction       | уже есть в analyze (LLM); keyless-режим: frontmatter-маппа + regex-NER                                | `ingest-analyze.operation.ts:43`                                                                | infer_entity (точное упоминание, zero LLM) |
| 5   | Relationship Extraction | FRONTMATTER_LINK_MAP + SPO-триплеты analyze                                                           | `wiki-triplet.service.ts:50`, 18 отношений                                                      | link_type+inference.regex, schema packs    |
| 6   | Indexing                | BM25 (уже) + вектор при записи (не лениво) + links-индексы                                            | `wiki-search-adapter.ts`                                                                        | tsvector-триггер, HNSW                     |
| 7   | Retrieval               | RRF k=60 (перенести на wiki) + фильтры namespace                                                      | `hybrid-retrieval-service.ts:40-66`                                                             | гибрид с 6 плечами                         |
| 8   | Recall                  | глагол recall: факты+ранжирование «cosine+term+0.1 dated»                                             | `memory-search-utils.ts:5-14` Ebbinghaus-реранк                                                 | `fact-relevance.ts:18,811`                 |
| 9   | Synthesis               | synthesize → SynthesisEngineService + цитаты + gaps                                                   | `synthesis-engine-service.ts:49`                                                                | runThink, extractive fallback              |
| 10  | Enrichment              | ночной цикл (cron-таска AGEMS): backlinks/orphans/lint/enrich                                         | `wiki-lint.service.ts`, AGEMS cron                                                              | minions+autopilot ~30 фаз                  |
| 11  | Consolidation           | consolidateAll: кластер по (entity), **mark, never delete**, consolidated_into                        | `memory-orchestrator.ts:163`                                                                    | `cycle.ts:173-181`                         |
| 12  | Correction              | correct: сохранённое правило + supersede факта; конфликты — детерминированный find_conflicts          | wiki-contradiction-detector                                                                     | `ops/correct.ts:10-19`, claim-conflicts    |
| 13  | Forget/Withdrawal       | tombstone + окно 72ч + семантический ревью правки                                                     | — (сейчас delete)                                                                               | fact_withdrawals, soft-delete+72h          |

**Автообновление без потери происхождения** (требование ТЗ §4): каждый этап пишет `provenance` (обязателен в API) и **никогда не мутирует исходник**: Normalization хранит rawMarkdown + sha256; Correction = `supersede` (новый факт `replaces` старый, старый живёт со `supersededBy`); Consolidation = ссылки `consolidated_into`; Forget = tombstone. Provenance-цепочка читаема рекурсивно (origin → cite) — эквивалент belief_events-леджера GBrain упрощённо.

## 9. Memory Quality & Evaluation (ТЗ §8)

### 9.1 Бенчмарки GBrain — принимать с оговорками [ФАКТ]

`docs/proof.md` — редкий пример честности: 10 подтверждённых побед (приватность 0/120 утечек, LongMemEval-S 94.89% vs 88.09%, +4.2–4.6pp над plain-Postgres-гибридом на 4 моделях, 3.2× ниже adoption подсунутых ложных утверждений, дедуп 77/77 keyless) **и 6 честных проигрышей**: переименованные сущности 35.7% vs 55.5% и тихо изменённые факты 29.7% vs 53.6% против plain L2-hybrid; LoCoMo10 проигрывает paste-всего-диалога на 15.9pp (p=0.0020); event_ordering −12.86pp и summarization −14.60pp против grep-агента; gpt-6.2-sol не обогнал grep+read. Судьи — кросс-семейные, kappa≥0.83, 736 human-labelled проверок. **Уроки для нас:** (а) память проигрывает «просто перечитать файлы» на временных порядках и суммаризации — наш контекст-ассемблер должен уметь **отступать к прямому чтению** (у нас FSAA-чтение уже есть); (б) изменённые факты — главный враг: без supersede-истории любая память деградирует; (в) маркетинговые «94.89%» — это recall_all@5 на LongMemEval-S — узкая метрика, не общее превосходство.

### 9.2 Собственный eval-суит SuperAgents OS [ПРЕДЛОЖЕНИЕ]

Новый `e2e/memory-protocol.eval.ts` (Playwright, по образцу `opencode-task-cycle.spec.ts`) + AGEMS-таска ночного прогона; датасет — синтетический генератор (скрипт, а не ручные кейсы), метрики считаются кодом (без LLM-судей, чтобы дёшево):

| Метрика (из ТЗ)              | Методика                                                                  | Целевой порог MVP              |
| ---------------------------- | ------------------------------------------------------------------------- | ------------------------------ |
| Точность извлечения          | 100 фактов → recall; precision/recall@5                                   | ≥0.8                           |
| Изменившиеся факты           | write v1 → supersede v2 → recall: должен вернуть v2 и **не** v1           | ≥0.9 v2, ≤0.1 v1               |
| Переименованные сущности     | entity 'X' → alias→'Y' → recall by Y + entity-card by старому имени (aka) | ≥0.7 (GBrain проигрывает тут!) |
| Временная последовательность | 5 событий с валидностью → known-as-of-запросы на 3 даты                   | ≥0.8                           |
| Противоречия                 | 2 факта на (entity, attr) → find_conflicts                                | 1.0 recall, 0 FP               |
| Качество синтеза             | 20 вопросов: цитаты=[slug#anchor] проверяются кодом (quote ∈ source)      | 100% цитат валидны             |
| Сохранение источников        | recall: provenance.origin у каждого факта                                 | 100%                           |
| Устойчивость к дублированию  | 50 повторных remember (перефразировки) → duplicate-статусы                | ≥0.9                           |
| Длинные диалоги              | 100-turn сессия: context_pack ≤ бюджета, delta-курсор без потерь          | ≤12k chars, 0 loss             |
| Стоимость retrieval          | токены/latency при 1000 фактов                                            | p95 < 2s, без LLM в recall     |
| Параллельные запросы         | 8 одновременных recall + 4 remember (worker)                              | 0 race (outbox консистентен)   |

### 9.3 Сравнение вариантов (ТЗ §8: A/B/C/D)

| Критерий                  | A. Текущая Wiki-Brain              | B. GBrain как есть         | C. Wiki-Brain + механизмы GBrain | D. Гибрид (С + внешний GBrain на VPS)                                                      |
| ------------------------- | ---------------------------------- | -------------------------- | -------------------------------- | ------------------------------------------------------------------------------------------ |
| Модель-независимость      | частично (LLM в ingest обязателен) | ✅ keyless-ядро            | ✅ keyless-глаголы               | ✅✅                                                                                       |
| Внешние агенты (OpenCode) | ❌                                 | ✅ (но Bun, macOS/Linux)   | ✅ через наш MCP                 | ✅✅                                                                                       |
| Windows 10 / E-350        | ✅                                 | ❌ нет сборок              | ✅                               | 🟡 нужен VPS                                                                               |
| Консистентность           | 🟡 lossy-события                   | ✅ single-writer+lease     | ✅ outbox                        | ✅✅                                                                                       |
| Дубли кода/БД             | —                                  | вся параллельная вселенная | 🟡 +1 сервис, +2 таблицы         | 🟡 + целый сервер                                                                          |
| Транспортная стоимость    | —                                  | миграция на Postgres       | без изменений                    | + сетевой хоп                                                                              |
| Вердикт                   | база                               | не подходит как замена     | **рекомендуем (MVP+)**           | горизонт масштабирования (позже, `engine-open.ts` — GBrain сам даёт embedding-поверхность) |

## 10. Интеграция в SuperAgents OS: компоненты (ТЗ §9)

Все компоненты — в существующем Kernel→Services→Panels; реестрация — новая фаза `phase115-memory-protocol.ts` ленивым registerFactory (как phase72/81); UI — вкладки WikiBrainPanel; ни одного нового демона, Postgres не вводим (§11 ТЗ).

| Компонент                      | Ответственность                                                                          | API (сокр.)                                      | DB schema                                                                     | EventBus                            | Связи                                                               |
| ------------------------------ | ---------------------------------------------------------------------------------------- | ------------------------------------------------ | ----------------------------------------------------------------------------- | ----------------------------------- | ------------------------------------------------------------------- |
| **Memory Gateway Service**     | единая точка записи/чтения, trust-клампинг, дедуп                                        | `IMemoryGateway` (§5.3)                          | поля `trustTier,provenance` в knowledgeUnits/memories/crystals (v46 миграция) | `memory:fact:*`                     | InvocationEngine (tool-вызовы), assistant, debate, MCP              |
| **Memory Protocol**            | контракт глаголов zod-схемами, версиирование v1                                          | `contracts/memory-protocol/types.ts`             | —                                                                             | —                                   | все                                                                 |
| **Memory Index**               | wiki-BM25+векторы при записи, RRF на wiki                                                | `indexFact(unit)`                                | `wikiEmbeddings` (уже есть)                                                   | —                                   | WikiSearchAdapter (замена ленивого ре-эмбеддинга)                   |
| **Memory Graph Adapter**       | типизация links (FRONTMATTER_LINK_MAP), traverse, backlinks                              | `linkTypes(slug)`, `traverse({slug,depth,asOf})` | `links.kind` → +`relation` (v46)                                              | —                                   | wiki-graph.service (Louvain), project-graph-projection (outbox)     |
| **Agent Memory Gateway (MCP)** | stdio-MCP для внешних (OpenCode/Claude/Codex) + расширение внутреннего memory-mcp-server | 7 tools `memory.*`                               | —                                                                             | —                                   | `cli/` по образцу tasks-mcp-server.mjs; sync-server `/api/memory/*` |
| **Ingestion Pipeline**         | task-completion→remember, extract_facts-фолбэк agent_action                              | `ingestFromTask(taskId)`                         | —                                                                             | слушает `agent:execution:completed` | agent-execution-service, taskWorkProducts                           |
| **Evaluation Engine**          | eval-суит §9.2, отчёт в панель                                                           | `runEval(name)`                                  | `memoryEvalRuns ('++id, name, createdAt')`                                    | `memory:eval:completed`             | AGEMS RECURRING-таска                                               |
| **Consolidation Scheduler**    | ночной цикл: lint→backlinks→consolidate→conflicts→decay                                  | `runCycle()` (cron)                              | `memoryOutbox ('++id, status, createdAt')`                                    | `memory:cycle:completed`            | task-scheduler-adapter (cron уже есть), wiki-lint/decay             |

Точки интеграции: **Agent Engine** — tool-executor: новые инструменты `t-remember/t-recall/t-entity` (по образцу t-code/t-search, `tool-executor.ts:245`); OpenCodeAgent persona получает `t-mcp` + memory-MCP в `opencode.jsonc`; **Wiki-Brain** — Gateway пишет knowledgeUnits, не страницы-заместители; **Debate** — DebateKnowledgeSyncService переключается с memory-mesh на remember (получая provenance/trust бесплатно); **Assistant** — contextPack формализует существующий ассемблер `assistant-service.ts:160-324`.

## 11. Три варианта реализации (ТЗ §10)

**A — Minimal Integration (~3–5 дней).** В память GBrain-паттерны без протокола: trustTier+provenance поля (заполнение: agent/tool/user по источнику), supersede вместо delete в wiki-edit, FRONTMATTER_LINK_MAP-типизация links, backlink-буст в BM25. Не даёт внешним агентам ничего. Сложность низкая, риск почти нулевой, эффект — внутренняя гигиена.
**B — Hybrid Memory Architecture (~3 недели, рекомендованный MVP).** Весь §5–§10: 7 глаголов, Gateway, MCP для внешних, outbox, eval-фреймворк (5 метрик MVP), task-completion-ингестия. Открытая Wiki-Brain не меняется (additive). Риски: дисциплина provenance у существующих писателей (решение: default origin='legacy:'+source), дисциплина кириллицы в entity-слагах (slug-нормализатор). Эффект: **OpenCode впервые получает общую память**; Debate/Research/Assistant — единый словарь.
**C — Unified Agent Memory (~2–3 мес).** B + авто-энричмент-цикл (миньоны-очередь как AGEMS-таски), semantic-плечо на провайдерных эмбеддингах с локальным Ollama-опцией, конфликт-куратор (approval-очередь, существующий AgemsApprovalService), слияние topic-claims→units, «известно-по-дате» (valid-time reads), federated access (a2a-агенты). Риски: сложность валидации сущностей на слабом железе; рост IndexedDB (требуется storage-квота-менеджер). Эффект: полная универсальная память из главного требования ТЗ.

Сравнение: A — дешёвая гигиена; **B — оптимум цена/эффект** (ключевой разрыв «внешние агенты без памяти» закрывается); C — стратегический, но требует eval-культуры (§9) как предохранителя.

## 12. Roadmap [ПРЕДЛОЖЕНИЕ]

- **Фаза 1 (нед. 1): Memory Protocol core.** `contracts/memory-protocol/types.ts` (zod), Gateway над wiki+memory, поля trust/provenance (Dexie v46 миграция, `schema-versions.ts` по конвенции), статусы inserted/duplicate/superseded. Критерий: unit-тесты глаголов на существующих сервисах; eval-метрики 1–3 зелёные.
- **Фаза 2 (нед. 2): внешние агенты.** stdio-MCP `cli/memory-mcp-server.mjs` (7 tools, по образцу tasks-mcp-server.mjs), REST `/api/memory/*` в sync-server (claim-стиль), подключение в `opencode.jsonc`. Критерий: e2e — внешний агент пишет remember, вкладка SuperAgents OS видит факт (живая демонстрация ТЗ §3).
- **Фаза 3 (нед. 3): консистентность.** Outbox+проекция-воркер, supersede/forget-tombstones, task-completion-инжестия. Критерий: 0 потерь зеркал при kill-тесте вкладки; eval 4–8.
- **Фаза 4: граф.** FRONTMATTER_LINK_MAP, traverse/backlinks, valid-time. Критерий: eval «временная последовательность» ≥0.8.
- **Фаза 5: синтез+цитаты.** synthesize→SynthesisEngineService, quote-верификация `[unverified]`, gaps. Критерий: 100% цитат валидны.
- **Фаза 6: цикл.** Ночной cron-цикл (lint→consolidate→conflicts→decay), панель здоровья памяти в WikiBrainPanel. Критерий: недельный прогон без ручного вмешательства.
- **Фаза 7 (Вариант C): унификация.** topic→units мост, federated, провайдерные/локальные эмбеддинги, conformance-режим (проверить наш Gateway против `gbrain protocol conformance` — GBrain предоставляет тест чужих реализаций!).

## 13. Технические риски

1. **EventBus lossy** (event-bus.ts:237-254, контракт B-02/B-03) — главный риск: любой дизайн «на событиях» недопустим для консистентности; обязательный outbox (Фаза 3). _Вероятность: определённо; влияние: высокое; митигация запланирована._
2. **Хранилище разрастётся**: знания+векторы+tombstones на слабом железе (11.6 ГБ RAM, IndexedDB-квоты). Митигация: decay-сервис уже есть (180 дней), eval-метрика стоимости, ленивые векторы только при включённом провайдере.
3. **Enforcement доверия — новое поведение**: существующие писатели (chat autoStore importance 0.5) заполнят память unknown-тиром; нужен грейс-период с origin='legacy' и UI-инструмент повышения тира.
4. **Кириллица**: slug-нормализация сущностей (у GBrain basename-индекс англоцентричен; у нас токенайзер уже кириллический — переносим его и в entity-резолвер).
5. **Двойные интерфейсы памяти** (старый t-search + новые глаголы): риск путаницы агентов; митигация — deprecation-период и mapping t-search→recall.
6. **LLM-зависимость ingest остаётся** (analyze/generate в wiki): keyless-ингестия требует фолбэка rawMarkdown→unit без анализа (простой, уже частично реализован vault-import).
7. **MCP-поверхности**: GBrain-стиль «advertise≠callable» нам пока не нужен; стартуем с полного набора, т.к. наших агентов конечное число.

## 14. Рекомендации по MVP (прямой ответ)

**MVP = Фазы 1–3 (Вариант B, ~3 недели):** 7 глаголов протокола над существующими wiki+memory (ни одной новой БД), trustTier+обязательный provenance, outbox-консистентность, stdio-MCP для OpenCode. **Почему не GBrain напрямую:** Bun-only, нет Windows-сборок, Postgres-центричность и single-writer PGLite конфликтуют с браузерной Dexie-архитектурой, слабым железом и требованием «не создавать параллельную базу знаний» — а вот его протокол, trust-решётка, frontmatter-типизация рёбер, keyless-деградация и eval-честность переносятся без потерь. **Главная метрика успеха MVP:** сценарий ТЗ §3 выполняется живьём на двух разных моделях (mercury-3 пишет, gemini-3.1 читает) с ненулевым provenance у каждого факта. **Не делать в MVP:** провайдерные эмбеддинги (hash-384 достаточно для старта), conformance-сертификацию, federated-доступ.

## 15. Источники

- **GBrain:** клон `github.com/garrytan/gbrain` @ v0.60.832.0 (2026-12-10) — все `файл:строка`; ключевые доки прочитаны лично: `README.md`, `docs/protocol/MEMORY_VERBS_v1.md`, `docs/proof.md` (бенчмарки: 10 побед/6 проигрышей, судьи kappa≥0.83), `docs/ENGINES.md` (single-writer, форвардинг CLI, потолки PGLite), `docs/mcp/OPENCODE.md` (OpenCode — первый класс: `opencode mcp add gbrain … serve --surface starter --advertise verbs`), `DESIGN.md`, `SECURITY.md`, `BOOTSTRAP_FOR_AGENTS.md`, `INSTALL_FOR_AGENTS.md`; код: `src/core/verbs.ts:36-42`, `trust/tier.ts:19-31`, `search/hybrid.ts:59`, `link-extraction.ts:1609-1637`, `cycle.ts:13-50`, `schema.sql:99-441`, `vendor/README.md`.
- **SuperAgents OS:** клон `github.com/egilyad/ai-os-new` @ v4.5.0 — все `файл:строка` по памяти/знаниям; `OPENCODE_PROFILE.md` (окружение: Windows 10, E-350, 11.6 ГБ, OpenCode Desktop 1.19.4).
- **Осторожность с однофамильцами:** npm `gbrain` — чужой сквоттер (GBrain сам предупреждает); GoodAI GBrain (brain simulation) — не этот проект; исследование основано исключительно на клоне репозитория.

**Разделение фактов/предположений (по требованию ТЗ):** [ФАКТ] — всё с `файл:строка` обеих систем + лично проверенные доки GBrain; [ПРЕДЛОЖЕНИЕ] — Memory Gateway/протокол-реализация/outbox/eval-суит/roadmap (§4.2, 5, 6, 7.3, 8.2, 10, 12); [UNVERIFIED] — жизнеспособность GBrain `engine-open`-встраивания в Node-сайдкар (экспериментальная поверхность, off by default), будущее conformance-теста против нашей реализации, поведение MCP-клиентов иных вендоров.
