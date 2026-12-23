<!-- АВТОСГЕНЕРАЦИЯ: файл создан scripts/gen-wiki-docs.mjs из корпуса Wiki (src/components/WikiPanel). Не редактировать вручную. -->

# Здоровье документации

> Раздел: **Диагностика** · Статус: verified · Теги: диагностика, документация, качество, метрики

Источники: `scripts/lib/docs-health.mjs`, `scripts/gen-wiki-docs-health.mjs`, `src/generated/wiki-docs-health.ts`

# Здоровье документации

> Автосгенерировано `scripts/gen-wiki-docs-health.mjs` из реального прогона проверки.
> Не редактировать вручную — обновляется вместе с викой.

Документация — такой же артефакт системы, как код: её можно проверять объективно.
Эта страница собирается из тех же проверок, что гоняет CI (`npm run docs:health`),
и показывает, *откуда* берётся каждое число.

## Показатели

| Показатель | Значение | Как считается |
| --- | --- | --- |
| Статей проверено | 489 | файлы `docs/wiki/*.md`, кроме индекса и этой страницы |
| Битые ссылки на исходники | 1 | пути из строки «Источники:» резолвятся как модули (расширение / index / glob) |
| Битые внутренние ссылки | 0 | markdown-ссылки внутри статей ведут на существующие файлы |
| Неполные статьи | 11 | текст короче 250 символов или пометка «пока не написана» |
| Статьи без источников | 46 | отсутствует строка «Источники:» (из них помечены verified: 2) |
| Панели с документацией | 184/197 | обычные панели из реестра маршрутов сопоставлены со статьёй |
| &nbsp;&nbsp;авто-панели техник | 83 | покрыты статьёй [Каталог панелей: раздел → маршрут → компонент → статья](./panels-catalog.md), пробелом не считаются |
| Проблемы манифеста | 0 | ссылки в `docs/manifest.json` резолвятся |
| Проблемы модели сущности | 0 | `docs/entity-model.json` разбирается и соответствует [Стандарт документации](./docs-standard.md) |
| README → вики | 33 (RU) / 33 (EN) | ссылки README.md и README_EN.md в `docs/wiki/*.md` резолвятся |
| README RU/EN расхождение | 0 | разница наборов статей между README.md и README_EN.md |
| Статьи вне README | 457 | не залинкованные напрямую из README.md |
| Статьи недостижимые по ссылкам | 2 | нет пути от README через внутренние ссылки (каталоги, индексы) |

Итог: **есть проблемы** — hard-ошибок: 1.

## Что требует внимания

Битые источники (1):
- wikilinks → `src/components/WikiPanel/wiki-link-resolver.ts`

Панели без статьи (13):
- ai-graph-builder (dashboard)
- topic-graph (dashboard)
- graph-studio (dashboard)
- universal-graph (dashboard)
- presence (agents)
- assistant-admin (agents)
- knowledge-gap-discovery (wiki)
- stochastic-search (research)
- stochastic-exclusion-search (research)
- role-stochastic-search (research)
- component-enriched-knowledge (research)
- topic-research (research)
- model-explorer (ai-providers)

Помечены verified, но без источников (2):
- audit-index
- audit-methodology

Недостижимы от README по ссылкам (2):
- dev-reality-map
- theme-warm-paper

## Как это проверяется

- Логика: `scripts/lib/docs-health.mjs` — одна на CLI и на эту страницу.
- CLI: `npm run docs:health` — печатает отчёт и падает при hard-ошибках.
- Эта страница: `npm run gen:wiki-docs-health` → `src/generated/wiki-docs-health.ts`.
- CI (job quality): шаг «Documentation health» гоняет CLI; «Wiki docs in sync» проверяет,
  что страница и зеркало не устарели. Больше о генераторах — в [Разработчикам: генераторы и сгенерированные файлы](./dev-generators.md).

---

## Связанные материалы

- [Разработчикам: генераторы и сгенерированные файлы](./dev-generators.md)
- [Разработчикам: ворота качества и CI](./dev-ci.md)
- [Каталог панелей: раздел → маршрут → компонент → статья](./panels-catalog.md)
- [Диагностика и известные проблемы](./diagnostics.md)

[← Все материалы](./README.md)
