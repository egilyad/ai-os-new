<!-- АВТОСГЕНЕРАЦИЯ: файл создан scripts/gen-wiki-docs.mjs из корпуса Wiki (src/components/WikiPanel). Не редактировать вручную. -->

# Stochastic Exclusion Search — исходное ТЗ

> Раздел: **Планы и спецификации исследований** · Статус: documented · Теги: VisualMind, Component Registry, SES, engineering-spec, source-document

Источники: `docs/sessions/2026-12-21-ses-integration-r1.md`, `src/kernel/contracts/ses.ts`, `src/components/StochasticExclusionSearchPanel/StochasticExclusionSearchPanel.tsx`, `src/components/StochasticExclusionSearchPanel/StochasticExclusionSearchPanel.test.tsx`

## Назначение страницы

Карточка-указатель на первоисточник Stochastic Exclusion Search (SES). Полный текст ТЗ не переписывается в Wiki: первоисточник остаётся авторитетной версией.

## Исходный документ

- **Файл:** `STOCHASTIC_EXCLUSION_SEARCH_ENGINEERING_SPEC_RU.md`
- **Тип:** исследование концепции + инженерное ТЗ
- **Версия:** 1.0
- **Язык:** русский
- **Дата документа:** 2026-12-17

[Открыть письмо с оригинальным вложением в Gmail](https://mail.google.com/mail/u/0/#all/1a290a506ea209ea)

## Границы доказательств

Документ содержит собственные метки доказательности ([ФАКТ], [SS-Spec]/[RSS-Spec], [AU], [ПРЕДЛОЖЕНИЕ], [ГИПОТЕЗА]). Их смысл следует читать в оригинальном файле. Наличие ТЗ не доказывает реализацию SES в репозитории.

## Проверенный baseline репозитория

Аудит смежной инфраструктуры выполнен. Подтверждены панель StochasticSearchPanel, StochasticSearchService, отдельный пост-анализ с embeddings/cosine/deduplication, Dexie stores, EventBus и RPM/TPM + AbortController.

Это не SES: текущие прогоны повторяют один и тот же вопрос и могут выполняться параллельно. В проверенных путях не обнаружены accepted-history exclusion builder, последовательная обратная связь между запусками, in-run novelty gate и SES stop rules.

## Связь с Component Registry

- Паспорт: stochastic-exclusion-search
- Следующий шаг: спроектировать минимальный SES delta поверх подтверждённой SS-инфраструктуры.
- Связанный источник: [Role Stochastic Search — исходное ТЗ](./component-spec-role-stochastic-search.md).

## Важно

Эта Wiki-страница — навигационный указатель, а не сокращённая инженерная спецификация. Решения о реализации принимаются по оригинальному вложению.

---

## Связанные материалы

- [Role Stochastic Search — исходное ТЗ](./component-spec-role-stochastic-search.md)
- [Библиотека исследований и аналитики](./research-library-index.md)

[← Все материалы](./README.md)
