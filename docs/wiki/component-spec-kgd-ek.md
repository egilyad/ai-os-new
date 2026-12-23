<!-- АВТОСГЕНЕРАЦИЯ: файл создан scripts/gen-wiki-docs.mjs из корпуса Wiki (src/components/WikiPanel). Не редактировать вручную. -->

# Knowledge Gap Discovery + Enriched Knowledge — общий пакет ТЗ

> Раздел: **Планы и спецификации исследований** · Статус: documented · Теги: VisualMind, Component Registry, KGD, EK, shared-specification

Источники: `docs/knowledge-enrichment/E0_AUDIT_REPORT.md`, `docs/knowledge-enrichment/E1_RUNTIME_ROUTE_AUDIT.md`, `src/kernel/contracts/kgd.ts`, `src/kernel/services/kgd/kgd-pipeline.ts`, `src/kernel/services/kgd/kgd-pipeline.test.ts`, `src/kernel/services/ek/kgd-enrichment-coordinator.ts`, `src/kernel/services/ek/kgd-enrichment-coordinator.test.ts`, `src/kernel/service-registration/phase117-kgd.ts`

## Назначение страницы

Общий индекс 12 документов пакета KGD + EK. Эти файлы описывают связанную систему и регистрируются здесь один раз, хотя используются двумя паспортами.

## Исходные документы

- `KNOWLEDGE_GAP_DISCOVERY_ENRICHED_KNOWLEDGE_ENGINEERING_SPEC_RU.md` — родительское инженерное ТЗ.
- `KGD_EK_ARCHITECTURE.md` — архитектура.
- `KGD_EK_DATA_MODEL.md` — модель данных.
- `KGD_EK_IMPLEMENTATION_SPEC.md` — спецификация реализации.
- `KGD_EK_EVENTS_AND_CONTRACTS.md` — события и контракты.
- `KGD_EK_UI_SPEC.md` — UI-спецификация.
- `KGD_EK_EXECUTION_PLAN.md` — план фаз E0–E5.
- `KGD_EK_FILE_TREE.md` — дерево файлов.
- `KGD_EK_REPOSITORY_INTEGRATION.md` — интеграция с репозиторием.
- `KGD_EK_TESTING_SPEC.md` — тестирование.
- `KGD_EK_OPEN_QUESTIONS.md` — открытые вопросы AU-Q.
- `KGD_EK_COVERAGE_AND_COMPLETENESS.md` — Coverage vs Completeness.

[Открыть письмо с оригинальными вложениями в Gmail](https://mail.google.com/mail/u/0/#all/1a290a506ea209ea)

## Разделение ответственности

- **KGD** — диагностика и валидация пробелов в существующем корпусе знаний.
- **EK** — направленное обогащение только одобренных пробелов с сохранением provenance.
- Между обнаружением пробела и записью обогащённого знания сохраняется approval gate.

## Паспорта

- `knowledge-gap-discovery`
- `enriched-knowledge`

## Результат E0-аудита репозитория (2026-12-20)

**Исторический срез E0 (2026-12-20).** На момент аудита были найдены следующие смежные строительные блоки:

- **KGD:** Stochastic FindingExtractor сохраняет verbatim/normalized finding и source offsets; Debate Governor извлекает claims и проверяет противоречия в debate ClaimGraph; EmbeddingService предоставляет provider-backed embeddings; ObsGapsService измеряет instrumentation coverage сервисов, а не полноту знаний.
- **EK:** Research SourceAdapterRegistry содержит внешние поисковые адаптеры; WikiQueryService и WikiResearchService дают внутренний Wiki search/synthesis; Crystal Vault хранит версионируемые knowledge crystals.
- **Нельзя смешивать:** Knowledge Generator — отдельный эвристический цикл генерации/кристаллизации; он не диагностирует gaps в существующем корпусе и не выполняет EK enrichment.

### Критические архитектурные находки

1. `ISourceAdapter` предоставляет `search()`, но общего `fetch()` контракта нет. EK потребуется безопасный fetch-адаптер.
2. В Stochastic Search нет статуса accepted/rejected. Есть queued/running/completed/failed; completed run нельзя автоматически объявлять accepted.
3. Provider-backed embeddings существуют, но включаются конфигурацией. Offline hash embeddings не подходят для production semantic validation.
4. `LLMClientService` позволяет выбирать provider/model и передавать AbortSignal; отдельного `LLMRegistry` и подтверждённого `knowledgeCutoff` в model profiles не найдено. Наличие двух сравнимых моделей нужно подтвердить в E1.
5. Основная Dexie-схема — v45; Wiki Brain намеренно изолирован в собственной Dexie DB v3. Для KGD/EK предпочтительна новая версия основной схемы после проверки миграций.
6. EventBus, typed Zod event registry и lazy DI уже есть. Для KGD/EK добавляются собственные события/фабрики, не новая шина/контейнер.
7. KnowledgePanel и KnowledgeGenPanel уже существуют и остаются самостоятельными. KGD/EK потребуют отдельную Knowledge Enrichment panel позднее, в E5.

Полный отчёт с точными путями, строками, AU-Q и Go/No-Go: `docs/knowledge-enrichment/E0_AUDIT_REPORT.md`.

## Текущее состояние реализации

- **KGD:** реализованы pipeline, извлечение claims, cross-check, хранение snapshots и gaps, DI Phase 117 и панель Knowledge Gap Discovery. Паспорт: `knowledge-gap-discovery`.
- **EK:** Phase 119 содержит workflow с явным approval port, retrieval, provenance, trust dossier и clustering; материалы сохраняются append-only. Отдельная панель `src/components/EnrichedKnowledgePanel/EnrichedKnowledgePanel.tsx` показывает сохранённые материалы всех корпусов и их provenance.
- **Осталось для EK:** production search/fetch и trust adapters, полноценный UI подтверждения и запусков, интеграционная и браузерная проверка. Панель пока только для просмотра, сетевой поиск не запускает. Статус паспорта — partially-implemented.
- **Проверки:** `kgd-focused-tests.yml` включает тесты KGD, EK workflow, EK store и панели. Результаты конкретного запуска проверяются в CI; статус не заменяет проверку реальных провайдеров.

## Последовательность

Исходный execution plan: E0 → E1 → E2 → E3 → E4 → E5. Исторические выводы E0 выше не являются текущим статусом реализации. Эта Wiki-страница не заменяет исходные 12 файлов.

---

## Связанные материалы

- [Библиотека исследований и аналитики](./research-library-index.md)
- [Знания и память](./memory.md)
- [Панель: База знаний (RAG)](./panel-knowledge.md)

[← Все материалы](./README.md)
