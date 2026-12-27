# Meta AI WhatsApp — Windows и PC Cognitive OS research map

**Период источника:** 2026-07-03 — 2026-12-27  
**Статус:** историческая карта исследовательских направлений; ссылки и заявления требуют проверки.

## 1. Что обсуждалось

Переписка начиналась с архитектуры мультиагентной системы дебатов на TypeScript, а к декабрю охватывала более широкую Cognitive OS: оркестрацию агентов, память, качество решений, инструменты, компьютерное управление и связь с Android.

В июле пользователь описывал дебаты как способ получать проверяемые решения сложных практических задач, а не просто состязание моделей. Отдельно подчёркивалась необходимость отличать реальные аргументы от поверхностного согласия, проверять качество дебатов тестами и оценивать полезность результата на реальных задачах.

В августе обсуждались:
- 77 паттернов качества как отдельная система, которую нужно реализовывать по одному, с контрактами и тестами;
- диспетчерская для вызова агентов и распределения задач;
- форумы агентов и cognitive live stream;
- вооружение агентов специализированными инструментами и навыками;
- связь профилей, ролей, tools, skills и Agent Factory;
- безопасное подключение локальных папок с навыками/инструментами;
- computer-use: терминал, файловая система и управление IDE/рабочим столом;
- внешняя Markdown-память и Obsidian как исследовательская идея.

В декабре фокус расширился на самостоятельные AI OS, desktop-агентов, browser/computer-use и модели оркестрации.

## 2. Направление: Cognitive OS и AI OS

Ниже проекты, которые Meta AI включал в подборки. Это не сравнительный рейтинг и не подтверждение их зрелости.

- [MuntazarAI/jarvis-os](https://github.com/MuntazarAI/jarvis-os) — заявленная local-first OS-архитектура с циклом observe/remember/understand/reason/plan/act/verify/reflect.
- [unimaginative-artist/SOMA](https://github.com/unimaginative-artist/SOMA) — когнитивная OS-концепция с модулями, памятью и агентами.
- [aegntic/cognitive-os](https://github.com/aegntic/cognitive-os)
- [agiresearch/AIOS](https://github.com/agiresearch/AIOS)
- [modimihir07/agentic-os](https://github.com/modimihir07/agentic-os)
- [qualixar/qualixar-os](https://github.com/qualixar/qualixar-os)
- [TheSmokeDev/taskchad-os](https://github.com/TheSmokeDev/taskchad-os)
- [pingdotgg/t3os](https://github.com/pingdotgg/t3os)
- [openclaw/openclaw](https://github.com/openclaw/openclaw)
- [NousResearch/hermes-agent](https://github.com/NousResearch/hermes-agent)

## 3. Windows и управление компьютером

- [CursorTouch/Windows-MCP](https://github.com/CursorTouch/Windows-MCP)
- [Jeomon/Windows-Use](https://github.com/Jeomon/Windows-Use)
- [Sakura-0311/open-computeruse](https://github.com/Sakura-0311/open-computeruse)
- [zavora-ai/computer-use-mcp](https://github.com/zavora-ai/computer-use-mcp)
- [AliSharjeell/agent-gui-terminal](https://github.com/AliSharjeell/agent-gui-terminal)
- [trycua/cua](https://github.com/trycua/cua)
- [simular-ai/Agent-S](https://github.com/simular-ai/Agent-S)
- [browser-use/browser-use](https://github.com/browser-use/browser-use)
- [vercel-labs/agent-browser](https://github.com/vercel-labs/agent-browser)
- [warm3snow/litebuddy](https://github.com/warm3snow/litebuddy)
- [OnlyTerp/TerpPilot](https://github.com/OnlyTerp/TerpPilot)
- [fursonek/wingmode](https://github.com/fursonek/wingmode)
- [Kryzern/Nyx](https://github.com/Kryzern/Nyx)

## 4. Архитектурные идеи из обсуждения

### Оркестрация
- Supervisor / orchestrator-worker: один координатор декомпозирует задачу и собирает результаты.
- Hierarchical: несколько уровней супервизоров для больших команд.
- Swarm / handoff: передача управления между специализированными агентами.
- Debate / council: независимые позиции, критика и отдельная оценка.
- Blackboard: общая асинхронная доска задач/результатов.
- Pipeline: Research → Analyze → Write → Review.

Это набор паттернов для сравнения, а не рекомендация внедрить их все. Для SuperAgents OS важнее измерять границы ответственности, доказательства, воспроизводимость и стоимость каждого режима.

### Computer-use boundary
Обсуждались терминал, файловая система, браузер и GUI как разные capability-поверхности. Не следует сводить их к одному универсальному shell-доступу. Нужны отдельные разрешения, явное подтверждение рискованных действий, ограничение каталогов/команд, аудит и возможность takeover.

### Agent capability composition
В августовском обсуждении Meta AI предложил связать:
1. Agent Profiles — идентичность, роль и специализации.
2. Tool Registry — исполняемые инструменты.
3. Skill Registry — воспроизводимые методики.
4. Agent Factory — сборка агента по профилю и разрешённым возможностям.

Пользователь отдельно уточнил, что инструменты и навыки уже существуют, но проблема была в их фактическом связывании с агентами. Поэтому это историческая архитектурная гипотеза для сверки с текущим кодом, а не готовая спецификация.

## 5. Сверка с текущим SuperAgents OS

Не переносить исторические описания Meta AI как текущий статус реализации. Любое совпадение с существующими компонентами нужно подтверждать аудитом исходников. Особенно это относится к количеству панелей, паттернов, агентов, сервисов и заявленным возможностям проектов из подборок.

## 6. Связанные материалы

- [Полный каталог GitHub-ссылок из переписки](./Meta_AI_WhatsApp_Complete_Source_Index_2026-12-27.md)
- [Память и самоэволюция: первая партия](./Memory_Projects_First_Pass_2026-12-27.md)
- [Self-evolving projects: первичная проверка](./Self_Evolving_Projects_First_Pass_2026-12-27.md)
- [ACE source audit](./ACE_Source_Audit_2026-12-27.md)
- [Memory Evidence Contract](./Memory_Evidence_Contract_2026-12-27.md)
