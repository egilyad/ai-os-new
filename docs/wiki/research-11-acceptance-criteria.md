<!-- АВТОСГЕНЕРАЦИЯ: файл создан scripts/gen-wiki-docs.mjs из корпуса Wiki (src/components/WikiPanel). Не редактировать вручную. -->

# 11 — ACCEPTANCE CRITERIA

> Раздел: **Планы и спецификации исследований** · Статус: documented · Теги: исследования, herdr, integration, superagents-os, roadmap

Источники: `docs/research/sources/11_ACCEPTANCE_CRITERIA.md`

# 11 — ACCEPTANCE CRITERIA

## Общие
1. `npm run vendor:herdr` скачивает бинарник, сверяет SHA-256 с releases.herdr.dev/core/latest.json, `hc --version` работает.
2. Без установленного hc ядро ai-os стартует и работает без ошибок (graceful degradation, P1-11B null-фабрика).
3. Все herdr:* события валидируются Zod и появляются в event-registry (CI-проверка registry).
4. Витые тесты зелёные; e2e-спека herdr-session-cycle зелёная на Linux CI.

## Функциональные (принимаются демо)
5. Из UI создается сессия с внешним агентом (allowlist), статус idle→working→done виден live.
6. Результат работы читается в панели; сессия kill'ится из UI.
7. LLM-ассистент может через t-herdr-read прочитать вывод; t-herdr-run/send требуют approval.
8. AGEMS-задача выполняется внешним агентом в herdr-сессии, результат возвращается в задачу.
9. Рестарт sync-server/страницы не убивает сессию (персистентность holder'а).

## Безопасность
10. Ни один execute-инструмент не выполняется без подтверждения; логирование всех вызовов в run-history.
11. HC_SESSION=superagents — состояние не смешивается с пользовательским Herdr (если установлен).
12. file.*/machine.*/home.* НЕ экспонированы как инструменты на этапе 1.

## Производительность
13. Событие статуса доставляется в EventBus < 1 c (heartbeat не в счёт).
14. Опрос статуса не поллингом, а через events.subscribe (проверить отсутствие setInterval-поллинга в коде).

---

## Связанные материалы

- [Herdr: серия интеграции рантайма](./research-hub-herdr.md)
- [Research Knowledge Map — тематическая карта исследований](./research-knowledge-map.md)

[← Все материалы](./README.md)
