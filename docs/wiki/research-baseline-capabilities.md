<!-- АВТОСГЕНЕРАЦИЯ: файл создан scripts/gen-wiki-docs.mjs из корпуса Wiki (src/components/WikiPanel). Не редактировать вручную. -->

# SuperAgents OS — Baseline Capabilities (for framework comparison)

> Раздел: **Исследования и технологии** · Статус: documented · Теги: исследования, project-audit, superagents-os

Источники: `docs/research/sources/baseline_capabilities.md`

# SuperAgents OS — Baseline Capabilities (for framework comparison)

> Эталонная карта того, что УЖЕ есть в `egilyad/ai-os-new`.
> Researcher-агенты сверяются с этой картой и предлагают ТОЛЬКО то, чего в ней нет.
> Источник: README, AGENTS.md, структура репозитория (v4.5.0).

## 1. Architecture & Runtime
- **Local-first браузерное приложение**: все данные в IndexedDB (Dexie.js), без сервера.
- **Event-driven**: типизированный EventBus развязывает панели/сервисы; **581 тип событий** в реестре.
- **DI-контейнер**: **849 сервисов, 330 контрактов**.
- **Web Workers**: отдельные воркеры для памяти и для песочницы кода.
- **Multi-strategy routing**: UCB1-bandit, broadcast, race, cost-optimized, single.
- **Plugin LLM-провайдеры**: Gemini, OpenRouter, Groq, NVIDIA, OpenAI-compatible, custom; ключи в IndexedDB; streaming, health-check, model detection.
- **Валидация**: Zod 4.x.
- **Стек**: TypeScript 6, React 19, Vite 8, React Flow 12 (@xyflow/react), Orama (BM25) + Transformers.js, Mermaid 12, Vitest.

## 2. Agent Model
- Personas, roles, topologies, tasks.
- **Consortia** (команды агентов).
- Режимы исполнения: single, broadcast, race, side-by-side provider comparison.
- **Supervisor** с логированием command-step trace.
- Визуальный конструктор когнитивных конвейеров (React Flow) с деплоем.

## 3. Memory & RAG
- Гибридный поиск BM25 + semantic (Orama + Transformers.js embeddings).
- RAG-дебаты с персистентностью чанков.
- Выделенный memory web worker.

## 4. Debates
- 3 позиции дебатов.
- 33 встроенные стратегии дебатов.
- 75 техник качества.

## 5. Diagnostics & Observability
- Telemetry dashboard.
- Traces, timeline, audits.
- **Time machine** (история конфигов).
- Health monitoring провайдеров.
- Execution trace команд supervisor'а.

## 6. UI
- **846 UI-панелей**.
- Mermaid-диаграммы.

## 7. Dev Workflow
- Интеграция с Obsidian vault (read-only reference, черновики в `inbox/`, session saving).
- Команды: `/context`, `/checkpoint`, `/vault`, `/vault-draft`, `/vault-saving`.
- Session tracking в `docs/sessions/`.
- Autonomous development workflow (coding-agents-levels).

## 8. Под вопросом (надо сверить с кодом — НЕ предлагать без проверки)
- Code execution sandbox (web worker есть, но полная ли tool-use петля?).
- Long-horizon planning loops с явным plan→act→reflect.
- Inter-agent message protocol (A2A / MCP).
- Внешние tool/MCP интеграции.
- Evaluation harness / benchmarks.
- Persistent cross-session agent goals.

## Группы фреймворков для исследования

| Группа | Фреймворки | Репозитории |
|---|---|---|
| A — Conversational / role-play | AutoGen, CAMEL, AgentScope | microsoft/autogen, camel-ai/camel, modelscope/agentscope |
| B — Role-based software teams | CrewAI, MetaGPT, ChatDev | crewAIInc/crewAI, geekan/MetaGPT, OpenBMB/ChatDev |
| C — Graph / lightweight swarm | LangGraph, OpenAI Swarm, Agency Swarm | langchain-ai/langgraph, openai/swarm, VRSEN/agency-swarm |
| D — Swarm / general-purpose | Swarms, Magentic-One, AgentVerse | kyegomez/swarms, microsoft/autogen (magentic-one), MetaAgents-Group/AgentVerse |
| E — Specialized / simulation | Generative Agents, SWE-agent, OWL | joonspk-research/generative_agents, princeton-nlp/SWE-agent, camel-ai/owl |

---

## Связанные материалы

- [Аудиты SuperAgents OS и состояние проекта](./research-hub-project-audits.md)
- [Research Knowledge Map — тематическая карта исследований](./research-knowledge-map.md)

[← Все материалы](./README.md)
