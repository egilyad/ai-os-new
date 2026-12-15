<!-- АВТОСГЕНЕРАЦИЯ: файл создан scripts/gen-wiki-docs.mjs из корпуса Wiki (src/components/WikiPanel). Не редактировать вручную. -->

# 08 — IMPLEMENTATION ROADMAP (этапы независимы, каждый проверяем)

> Раздел: **Планы и спецификации исследований** · Статус: documented · Теги: исследования, herdr, integration, superagents-os, roadmap

Источники: `docs/research/sources/08_IMPLEMENTATION_ROADMAP.md`

# 08 — IMPLEMENTATION ROADMAP (этапы независимы, каждый проверяем)

| Этап | Объём | Содержание | Критерий проверки |
|---|---|---|---|
| 0. Vendor herdr-core | 0 кода | скрипт загрузки официального бинарника (SHA-256 из latest.json) для win/linux/mac | `hc --version` на CI |
| 1. HerdrClientService | ~300 строк | spawn `hc connect`, line JSON-RPC, hello-гейт генерации, реконнект | unit-тесты с мок-процессом |
| 2. HerdrEventBridge | ~200 строк | events.subscribe → EventBus herdr:* | интеграционный тест: fake-агент (как в наших E4-E7) даёт status/finished |
| 3. Read-only инструменты | ~250 строк | t-herdr-ls/get/read + permission read | vitest + e2e |
| 4. Execute + approval | ~350 строк | t-herdr-run/send/wait/kill/exec через approval | e2e: задача AGEMS исполняется внешним агентом |
| 5. Панель Terminals | ~400 строк | список сессий, статусы, вывод (terminal.read), кнопки kill/attach | Playwright-спека |
| 6. Интеграция с AGEMS | ~300 строк | executor диспетчеризации задач в herdr-сессии; результат → task work-product | e2e task-cycle с реальным hc |
| 7. (опционально) attach-стрим | framed mode | xterm-подобный просмотр в панели | ручная проверка |
Этапы 0–3 не дают новых прав на исполнение и безопасны первыми. Этап 4 — первый «острый»,
требует approval-UX. Оценки строк — ориентировочные (по аналогии с browser-use проводками ai-os).

---

## Связанные материалы

- [Herdr: серия интеграции рантайма](./research-hub-herdr.md)
- [Research Knowledge Map — тематическая карта исследований](./research-knowledge-map.md)

[← Все материалы](./README.md)
