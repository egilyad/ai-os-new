<!-- АВТОСГЕНЕРАЦИЯ: файл создан scripts/gen-wiki-docs.mjs из корпуса Wiki (src/components/WikiPanel). Не редактировать вручную. -->

# Topic Research System — исходный пакет исследований

> Раздел: **Планы и спецификации исследований** · Статус: documented · Теги: VisualMind, Component Registry, Topic Research, PRE-SPEC, audit

Источники: `docs/topic-research-system/R0_AUDIT_REPORT.md`, `docs/topic-research-system/R1_ENGINEERING_SPEC.md`, `docs/topic-research-system/R1_COVERAGE_MATRIX_CHECKPOINT.md`, `src/kernel/contracts/topic-research-system.ts`, `src/kernel/services/topic-research/topic-research-orchestrator.ts`, `src/kernel/services/topic-research/topic-research-orchestrator.test.ts`

## Назначение страницы

Индекс трёх исходных материалов Topic Research System. Они описывают предпроектную концепцию и анализ, а не завершённое инженерное ТЗ.

## Исходные документы

1. `TOPIC_PROFILER_REPOSITORY_AUDIT_RU.md` — аудит Topic Profiler / Question Grid Runner / Coverage Matrix.
2. `QUESTION_GRID_COVERAGE_RESEARCH_RU.md` — исследование концепций.
3. `TOPIC_RESEARCH_SYSTEM_PRE_SPEC_RU.md` — PRE-SPEC.

[Открыть письмо с оригинальными вложениями в Gmail](https://mail.google.com/mail/u/0/#all/1a290a506ea209ea)

## Результат R0-аудита кода (2026-12-20)

**R0 завершён. TRS как единый TP → QGR → CM workflow пока не реализован.** Но в репозитории есть существенная смежная основа:

- TopicGraph уже умеет ingest источников, LLM-извлечение claims, evidence/provenance, concepts/relations/conflicts, aspect decomposition и генерацию вопросов для слабых аспектов.
- TopicGraph completeness использует простой entity-count score и aspect statuses. Это не полноценная Coverage Matrix: нет девяти измерений, lifecycle состояний и knownUnknowns.
- ResearchEngine выполняет итеративный поиск по одному вопросу за цикл, предлагает follow-up questions, но не имеет постоянной Question Grid, типов/приоритетов/DAG, lifecycle, waves, бюджета и пользовательских checkpoint gates.
- TopicGraph хранит данные в собственной Dexie DB v2; ResearchEngine сохраняет сессии через BucketStorageAdapter.
- TopicGraphPanel и ResearchEnginePanel уже существуют и должны остаться самостоятельными. TRS потребует отдельную панель/пункт меню после подготовки инженерного ТЗ.

**Архитектурное решение:** использовать TopicGraph как источник claims/evidence и graph projection; TopicAspect может дать corpus-derived seed для Topic Profile, но не заменяет профиль. Создать самостоятельные TP/QGR/CM сервисы и тонкий ResearchSessionOrchestrator. Не использовать scalar TopicGraph coverage как оценку полноты темы.

Полный отчёт с путями, строками, тестами и границами: `docs/topic-research-system/R0_AUDIT_REPORT.md`.

## Статус и ограничение

PRE-SPEC остаётся PRE-SPEC. Текущий R0-аудит закрывает прежнее ограничение документа 1 «код недоступен», но не превращает пакет в approved engineering spec. До R1 требуется полноценное инженерное ТЗ с контрактами, storage, событиями, UI и acceptance tests.

## Связь с Component Registry

- Паспорт: `topic-research-system`
- Отличать Topic Research workflow от Topic Graph: граф тем — смежная инфраструктура, а не доказательство наличия полного исследовательского процесса.

---

## Связанные материалы

- [Topic Graph: дорожная карта развития](./research-topicgraph-roadmap.md)
- [Библиотека исследований и аналитики](./research-library-index.md)

[← Все материалы](./README.md)
