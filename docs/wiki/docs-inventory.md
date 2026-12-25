<!-- АВТОСГЕНЕРАЦИЯ: файл создан scripts/gen-wiki-docs.mjs из корпуса Wiki (src/components/WikiPanel). Не редактировать вручную. -->

# Инвентаризация документации

> Раздел: **Разработчикам** · Статус: verified · Теги: документация, инвентаризация, каталог, метрики

Источники: `scripts/gen-docs-inventory.mjs`, `docs/inventory.json`, `src/generated/wiki-docs-inventory.ts`

# Инвентаризация документации

> Автосгенерировано `scripts/gen-docs-inventory.mjs` из отслеживаемых git-файлов `docs/**/*.md`.
> Машиночитаемая версия — `docs/inventory.json`. Не редактировать вручную.

Это Этап 1 программы документации: учёт Markdown-файлов в заданной области. Всего: **884** документов (PR57 integration audit исключён, чтобы журнал CI не создавал самозависимый хеш; только отслеживаемые git): `docs/**` плюс корневые `*.md`, `.superagents/**` и `src/kernel/DEPENDENCY_MAP.md`.
Пять генерируемых страниц-самоотчётов (`docs-health`, `docs-inventory`, `dev-reality-map`, `dev-checks`, `docs-index`) исключены, чтобы числа не зависели от самих отчётов.

## По категориям

| Категория | Документов |
| --- | --- |
| audits | 25 |
| repo | 40 |
| top | 332 |
| wiki | 487 |

## По языку

| Язык | Документов |
| --- | --- |
| en | 134 |
| mixed | 268 |
| ru | 482 |

_Основной язык подробной документации — русский (`ru`)._

## Дубликаты содержимого (0)

Не найдено.

## Совпадающие заголовки (107)

- ««ai second brain» мэтта вулфа: архитектура и переносимые идеи для superagents os»: `docs/research/sources/Matt_Wolfe_Second_Brain_анализ_SuperAgents_OS.md`, `docs/wiki/research-matt-wolfe-second-brain-superagents-os.md`
- «🧠 superagents os»: `README.md`, `README_EN.md`
- «00 — overview: herdr (технологическая карточка-обзор)»: `docs/research/sources/00_OVERVIEW.md`, `docs/wiki/research-00-overview.md`
- «01 — source audit: herdr (herdr-core + herdr-app)»: `docs/research/sources/01_SOURCE_AUDIT.md`, `docs/wiki/research-01-source-audit.md`
- «01 — system architecture»: `.superagents/skills/superagents-architecture/Chapters/01-system-architecture.md`, `docs/01-system-architecture.md`
- «02 — capabilities map: herdr-core (реальные возможности)»: `docs/research/sources/02_CAPABILITIES.md`, `docs/wiki/research-02-capabilities.md`
- «03 — superagents os audit (ai-os-new v4.5.0, commit 1e96f3d, 2026-11-25)»: `docs/research/sources/03_SUPERAGENTS_OS_AUDIT.md`, `docs/wiki/research-03-superagents-os-audit.md`
- «04 — capability mapping: herdr ↔ superagents os»: `docs/research/sources/04_CAPABILITY_MAPPING.md`, `docs/wiki/research-04-capability-mapping.md`
- «05 — integration analysis: варианты a–e»: `docs/research/sources/05_INTEGRATION_ANALYSIS.md`, `docs/wiki/research-05-integration-analysis.md`
- «06 — target architecture (предлагаемая)»: `docs/research/sources/06_TARGET_ARCHITECTURE.md`, `docs/wiki/research-06-target-architecture.md`
- «07 — spec: интеграция superagents os ↔ herdr-core»: `docs/research/sources/07_SPEC.md`, `docs/wiki/research-07-spec.md`
- «08 — implementation roadmap (этапы независимы, каждый проверяем)»: `docs/research/sources/08_IMPLEMENTATION_ROADMAP.md`, `docs/wiki/research-08-implementation-roadmap.md`
- «09 — file change plan (предполагаемые изменения superagents os)»: `docs/research/sources/09_FILE_CHANGE_PLAN.md`, `docs/wiki/research-09-file-change-plan.md`
- «10 — test plan»: `docs/research/sources/10_TEST_PLAN.md`, `docs/wiki/research-10-test-plan.md`
- «100x engineer skill: формальная верификация, мультиагентный контроль качества и интеграция с opencode и superagents os»: `docs/research/sources/100x_Engineer_Skill_Research_for_OpenCode_and_SuperAgents_OS.md`, `docs/wiki/research-100x-engineer-skill-research-for-opencode-and-superagents-os.md`
- «11 — acceptance criteria»: `docs/research/sources/11_ACCEPTANCE_CRITERIA.md`, `docs/wiki/research-11-acceptance-criteria.md`
- «12 — risks, limitations, open questions»: `docs/research/sources/12_RISKS_AND_LIMITATIONS.md`, `docs/wiki/research-12-risks-and-limitations.md`
- «13 — implementation handoff (пакет для coding agent)»: `docs/research/sources/13_IMPLEMENTATION_HANDOFF.md`, `docs/wiki/research-13-implementation-handoff.md`
- «agentdesktop как инфраструктурный чертёж для superagents os»: `docs/research/sources/Agentdesktop_анализ_SuperAgents_OS.md`, `docs/wiki/research-agentdesktop-superagents-os.md`
- «agentteams — коллаборативная мультиагентная среда: командная координация, жизненный цикл задач и интеграция с superagents os»: `docs/research/sources/AgentTeams_Collaborative_MultiAgent_OS_Research_for_SuperAgents_OS.md`, `docs/wiki/research-agentteams-collaborative-multiagent-os-research-for-superagents-os.md`
- … +87 заголовков

## Код-сущности (существующие авто-каталоги)

Инвентарь сущностей кода уже ведётся генераторами (не дублируется здесь):
[Каталог панелей: раздел → маршрут → компонент → статья](./panels-catalog.md), [Каталог компонентов OS](./dev-component-catalog.md), [Каталог событий шины](./dev-event-catalog.md), [Контракты ядра](./dev-contracts.md), [Каталог сторов](./dev-store-catalog.md), [Каталог локализации](./dev-i18n-catalog.md), [Скрипты и CLI](./dev-scripts.md), [Каталог тестов](./dev-tests-catalog.md), [Карта зависимостей ядра (DI)](./dev-service-map.md).

Связи «панель → маршрут → компонент → тесты» — в [Здоровье документации](./docs-health.md) и [Каталог панелей: раздел → маршрут → компонент → статья](./panels-catalog.md).

## Как это считается

- Категория — по первой папке под `docs/` (`wiki`, `audits`, `history`, `roadmap`, `reference`, `superseded`, `active`, `new`, иначе `top`); всё вне `docs/` — `repo` (README, AGENTS, CHANGELOG, `.superagents`, dependency map).
- Язык — доля кириллицы среди букв: `ru` ≥ 0.5, `en` ≤ 0.15, иначе `mixed`.
- Дубликаты содержимого — совпадение sha1 нормализованного текста (без пробелов, в нижнем регистре).
- Совпадающие заголовки — нормализованный первый `#`-заголовок.
- Источник данных: `scripts/gen-docs-inventory.mjs` → `docs/inventory.json` → эта страница.
- Дальше: Этап 2 (модель сущности, статусы достоверности, источники истины) и Этап 4 (полная карта систем); см. [Разработчикам: генераторы и сгенерированные файлы](./dev-generators.md) и [Разработчикам: ворота качества и CI](./dev-ci.md).

---

## Связанные материалы

- [Здоровье документации](./docs-health.md)
- [Разработчикам: генераторы и сгенерированные файлы](./dev-generators.md)
- [Разработчикам: карта каталогов](./dev-layout.md)
- [Разработчикам: ворота качества и CI](./dev-ci.md)

[← Все материалы](./README.md)
