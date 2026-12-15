<!-- АВТОСГЕНЕРАЦИЯ: файл создан scripts/gen-wiki-docs.mjs из корпуса Wiki (src/components/WikiPanel). Не редактировать вручную. -->

# 12 — RISKS, LIMITATIONS, OPEN QUESTIONS

> Раздел: **Исследования и технологии** · Статус: documented · Теги: исследования, herdr, integration, superagents-os, roadmap

Источники: `docs/research/sources/12_RISKS_AND_LIMITATIONS.md`

# 12 — RISKS, LIMITATIONS, OPEN QUESTIONS

## Риски
| Риск | Вероятность | Влияние | Митигация |
|---|---|---|---|
| 0.x-API herdr (preview) | средняя | среднее | additive-only дисциплина + released-схема-тест у herdr; гейт по generation=1 + version floor; pin версии в vendor-скрипте |
| Нет локальной аутентификации hc | — (факт) | высокое (см. ниже) | все execute-пути через approval ai-os; HC_SESSION-изоляция; allowlist; НЕ экспортировать file.* |
| Один мейнтейнер herdr | средняя | среднее | Apache-2.0 + бинарная дистрибуция позволяют fork/replace; слой адаптера изолирует |
| Windows-края (ConPTY-диффы) | низкая | среднее | herdr сам шипит conpty.dll и имеет 811 строк windows-e2e; наш этап-1 не использует attach |
| Двойное доверие: браузерный ai-os + нативный hc | — | среднее | модель доверия задокументирована: hc = учётная запись ОС; ai-os подтверждает опасное |
| Рост зависимости (бинарник 8.6 МБ) | низкая | низкое | vendored, версионируется SHA-256 |

## Ограничения
- Эксперименты — ТОЛЬКО Linux; Windows-заявки подтверждены кодом/CI herdr, но не нашим прогоном.
- E9b (отказ send на blocked) не воспроизведён в sandbox из-за бага тестовой обвязки (нет newline-
  flush в fake-агенте); путь подтверждён кодом (input.rs) и тестами herdr — помечен «code-verified».
- herdr.dev/tui/docs (Herdr 1.x TUI) — исходники недоступны; CLI-команды из той документации
  (`herdr workspace create`, `agent start`, …) в репозиториях НЕ существуют — интеграцию строить
  только на `hc` + OpenRPC.
- Home/iroh и machine.add (SSH) не исследованы экспериментально и исключены из этапа 1.

## Открытые вопросы (для следующей итерации)
1. Запуск на реальной Windows-машине пользователя (поведение named pipe, PATH, PowerShell-7).
2. Взаимодействие с пользовательским Herdr, если он уже установлен (общий default-инстанс?
   рекомендация — всегда HC_SESSION=superagents).
3. Нужен ли attach-стрим (этап 7) — требует framed mode и xterm-совместимого рендера в браузере.
4. Должен ли t-herdr-* работать через MCP-интерфейс для внешних агентов (симметрия с tasks-mcp-server).

---

## Связанные материалы

- [Herdr: серия интеграции рантайма](./research-hub-herdr.md)
- [Research Knowledge Map — тематическая карта исследований](./research-knowledge-map.md)

[← Все материалы](./README.md)
