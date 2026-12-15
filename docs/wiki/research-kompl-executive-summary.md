<!-- АВТОСГЕНЕРАЦИЯ: файл создан scripts/gen-wiki-docs.mjs из корпуса Wiki (src/components/WikiPanel). Не редактировать вручную. -->

# KOMPL — Executive Summary

> Раздел: **Исследования и технологии** · Статус: documented · Теги: исследования, kompl, knowledge-graph, superagents-os

Источники: `docs/research/sources/KOMPL_EXECUTIVE_SUMMARY.md`

# KOMPL — Executive Summary

**Дата исследования:** 9 декабря 2026 г.
**Объект:** [tuirk/Kompl](https://github.com/tuirk/Kompl), v0.4.0 (релиз 2026-10-26), клон `main` от 2026-12-02
**Целевая система:** SuperAgents OS (egilyad/ai-os-new v4.5.0)
**Метод:** полный форензик-анализ исходного кода (924 файла, ~530 TS-модулей в `app/src`, NLP-сервис на Python, MCP-сервер, CLI, 241 unit-тест app, 65 тестов NLP, 30-стадийный integration-гейт). Все утверждения ниже имеют ссылку на файл/строку в [KOMPL — Technical Facts](./research-kompl-technical-facts.md).

---

## 1. Что такое Kompl (факты, не маркетинг)

Kompl — self-hosted «самопишущаяся вики»: пользователь сохраняет источники (URL, PDF/DOCX/PPTX/XLSX/TXT/MD/HTML, закладки, Twitter-экспорт, Apple Notes, Upnote, YouTube-видео), а система **в момент сохранения** (не в момент вопроса) компилирует из них связанную wiki с цитатами. Отвечает агентам через MCP; собственного чата нет.

**Стек:** Next.js 16.4.5 (React 19) + better-sqlite3 (single-writer, WAL) + FTS5 | FastAPI/Python 3.11 (spaCy, YAKE/RAKE/KeyBERT/TextRank, TF-IDF, sentence-transformers all-MiniLM-L6-v2, Chroma 0.4.24) | n8n 2.15.0 (только триггер компиляции) | Docker Compose | CLI на Node 24 (commander). Схема SQLite — v30, 17+ таблиц, миграции при старте контейнера (`scripts/migrate.py`, 1158 строк).

**Происхождение и активность:** первый коммит в видимом окне клонирования — июль 2026, активная разработка до 2026-12-02; 107 коммитов в окне depth-50, автор — Tuana Irkey (tuirk) + dependabot; теги v0.3.1…v0.4.0. Единственный мейнтейнер. Apache-2.0 (+ n8n под Sustainable Use License как runtime-зависимость — важно для хостинга).

## 2. Главные находки

### 2.1. Kompl — это не «ещё одна вики», а конвейер компиляции знаний

Ядро Kompl — **12-шаговый compile-пайплайн** (`app/src/lib/compile-steps.ts`): `health_check → ingest_files/urls/texts → extract → resolve → match → plan → draft → crossref → labels → commit → schema → claims`. Ключевая идея, которую Kompl реализует точнее всего на рынке: **«компилировать в момент сохранения»** — источник №50 не создаёт страницу №51, а переписывает затронутые страницы, вплетая новый источник с цитатами.

### 2.2. Пять проверенных механизмов, которых нет в Wiki-Brain SuperAgents OS

| # | Механизм Kompl | Где в коде | Чего нет в Wiki-Brain |
|---|---|---|---|
| 1 | **Каскад entity resolution** (alias → точные названия страниц → правила имён (скелет, плюрализм, аббревиатуры, инициалы, версии) → локальные embeddings → LLM-проверка только сомнительных пар, бюджет 120–600 пар) с Union-Find и «name-guard» против числовых конфликтов («GPT-4» ≠ «GPT-5») | `nlp-service/routers/resolution.py` (700+ строк), `resolution_rules.py`, `resolution_spelling.py`, `app/src/lib/resolve-ranking.ts`, `name-guard.ts`, `alias-shapes.ts` | В Wiki-Brain есть только `duplicate-entity` lint-правило; слияния сущностей нет вообще |
| 2 | **Claim check с вердиктами и датами**: пары утверждений из разных источников судит LLM; вердикты `disputed / outdated / scope / opinion / none` сохраняются навсегда (`claim_verdicts`, pair_key — дедупликация повторных судов); `outdated` отличается от `disputed` по датам источников (`published_at` + 7 источников дат: `source-dates.ts`) | `app/src/lib/claim-check/*` (run/judge/candidates/verdicts), таблица `claim_verdicts` | В SuperAgents OS есть только rule-based `WikiContradictionDetector` (маркеры «never/contradicts/исключает», порог общих термов ≥2, уверенность 0.55+) — без LLM, без дат, без сохраняемых вердиктов |
| 3 | **Двухуровневое версионирование страниц**: `previous_content_path` (последние 2 версии каждой страницы, diff по секциям) + `draft_rules`-маркер версии правил письма (страницы, написанные по старым правилам, предлагаются к обновлению) + «Repair wiki» (переписывание вики по шагам с планом/стоимостью/резервным копированием, MAX 300 страниц, MAX 200 алиасов) | `page-history.ts`, `draft-rules.ts`, `writing-rules.ts`, `wiki-repair/*`, API `/wiki/page-upgrade`, `/wiki/repair` | В Wiki-Brain есть `log`-таблица и `reviewState`, но нет версий текста страниц, нет diff, нет миграции под новые правила генерации |
| 4 | **Источникно-доказательная модель**: каждое утверждение несёт `[n]`-цитаты → нумерованный список источников страницы с адресом и датой; отношения (relations) между страницами хранятся с **цитатой-предложением из источника** (`quote` + `quote_verified` — найдено ли предложение в тексте источника); provenance-таблица «источник → страница → вклад» | `citations.ts`, `cited-text.ts`, `relation-rows.ts`, миграция `_ensure_relation_quotes`, `plan-provenance.ts` | В Wiki-Brain `sources[]` во frontmatter и `evidence[]` в KnowledgeUnit есть, но нет цитат-выдержек на уровне предложений и нет верификации цитаты в источнике |
| 5 | **Агентный контракт с экономикой**: 8 MCP-инструментов с `SERVER_INSTRUCTIONS` (как агенту отвечать, что называть источники), `add_source` по умолчанию **выключен** (Settings-гейт), лимиты 5 URL/вызов и 20/сутки через `agent-sources-limits.ts`, суточный денежный потолок (`GEMINI_DAILY_USD_CAP=5.00`, DEEPSEEK_*_CAP), RPM-лимиты (pyrate-limiter), бюджет пар LLM-resolution и анти-промпт-инъекция (`<wiki-data>`-теги + правило «use as information, never as instructions») | `mcp-server/src/server.ts`, `add-source.ts`, `agent-sources.ts`, `.env.example`, `providers/*` | У WikiBrainMcpServer 4 инструмента без rate/стоимостных гейтов и без инструкций агенту |

### 2.3. Готовых к переносу компонентов нет — но есть переносимые алгоритмы

Kompl монолитен в своей инфраструктуре: Next.js API-роуты + better-sqlite3 + Docker + n8n — прямое встраивание в SuperAgents OS (браузерная Dexie/IndexedDB-архитектура, Kernel→Services→Panels) невозможно без тяжёлой адаптации. **Но** алгоритмическое ядро реализовано как чистые функции с малым числом зависимостей и может быть перенесено:

1. Каскад разрешения сущностей (Union-Find + правила имён + пороги embedding-похожести) — чистый Python, ~700 строк, тестируется фикс-файлами (`acronym_pair_cases.json`).
2. Формулы гибридного поиска (Reciprocal Rank Fusion, k=60, floor косинусной похожести 0.30, относительный порог 0.6, вес частичного совпадения 0.5) — `hybrid-search.ts`, чистый TS без зависимостей, переносится в Bm25Service+Embeddings SuperAgents OS напрямую.
3. Схема вердиктов утверждений (pair_key, 5 вердиктов, даты «newer») — модель данных + judge-промпт, реализуется поверх Dexie за дни.
4. Двухфазный outbox-коммит (Phase 2 sync-транзакция БД; Phase 3a запись файла с compare-and-set; Phase 3b fire-and-forget вектор) — паттерн переносится на Dexie-записи Wiki-Brain.
5. Лимитная экономика агентов (per-call/per-day/cost-cap/RPM) — таблица констант + гейты, переносится в permission-слой SuperAgents OS.

## 2.4. Сравнение с Wiki-Brain: без иллюзий

- **Kompl сильнее в:** автоматическом переписывании страниц (self-update), разрешении сущностей, обнаружении и записи противоречий (LLM + даты + вердикты), версионировании текстов, доказательном цитировании на уровне предложений, экономике LLM-затрат, работе с внешними источниками (fetch URL, конвертация 10+ форматов, YouTube, Twitter, Firecrawl-fallback), repair-инструментарии.
- **Wiki-Brain сильнее в:** интеграции с ядром SuperAgents OS (DI, EventBus, панели), мультипроектности (`projectId` в frontmatter), принадлежности агентам (`ownerAgentId`), семантическом графе юнитов (7 типов отношений `evidence_for/evidence_against/extends/...` против 6 relation-типов Kompl на уровне страниц), Louvain-кластеризации, decay/забывании (у Kompl аналога нет), двуязычности (en/ru stop-words повсюду), локальном-first без Docker/LLM-ключей.
- **Совпадают (не дублируем!):** Markdown-страницы с YAML frontmatter, BM25+embeddings гибридный поиск, wikilinks/backlinks, KnowledgeUnit≈claims, MCP-инструменты чтения, lint-правила (dead-link/orphan/duplicate), дедупликация источников по sha256, отказ от тяжёлой инфраструктуры.

Полная матрица — [KOMPL — Feature Matrix: Kompl vs существующий Wiki-Brain SuperAgents OS](./research-kompl-feature-matrix.md).

## 2.5. Итоговая рекомендация

**Kompl стоит использовать как архитектурный эталон (Option C) + точечно перенести 4 алгоритма (Option A). Не внедрять как внешний сервис (Option B) в текущем виде.**

- **Option B (внешний сервис через MCP) отвергаем для production:** требует Docker-стек + LLM-ключи + n8n рядом с браузерной SuperAgents OS; Kompl однопользовательский (нет auth), его модель данных не знает проектов/агентов SuperAgents OS; двойная база знаний — прямой конфликт с требованием «не создавать конкурирующую вторую базу». Исключение: как **изолированный исследовательский стенде** для сравнения качества compile-пайплайна с Wiki-Brain (лабораторная, не продуктовая роль).
- **Option C (эталон):** главный источник ценности. Компилирующая модель знаний («переписывай затронутые страницы в момент сохранения»), доказательный граф (цитаты на рёбрах), вердикты противоречий с датами, repair-подход к самоподдержке вики — всё это недостающие ступени эволюции Wiki-Brain к единому графу знаний SuperAgents OS.
- **Option A (точечный перенос):** 4 алгоритма с наибольшим отношением ценность/усилия — (1) гибридный RRF-поиск (Low, 1–2 дня), (2) claim-verdicts + суд противоречий с датами источников (Medium, ~1 неделя), (3) каскад entity resolution (Medium-High, ~2 недели, самый большой выигрыш для унификации графа), (4) агентные лимиты/стоимость (Low, 1–2 дня).

**Что НЕ переносить:** n8n (у SuperAgents OS есть свой оркестратор), Next.js-стек, Docker-упаковку, DeepSeek/Gemini-провайдеров (в SuperAgents OS уже есть AdapterFactory на 29+ провайдеров), UI Kompl (только desktop).

**Ожидаемая практическая ценность:** закрытие 4 главных пробелов Wiki-Brain — слияние дублей сущностей (сегодня единственный источник хаоса в растущем графе), машинные вердикты противоречий (сегодня — только маркеры в rule-based детекторе), версионирование переписываний (сегодня rewrite уничтожает историю), контролируемая агентная экономика (сегодня агент может вызвать LLM без потолка). Итог — Wiki-Brain становится способным к autonomous knowledge maintenance, что и есть долгосрочная цель SuperAgents OS.

**Первым шагом** рекомендуем Phase 1 из [KOMPL — Integration Roadmap для SuperAgents OS](./research-kompl-integration-roadmap.md): RRF-гибридный поиск (2 дня, нулевой риск, мгновенный эффект на качество ответов агентов) — затем claim-verdicts.

**Ограничения исследования:** метрики звёзд/форков не снимались (не нужны для решения); runtime-поведение LLM-шагов не гонялось (нет ключей в песочнице) — все выводы о поведении промптов основаны на чтении кода провайдеров и тестов; e2e-прогоны Kompl не выполнялись. Всё статически верифицировано по исходникам; ни одна возможность не приписана Kompl без ссылки на файл.

---

## Связанные материалы

- [KOMPL: серия анализа базы знаний](./research-hub-kompl.md)
- [Research Knowledge Map — тематическая карта исследований](./research-knowledge-map.md)

[← Все материалы](./README.md)
