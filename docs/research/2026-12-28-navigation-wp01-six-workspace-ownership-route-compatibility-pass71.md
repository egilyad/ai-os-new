# Pass71 — Six-Workspace Ownership Mapping & Route Compatibility Matrix

**Date:** 2026-12-28 · **Branch:** main  
**Status:** proposed presentation mapping; runtime implementation not approved.

## Evidence and method
Exact feature-ID join of Pass56 blueprint (blob `3624ac1f81e72628334fa02f78dd57ab895ec7f1`) and Pass70 route inventory (blob `9c63c13e3c024573cc29eb1e5e95681f2d56a9fb`). All 281 IDs join exactly once. Workspace/tab assignment is proposed presentation ownership, not domain ownership. Original route and panel metadata are retained in JSON alongside blueprint paths.

## Coverage
| Workspace | Tabs | Features |
|---|---:|---:|
| Workspace | 6 | 32 |
| Cognitive Lab | 6 | 131 |
| Agents | 4 | 24 |
| Knowledge | 3 | 18 |
| Engineering | 4 | 32 |
| Administration | 5 | 44 |
| Total | 28 | 281 |

## Discrepancy requiring review
- `component-registry`: Pass56 path `/component-registry`; Pass70 route `/components`. Preserve both as evidence; do not infer an alias or choose a runtime destination without source verification.
No other path discrepancies in the document join. This is not a runtime reachability proof.

## Tab matrix
### Workspace (`workspace`)
Primary reference: `/`.

| Tab | ID | Features |
|---|---|---:|
| Обзор | `home` | 1 |
| Ассистент | `assistant` | 1 |
| Работа | `work` | 9 |
| Задачи и процессы | `execution` | 10 |
| Коммуникации | `communication` | 9 |
| Live и голос | `voice-live` | 2 |

### Cognitive Lab (`cognitive-lab`)
Primary reference: `/synthesis`.

| Tab | ID | Features |
|---|---|---:|
| Дебаты и синтез | `debate-studio` | 17 |
| Рассуждение и эпистемика | `reasoning` | 30 |
| Исследования и открытия | `research` | 21 |
| Стратегия и прогнозирование | `strategy` | 4 |
| Библиотека техник | `techniques` | 58 |
| Конструктор | `builder` | 1 |

### Agents (`agents`)
Primary reference: `/agents`.

| Tab | ID | Features |
|---|---|---:|
| Каталог и идентичность | `directory` | 6 |
| Работа агентов | `runtime` | 6 |
| Команды и флот | `teams` | 9 |
| Экосистема | `ecosystem` | 3 |

### Knowledge (`knowledge`)
Primary reference: `/knowledge`.

| Tab | ID | Features |
|---|---|---:|
| База знаний | `library` | 6 |
| Графы знаний | `graphs` | 7 |
| Память | `memory` | 5 |

### Engineering (`engineering`)
Primary reference: `/project-os`.

| Tab | ID | Features |
|---|---|---:|
| Архитектура и проект | `architecture` | 8 |
| Наблюдаемость | `observability` | 17 |
| Надёжность и SRE | `reliability` | 3 |
| Платформа и расширения | `platform` | 4 |

### Administration (`administration`)
Primary reference: `/keys`.

| Tab | ID | Features |
|---|---|---:|
| Провайдеры и модели | `providers` | 15 |
| Использование и расходы | `usage` | 8 |
| Интеграции и плагины | `integrations` | 7 |
| Безопасность и управление | `security` | 8 |
| Настройки и данные | `settings` | 6 |

## Compatibility inventory
Redirects (preserve query):
- `/dashboard` → `/`
- `/events` → `/timeline`
- `/message-search` → `/chat`
- `/chat-export` → `/chat`
- `/debate-runtime` → `/debate?mode=runtime`
- `/topic-suggester` → `/topics`
- `/debates/live` → `/debates/arena`

Nested routes (17):
- `/debates/arena`
- `/debates/replay`
- `/debates/tournament`
- `/debates/history`
- `/debates/analysis`
- `/debates/graph`
- `/debates/topics`
- `/diagnostics/logs`
- `/diagnostics/health`
- `/diagnostics/system`
- `/diagnostics/traces`
- `/diagnostics/memory`
- `/diagnostics/aquarium`
- `/services/keys`
- `/services/groups`
- `/services/connectors`
- `/services/mcp`

Legacy direct: `/chat-admin`, `/timeline`.
Passport details: `/components/{passport.id}` (8). Dynamic plugins: `/plugin/{panelId}`, outside static inventory. Root, canonical and catch-all routes remain distinct.

## Context resolution
Nested and legacy routes need explicit context mapping; do not infer workspace from URL prefix. Passport detail identity is separate from feature and panel identity. Plugin placement remains pending. Unknown routes must not select unrelated workspaces. Preserve existing redirects, query/hash and history semantics; runtime behavior remains untested.

## Boundaries
58 techniques remain in Cognitive Lab → Technique Library. Component Registry is one catalogue entry in Engineering, not eight extra features. Ten extra panel keys are not additional canonical features. Global utilities are not a seventh workspace. No synthetic tab routes, no /search, no last-route persistence. Landing candidates are not approved. NAV-027 remains not approved.

## Verification
Document join: 281 unique IDs, zero missing, 1 path discrepancy. No source/runtime changes. No tests, typecheck, lint, build, CI or E2E run. Full per-feature matrix and route inventory are in the paired JSON.
