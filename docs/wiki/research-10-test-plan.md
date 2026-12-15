<!-- АВТОСГЕНЕРАЦИЯ: файл создан scripts/gen-wiki-docs.mjs из корпуса Wiki (src/components/WikiPanel). Не редактировать вручную. -->

# 10 — TEST PLAN

> Раздел: **Планы и спецификации исследований** · Статус: documented · Теги: исследования, herdr, integration, superagents-os, roadmap

Источники: `docs/research/sources/10_TEST_PLAN.md`

# 10 — TEST PLAN

## Unit (vitest, по образцу kernel-тестов ai-os)
- HerdrClientService: мок-процесс `hc connect` (echo-строки JSON-RPC) — hello-гейт (generation≠1 →
  ошибка), таймауты, реконнект-backoff, dispose убивает ребёнка.
- Маппинг notification→event: все 12 типов + heartbeat/missed.
- Маппинг error kinds → доменные ошибки (not_found/blocked/unavailable/status_mismatch).

## Интеграционные (реальный бинарник hc, vendored-скриптом; тот же подход, что в наших экспериментах)
- T1 run --bg fake-агент (OSC 7501 idle) → get → status=idle.
- T2 send задача → wait → read содержит результат → status=done (сценарий E4–E7 лога экспериментов).
- T3 events: created/status/turn/finished наблюдаются в порядке seq.
- T4 kill → state=finished, reason=killed (сверять по полю `state`, не `live` — см. ретест E10b).
- T5 exec exit code + stdout; not_found на несуществующем имени → код 3.
- T6 server stop → следующий вызов автостартует core.

## E2E (Playwright, по образцу opencode-task-cycle.spec.ts)
- Панель Terminals видит сессию, статус меняется live (EventBus-мост), kill из UI.
- AGEMS-задача → t-herdr-run → результат в work-product; approval-гейт срабатывает на send/kill.
- Деградация: hc отсутствует → панели скрыты, ядро живо (сервис возвращает null).

## Негативные/безопасность
- Попытка t-herdr-run без approval → отказ; send на blocked без force → HerdrBlocked.
- Изоляция HC_SESSION=superagents: пользовательские сессии default-инстанса не видны в списке.

## Не тестируем в CI
Windows-специфика (ConPTY) — вручную на Windows-машине по чеклисту из experiments; поведение
удалённых машин (SSH/--via) — вне этапа 1.

---

## Связанные материалы

- [Herdr: серия интеграции рантайма](./research-hub-herdr.md)
- [Research Knowledge Map — тематическая карта исследований](./research-knowledge-map.md)

[← Все материалы](./README.md)
