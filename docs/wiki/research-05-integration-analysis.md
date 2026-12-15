<!-- АВТОСГЕНЕРАЦИЯ: файл создан scripts/gen-wiki-docs.mjs из корпуса Wiki (src/components/WikiPanel). Не редактировать вручную. -->

# 05 — INTEGRATION ANALYSIS: варианты A–E

> Раздел: **Исследования и технологии** · Статус: documented · Теги: исследования, herdr, integration, superagents-os

Источники: `docs/research/sources/05_INTEGRATION_ANALYSIS.md`

# 05 — INTEGRATION ANALYSIS: варианты A–E

Оценки: ★ (слабо) — ★★★★★ (сильно). Контекст: ai-os — браузерный kernel + optional node-сервер;
herdr-core — нативный демон с socket-API; целевая ОС-среда пользователя — Windows.

## A. External Runtime (herdr-core как отдельный управляемый runtime)
Совместимость ★★★★ (оба — локальные процессы; ai-os управляет через sidecar-паттерн — уже есть
browser-sidecar :3100); Сложность ★★ (обёртка вокруг `hc`); Зависимости ★★★★ (binary-only, не
crate); Windows ★★★★★; Расширяемость ★★★ (ограничена API herdr); Риск ★★★★ (additive-only API,
но 0.x). Польза: полный цикл sessions/status/events/exec сразу. Вердикт: базовый слой, нужен.

## B. Core Integration (возможности herdr-core внутри ai-os как Rust-crate)
Совместимость ★★ (TS-проект; FFI/WASM — PTY в браузере невозможен); Сложность ★; Риск ★★
(publish=false, API нестабилен как крейт). Вердикт: ❌ отклонить — браузерное ядро не может
встроить PTY-крейт; единственный путь — внешний процесс, т.е. вариант A.

## C. Adapter Integration (Herdr Adapter в ai-os)
Совместимость ★★★★★ (ровно ложится на существующие паттерны: service-registration фаза +
EventBus + tool-pipeline permission + approval); Сложность ★★★; Windows ★★★★★; Расширяемость
★★★★★. Польза: маппинг herdr-терминалов в сущности ai-os (агент/задача), события → EventBus,
опасные операции → AgemsApprovalService. Вердикт: основной рекомендованный путь (вместе с A).

## D. Agent Infrastructure (herdr как инфраструктура для coding-агентов)
Совместимость ★★★★ (AGEMS-задачи получают исполнителя-в-терминале; обратный паттерн
tasks-mcp-server остаётся); Сложность ★★★★; Польза ★★★★★: закрывает «Ключевые» пропуски —
запуск claude/codex/…, их статусы через OSC 7501, чтение результатов. Вердикт: включить в C
как primary use case.

## E. Selective Reimplementation (свои механизмы по образцу)
Совместимость ★★★★★; Объём разработки ★★★★★ (плохо): самописный PTY-менеджмент на Windows
(ConPTY+Job Objects), держатель-процесс, VT-парсер, resume-протокол — месяцы работы при
существующем зрелом Apache-2.0 решении. Вердикт: ❌ как замена; ✅ только для идей (например,
«программа сама сообщает статус» — OSC 7501 как паттерн для будущих ai-os-агентов).

## Итоговая рекомендация
**A + C + D**: herdr-core — внешний runtime (managed sidecar), управляемый через Herdr Adapter
в kernel ai-os; первичный сценарий — терминальная инфраструктура для внешних coding-агентов в
AGEMS-задачах. B и E отклонены. Отдельно: использовать архитектурные идеи herdr (holder-паттерн
самовосстановления, OSC-статусы, additive-only API-дисциплина) в собственных сервисах ai-os.

---

## Связанные материалы

- [Herdr: серия интеграции рантайма](./research-hub-herdr.md)
- [Research Knowledge Map — тематическая карта исследований](./research-knowledge-map.md)

[← Все материалы](./README.md)
