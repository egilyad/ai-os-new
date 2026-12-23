<!-- АВТОСГЕНЕРАЦИЯ: файл создан scripts/gen-wiki-docs.mjs из корпуса Wiki (src/components/WikiPanel). Не редактировать вручную. -->

# Role Stochastic Search — исходное ТЗ

> Раздел: **Планы и спецификации исследований** · Статус: documented · Теги: VisualMind, Component Registry, roles, stochastic-search, engineering-spec

Источники: `docs/sessions/2026-12-20-ses-role-stochastic-integration-r0.md`, `src/kernel/contracts/role-stochastic-search.ts`, `src/kernel/services/role-stochastic-search/role-experiment-runner.ts`, `src/components/RoleStochasticSearchPanel/RoleStochasticSearchPanel.tsx`, `src/components/RoleStochasticSearchPanel/RoleStochasticSearchPanel.test.tsx`

## Назначение страницы

Карточка-указатель на оригинальное инженерное ТЗ Role Stochastic Search. Это отдельная возможность поиска, использующая существующую ролевую инфраструктуру; она не заменяет библиотеку ролей.

## Исходный документ

- **Файл:** `ROLE_STOCHASTIC_SEARCH_ENGINEERING_SPEC_RU.md`
- **Тип:** инженерное ТЗ
- **Версия:** 1.0
- **Язык:** русский

[Открыть письмо с оригинальным вложением в Gmail](https://mail.google.com/mail/u/0/#all/1a290a506ea209ea)

## Проверенный baseline репозитория

Подтверждены RoleService, RolesStore, Role с полем systemPrompt, UI RolesPanel и RoleVersionService (до 50 снимков на роль). Отдельный UnifiedRoleRegistry имеет пустой fallback-набор ролей и не должен подменять основной RoleService.

Execution gap: в проверенном пути AgentService.resolveAgent читает system prompt из topology node config, а AgentRuntime строит prompt из cfg.role. Прямое применение RoleService.getRole(roleId) в LLM runtime не подтверждено.

## Связь с Component Registry

- Паспорт: role-stochastic-search
- Смежная инфраструктура: существующая система ролей.
- Следующий шаг: проверить execution bridge и спроектировать read-only snapshot/applier без мутации глобальной конфигурации агента.

## Важно

Полный текст и его требования находятся в оригинальном вложении. Wiki не утверждает, что функциональность уже реализована.

---

## Связанные материалы

- [Stochastic Exclusion Search — исходное ТЗ](./component-spec-ses.md)
- [Роли агентов: как настраивать и использовать](./roles-for-agents.md)
- [Библиотека исследований и аналитики](./research-library-index.md)

[← Все материалы](./README.md)
