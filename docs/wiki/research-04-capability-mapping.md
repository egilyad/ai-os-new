<!-- АВТОСГЕНЕРАЦИЯ: файл создан scripts/gen-wiki-docs.mjs из корпуса Wiki (src/components/WikiPanel). Не редактировать вручную. -->

# 04 — CAPABILITY MAPPING: Herdr ↔ SuperAgents OS

> Раздел: **Исследования и технологии** · Статус: documented · Теги: исследования, herdr, integration, superagents-os

Источники: `docs/research/sources/04_CAPABILITY_MAPPING.md`

# 04 — CAPABILITY MAPPING: Herdr ↔ SuperAgents OS

Статусы: EXISTS (уже есть в ai-os) / PARTIAL / MISSING / DIFFERENT / UNKNOWN.
Файлы ai-os: src/kernel/...; файлы herdr: crates/herdr-core/src/....

## Agent Runtime
| Возможность Herdr | Реализация в Herdr | Аналог в SuperAgents OS | Статус | Ценность |
|---|---|---|---|---|
| Создание/запуск агента (PTY-сессия) | terminal.run, api/run.rs | SubAgentService (только LLM-вызовы, без процессов) | DIFFERENT | Высокая |
| Управление сессиями | Registry, terminals.json | AgentExecutionService (Dexie-записи) | DIFFERENT | Высокая |
| Мониторинг статуса | OSC 7501 idle/working/done/blocked/error | agent-health-monitor (только LLM-метрики) | MISSING | Высокая |
| Завершение/восстановление | kill + kept/resume (OSC 7577) | отсутствует | MISSING | Высокая |
| Параллельные процессы | holder + N PTY | MAX_CONCURRENT_SUB_AGENTS=16 (LLM) | DIFFERENT | Средняя |

## Orchestration
| Делегирование агент→агент | parent/children + notes (`hc send $HC_TERMINAL_ID`) | task-handoff, dispatcher (внутренние LLM) | DIFFERENT | Высокая |
| Контроль выполнения | terminal.wait (событийный) | run-history, mission-ledger | PARTIAL | Средняя |
| Запуск на удалённых машинах | machine.add --on (SSH/--via), Home p2p | отсутствует | MISSING | Средняя |

## Communication
| JSON-RPC API (39 методов, OpenRPC) | schema/hc.openrpc.json | HTTP sync-server :3001 (WS/SSE) | DIFFERENT | — |
| CLI | `hc` (скриптабельный, --json) | cli/superagents.mjs (ops) | PARTIAL | Средняя |
| Событийная шина | events.subscribe (12 типов) | EventBus (581 событие, in-app) | DIFFERENT | — |
| KV-стор оркестратора | doc.get/set (CAS) | Dexie | DIFFERENT | Низкая |

## Desktop / Windows
| Запуск внешних программ | terminal.run / machine.exec | process-adapter (только node, ВЫКЛ) | MISSING | Ключевая |
| Терминалы (PTY) | ConPTY + собственный conpty.dll | node-pty/xterm отсутствуют | MISSING | Ключевая |
| Долгоживущие процессы | holder-архитектура, рестарты, handover | отсутствует | MISSING | Ключевая |
| Внешние coding-агенты | запуск claude/codex/... в сессии | только обратный паттерн (OpenCode→MCP) | MISSING | Ключевая |
| Windows-поддержка | первый класс (ConPTY, Job Objects, e2e) | браузерное приложение (кросс-платформ. как веб) | DIFFERENT | Высокая |

## Agent Observability
| Статусы в реальном времени | события status/turn | EventBus (только внутренние) | MISSING | Высокая |
| Логи/история вывода | terminal.read + 1 МБ tail + screens/*.snap | agent journal (LLM) | PARTIAL | Средняя |
| Ошибки | стабильные error kinds + exit codes | LOUD-fail инструментов | PARTIAL | Низкая |

**Итог:** пересечений, где Herdr дублирует SuperAgents OS, нет; ядро ценности — 4 «Ключевых»
пропуска в области внешних процессов/терминалов/PTY/агентов. LLM-оркестрация у ai-os сильнее
и остаётся своей; herdr-core не заменяет ни Debates, ни Wiki-Brain, ни LLM-мост.

---

## Связанные материалы

- [Herdr: серия интеграции рантайма](./research-hub-herdr.md)
- [Research Knowledge Map — тематическая карта исследований](./research-knowledge-map.md)

[← Все материалы](./README.md)
