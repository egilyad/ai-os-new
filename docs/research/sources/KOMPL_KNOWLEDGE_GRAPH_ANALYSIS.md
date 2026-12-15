# KOMPL — Knowledge Graph Analysis

**База:** исходники Kompl v0.4.0 (main@0b7ee84). Все утверждения — с файловыми ссылками. Сравнение с граф-моделью SuperAgents OS (Project Graph / Topic Graph / Wiki-Brain KnowledgeUnit) в §5.

---

## 1. Философия графа Kompl

Граф Kompl — **побочный продукт компиляции**, а не первичный объект: рёбра извлекаются из источников при каждом compile и хранятся как «wiki-wide упоминания» (`entity_mentions`, `relationship_mentions`), а страницы — это то, что рисуется. Три слоя связности:

1. **Typed relations** (`relationship_mentions`) — «Bitcoin uses Proof-of-Work», с цитатой-предложением и её верификацией в тексте источника.
2. **Page links** (`page_links`) — направленные `[[wikilinks]]` между страницами, UNIQUE (source, target, link_type) с миграции v15 (раньше дубликаты плодились).
3. **Mentions** (`entity_mentions`) — «имя X упомянуто источником Y»: то, из чего сущность «заслуживает» страницу.

## 2. Модель данных (точные схемы из `scripts/migrate.py`)

### 2.1. Узлы

Страницы (`pages.page_type`) — **7+ типов** [V, `page-sections.ts` + `page-kind.ts`]:

| Тип               | Что это                                                           | Кто создаёт                                     |
| ----------------- | ----------------------------------------------------------------- | ----------------------------------------------- |
| `entity`          | человек/организация/продукт                                       | план, если ≥1 источника упоминают               |
| `concept`         | идея/метод                                                        | план; kind по большинству источников (см. §4.3) |
| `comparison`      | «A vs B» для competes_with/contradicts-пар                        | план, из relationship_mentions                  |
| `overview`        | тематическая обзорная страница                                    | шаг schema                                      |
| `source-summary`  | страница-конспект одного источника                                | план, на каждый источник                        |
| `original-source` | собственный текст пользователя (заметки)                          | ingest текстов                                  |
| `archived`        | страница на удержании (источник удалён, переписывание не удалось) | page-hold.ts                                    |

Плюс **виртуальные «missing pages»** [V, `missing-pages.ts` + `graph-missing.ts`]: сущность, о которой есть упоминания и рёбра, но страницы нет — рисуется в графе как «гэп» и попадает в MCP `wiki_status` («gaps worth filling»). Это дешёвый, но мощный механизм: граф сам говорит, где знания не хватает.

### 2.2. Рёбра

**Typed relations** — типы фиксированные в коде (открытый список, но с каноническими 6) [V, `relation-labels.ts`]:

```
part_of      ['Part of', 'Includes']       направленное
uses         ['Uses', 'Used by']           направленное
created_by   ['Created by', 'Created']     направленное
competes_with ['Competes with', ...]       СИММЕТРИЧНОЕ
contradicts  ['Contradicts', ...]          СИММЕТРИЧНОЕ
related_to   ['Related to', ...]           СИММЕТРИЧНОЕ
+любые другие типы extractor'а            показываются с автолейблом
```

Симметрия — first-class: `SYMMETRIC_RELATIONS` и `DIRECTION_AGNOSTIC_RELATIONS` [V, `relation-rows.ts:11-18`]; пары хранятся в каноническом порядке (`from_canonical <= to_canonical` lowercase), чтобы «A vs B» и «B vs A» падали в один блок.

**Критически важная деталь — доказательное ребро** (миграция `_ensure_relation_quotes`):

```
quote           предложение источника, извлечённое extract-шагом
quote_verified  1 = quote_check.py НАШЁЛ это предложение в тексте источника
                0 = не найдено (хранится, но никогда не показывается как цитата)
                NULL = без цитаты
```

То есть Kompl различает «связь с дословной выдержкой из источника» и «связь, суммаризированную LLM» — и **не даёт первой выдавать себя за вторую**. Это единственный найденный в исследовании проект с верификацией цитат рёбер на уровне схемы.

### 2.3. Mention-индексы (v17) — механизм compounding

```sql
entity_mentions       PK (canonical_name COLLATE NOCASE, source_id)
relationship_mentions PK (from_canonical, to_canonical, type, source_id)  -- CASCADE
```

Смысл («Karpathy-style compounding», комментарий миграции v17): запрос «сколько **разных** источников когда-либо упоминали X?» работает по всей вики, а не по сессии. Источник №47 может повысить сущность, впервые замеченную в источнике №12, до собственной страницы. COLLATE NOCASE схлопывает «GPT-4»/«gpt-4»; ON DELETE CASCADE держит счётчики честными при удалении источника.

## 3. Алгоритмы построения графа

### 3.1. Извлечение рёбер (extract-шаг)

Локальный NLP готовит досье (spaCy-зависимости, TF-IDF контекст страниц), затем **один LLM-вызов** на источник извлекает: typed entities, concepts, claims (каждый с `quote`-предложением, когда extraction его сохранил), relationships (пары + тип + предложение), contradictions, summary [V, `pipeline.py: pipeline_extract_llm`, `extraction.py`]. Схема ответа жёсткая (Pydantic), `json-repair` спасает обрезанный JSON.

### 3.2. Разрешение узлов — каскад (главный алгоритм)

[V, `nlp-service/routers/resolution.py` + `resolution_rules.py` + `resolution_spelling.py`; TS-зеркала `resolve-ranking.ts`, `alias-shapes.ts`, `name-guard.ts`]

**Layer 0 (мгновенный):** имя = точный заголовок существующей страницы → бинд к странице (вне зависимости от kind — иначе LLM-переименование плодило дубли, реальный инцидент 2026-10-17, сессия e55c740b зафиксирован в комментарии) [V]; имя = stored alias (точный/спеллинг-ключ) → canonical.

**Layer 1 (правила имён, без LLM):** pairwise-критерии — exact, skeleton (скелетные согласные), simple plural, near-spelling (Levenshtein/Jaro-Winkler через rapidfuzz), акроним («AI»⊂«AI Act» проверяется; «Full Name (ABBR)»), инициалы людей (surname+initial), token-extension, «same words but spelling» — с **name-guard**: числовая сигнатура конфликтует («GPT-4» vs «GPT-5», «IPv4» vs «IPv6», римские цифры) → никогда не сливать. Union-Find группирует по ЛЮБОМУ критерию, но объединение отказывается **цеплять разные версии/страницы/людей** (anti-transitivity guard) [V, `resolution.py: _UnionFind` + комментарий].

**Layer 2 (embeddings):** все-MiniLM-L6-v2 косинус ближайших имён и страниц; в Layer 3 идут только пары: (а) акроним-пары (`acronymPair`), (б) взаимоближайшие по смыслу, независимо от похожести имён [V, `resolve-ranking.ts`].

**Layer 3 (LLM-дисамбигуация, capped):** бюджет пар = `min(600, max(120, sources×10))` [V, `resolve-ranking.ts`]; overflow-пары остаются синглтонами (лучше дубликат, чем ложное слияние — «a wrong merge is worse than a duplicate», README Known limitations).

Продукт каскада: группы → canonical_name → aliases-таблица (долгоживущая) → следующие сессии резолвятся Layer 0 мгновенно.

### 3.3. Продвижение сущности до страницы (plan-шаг)

[V, `page-kind.ts`, `missing-page-rules.ts`, `resolve-ranking.ts`] Упоминания ранжируются (TF-IDF overlap с существующими страницами — «источник говорит о том, о чём уже есть страницы»); «часто упоминаемая сущность» получает страницу (правила в `missing-page-rules.ts`); **kind-стабильность**: entity vs concept определяется большинством упоминаний источника, но существующая страница меняет kind только если у другого kind ≥⅔ источников и ≥3 из них (`KIND_FLIP_MIN_SOURCES=3`) — чтобы 1–2 источника не качали тип туда-сюда [V, `page-kind.ts`].

### 3.4. Сравнительные страницы и обход

competes_with/contradicts-пара → планировщик создаёт страницу «A vs B» [V, план + `comparison-threshold` тест]. Обход: `getRelationsAmong` (рёбра внутри набора страниц — ядро для research_topic «how they connect»), `graph-path` (маршруты), `graph-betweenness` (мосты), `graph-bridges` (мосты между кластерами — показываются в wiki_status как «bridge pages») [V].

## 4. Противоречивая информация и эволюция

### 4.1. Двойная запись споров

- **disagreements** — пользовательский слой: находка (disputed/changed/contradiction/scope/opinion), статус `possible` до вердикта человека; `owner_verdict` пишется ТОЛЬКО человеком («no compile or check writes them») [V, DISAGREEMENTS_SQL]; одна находка на (page, found_by, match_key) — повторное обнаружение обновляет, а не дублирует.
- **claim_verdicts** — машинный слой: пара утверждений судится один раз (pair_key = hash двух (source, claim)), вердикт навсегда; источник (`found_by`: claim_check — compile, wiki_check — целостная проверка) [V, CLAIM_VERDICTS_SQL].
- **Даты решают семантику:** `sources.published_at` (+7 каналов происхождения даты: page_published, page_modified, file_metadata, youtube, github_push, tweet, source_text, ingested — [V, `source-dates.ts`]) позволяют вердикту `outdated` иметь поле `newer` ('a'|'b') — «источник датированно новее, утверждение изменилось», что отлично от «два источника спорят» [V, D5-решение, `claim-check/judge.ts`].

### 4.2. Цикл страниц: удержание и восстановление

Удаление источника → страница, которую не удалось переписать, архивируется (`restore_page_type`, `archive_reason`) до успешного rewrite [V, `page-hold.ts`] — материал удалённого источника не остаётся в вики. Repair wiki перепроверяет слияния прошлого, чинит связи/лейблы/титулы; план показывает low/high диапазон страниц; MAX 300 страниц, 200 алиасов на прогон; каждый шаг сохраняется, возобновление с «ещё не сделанных» [V, `wiki-repair/plan.ts`, `limits.ts`].

### 4.3. Версионирование и правила письма

`previous_content_path` — версия N-1 каждой страницы; diff по секциям заголовков (sections_added/removed/changed) [V, `page-history.ts`]. `draft_rules` = «версия правил письма» (сейчас v0.4): страницы, написанные по старым правилам, предлагаются к обновлению Settings→Wiki health; `page_plans.draft_rules` хранит правила каждого драфта — позднее утверждение не перезаписывает метку [V, `draft-rules.ts`, `writing-rules.ts`].

## 5. Применение к графам SuperAgents OS

| Граф OS                                                                                      | Что берём из Kompl                                                                                                                                                                                                         | Эффект                                                                                                           |
| -------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| **Project Graph** (nodes research/knowledge/document; edges evidence_for/cites/created_from) | 1) quote+quote_verified на рёбрах `evidence_for/cites`; 2) missing-pages как node-kind `gap` с автогенерацией задач ResearchAgent                                                                                          | Рёбра становятся проверяемыми до предложения; граф показывает, где доказательства отсутствуют                    |
| **Topic Graph**                                                                              | 1) Симметричные отношения + канонический порядок пар; 2) betweenness/bridges для навигации между кластерами (у OS уже есть Louvain — мосты Kompl логично дополняют)                                                        | Меньше дублирующихся рёбер «A vs B»/«B vs A»; bridge-страницы как точки навигации                                |
| **Wiki-Brain KnowledgeUnit-граф**                                                            | 1) Каскад resolution как общий резолвер сущностей перед созданием unit'а; 2) claim_verdicts-таблица для юнит-споров (kind: disputed/outdated + newer по датам); 3) KIND_FLIP-правило (⅔ источников) для смены `kind` юнита | Прекращает рост дублей сущностей — главный источник хаоса в развивающемся унифицированном графе                  |
| **Единый граф знаний (цель)**                                                                | Вся трёхслойная модель (typed relations + page_links + mentions) как каноническая форма: **упоминания → рёбра с цитатами → страницы**, а не наоборот                                                                       | Модель Kompl масштабируется на «проекты + темы + память агентов» добавлением owner/project-полей, не меняя формы |

### 5.1. Почему модель Kompl подходит для унификации

Три свойства делают её переносимой без разрушения текущей архитектуры SuperAgents OS:

1. **Mention-индексы отделяют «факт упоминания» от «страницы»** — в SuperAgents OS это ложится на KnowledgeUnit (юнит = упоминание-с-цитатой) + страницы Wiki-Brain как агрегаты; никакого нового типа хранилища.
2. **Рёбра с quote_verified** — строгая замена текущих evidence_for-рёбер; Dexie-таблица `knowledgeRelations` уже имеет поля (weight, validFrom/To) — добавляются quote/quoteVerified (совместимо с wiki-vault-sync).
3. **Всё вычисляется чистыми функциями** над выборками (resolution, triage, ranking) — не нужны новые сервисы, только модули в `services/wiki-brain/` и Phase-регистрация в DI.

### 5.2. Ограничения модели Kompl (честно)

- Топология плоская: нет иерархии проектов/тем — перенос требует добавления пространств имён (у OS уже есть projectId).
- Эвристики резолвера англоцентричны: для ru-корпуса Layer 1 частично молчит (нужны русские морф-правила — заложено в roadmap Phase 3).
- Противоречия судит внешний LLM по промпту — в OS это должно идти через AdapterFactory с правами/лимитами, не как скрытый вызов.
- Одновитковая семантика сессий (один compile) — мультиагентность требует очереди (в OS есть ExecutionQueue).

## 6. Мини-вывод

Граф Kompl — **доказательный (evidence-carrying) граф**: каждое ребро знает своё предложение и его верифицированность, каждая сущность знает своих упоминателей и заслуживает страницу по частоте, каждый спор знает две стороны и человеко-вердикт. Именно эти три свойства, а не «рисование графов» (это есть и в SuperAgents OS), составляют переносимую ценность для унифицированного графа знаний SuperAgents OS.
