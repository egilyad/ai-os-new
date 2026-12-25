<!-- АВТОСГЕНЕРАЦИЯ: файл создан scripts/gen-wiki-docs.mjs из корпуса Wiki (src/components/WikiPanel). Не редактировать вручную. -->

# Concept Blending — исходные документы

> Раздел: **Планы и спецификации исследований** · Статус: documented · Теги: VisualMind, Component Registry, Concept Blending, audit, implementation-spec

Источники: `src/kernel/contracts/concept-blending-pipeline.ts`, `src/kernel/services/concept-blending/concept-blending-pipeline.ts`, `src/kernel/services/concept-blending/concept-blending-pipeline.test.ts`, `src/components/ConceptBlenderPanel/StandaloneConceptBlendingWorkspace.tsx`, `src/components/ConceptBlenderPanel/StandaloneConceptBlendingWorkspace.test.tsx`

## Назначение страницы

Единая точка входа для двух исходных документов Concept Blending. Они имеют разные функции и не должны сливаться в один статус.

## Исходные документы

1. **`CONCEPT_BLENDING_IMPLEMENTATION_SPEC_RU.md`** — implementation spec v1.0-draft.
2. **`CONCEPT_BLENDING_REPOSITORY_AUDIT_RU.md`** — audit-документ v1.0.

[Открыть письмо с обоими оригинальными вложениями в Gmail](https://mail.google.com/mail/u/0/#all/1a290a506ea209ea)

## Критическое ограничение аудита

В приложенном audit-документе прямо указано, что аудит исходного кода не был проведён. Поэтому он не подтверждает текущую реализацию. Нужен отдельный актуальный аудит репозитория.

## Связь с Component Registry

- Паспорт: `concept-blending`
- Известная точка интеграции в паспорте: `ConceptBlenderPanel`.
- Не создавать дублирующие панель или сервис до проверки реализации и контрактов.

## Проверенный baseline репозитория

Сейчас в коде есть ConceptBlenderPanel и ConceptBlender, но это debate-deadlock helper: keyword-триггеры, фиксированный каталог концептуальных пар и детерминированная генерация текста. Он питается аргументами live debate.

Это не полная standalone-операция из implementation spec. В проверенных файлах нет прямого ввода 2–4 концепций с целью, LLM-пайплайна Structured/Creative, projection/unblending, provenance, judge/evaluation, session storage/checkpoints или экспорта.

Существующий debate helper нужно сохранить. Полная Concept Blending capability должна быть отдельной сущностью, а не заменой старого инструмента.

## Важно

Оригинальные файлы являются первоисточниками. Эта страница только связывает их с паспортом и статусами.

---

## Связанные материалы

- [Инструменты анализа дебатов](./panel-debate-toolkit.md)
- [Библиотека исследований и аналитики](./research-library-index.md)

[← Все материалы](./README.md)
