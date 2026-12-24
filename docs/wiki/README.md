# Wiki SuperAgents OS

[← README (рус.)](../README.md) · [English README](../README_EN.md)

> Полная документация системы: панели, агенты, дебаты, память, провайдеры, диагностика, история разработки, архитектура и руководства для разработчиков.
> Страницы автосгенерированы из корпуса Wiki (`scripts/gen-wiki-docs.mjs`). Та же документация доступна в приложении в панели «Wiki».

Всего материалов: **491** в 16 разделах.

> Разработчикам: начните с [Обзор для разработчиков](./dev-overview.md), затем [Структура](./dev-layout.md) и [Каталог компонентов](./dev-component-catalog.md).

## Разделы

| Раздел | Материалов |
| --- | --- |
| Руководство | 13 |
| Панели | 157 |
| Агенты | 2 |
| Дебаты | 3 |
| Знания и память | 5 |
| Провайдеры | 1 |
| Диагностика | 2 |
| История разработки | 28 |
| Архитектура | 3 |
| Компоненты и сервисы | 75 |
| Заметки | 5 |
| Состояние разработки | 11 |
| Разработчикам | 77 |
| Исследования и технологии | 80 |
| Аудиты проекта | 8 |
| Планы и спецификации исследований | 21 |

## Руководство (13)

- [SuperAgents OS — полное описание (промт для дебатов/ИИ)](./system-audit-prompt.md) — _verified_
- [Что такое SuperAgents OS](./what-is.md) — _documented_
- [Путь идеи: от мысли до результата](./idea-path.md) — _documented_
- [Карта сценариев: проверенные пути выполнения](./scenario-map.md) — _documented_
- [Computer & Browser Use: как управлять компьютером через агентов](./computer-browser-use.md) — _documented_
- [Возможности ОС](./capabilities.md) — _documented_
- [Как пользоваться панелями](./panels-guide.md) — _verified_
- [Режимы работы с информацией](./guide-work-modes.md) — _verified_
- [Wiki-ссылки и связи между статьями](./wikilinks.md) — _verified_
- [Единая палитра Warm Paper](./theme-warm-paper.md) — _verified_
- [Карта документации](./docs-index.md) — _verified_
- [Возможности и сценарии](./scenarios.md) — _verified_
- [Резервное копирование и восстановление](./guide-backup-restore.md) — _verified_

## Панели (157)

- [Graph Workbench](./panel-graph-workbench.md) — _verified_
- [AI Graph Builder: пользовательские knowledge-графы](./panel-ai-graph-builder.md) — _documented_
- [Deep Research](./panel-research-cockpit.md) — _verified_
- [Панель: Чат](./panel-chat.md) — _verified_
- [Панель: Обзор (Dashboard)](./panel-dashboard.md) — _verified_
- [Панель: Провайдеры и ключи](./panel-providers.md) — _verified_
- [Панель: Задачи агентов](./panel-agent-tasks.md) — _verified_
- [Панель: Настройки](./panel-settings.md) — _verified_
- [Панель: Governance и безопасность](./panel-governance.md) — _needs-check_
- [Панель: База знаний (RAG)](./panel-knowledge.md) — _verified_
- [Панель: SRE-агент](./panel-sre.md) — _verified_
- [Панель: Наблюдаемость (логи, трейсы, здоровье)](./panel-observability.md) — _verified_
- [Панель: Бюджет и затраты](./panel-budget.md) — _verified_
- [Панели: Интеграции (MCP, коннекторы, навыки, инструменты, вебхуки)](./panel-integrations.md) — _verified_
- [Панель: Аквариум агентов](./panel-aquarium.md) — _verified_
- [Панель: Задачи и пайплайны](./panel-tasks.md) — _verified_
- [Панель: Песочница сравнения моделей](./panel-playground.md) — _verified_
- [Панель: Пакетная обработка](./panel-batch.md) — _verified_
- [Панель: Потоки (workflows)](./panel-workflows.md) — _verified_
- [Панель: Карта давления](./panel-pressure.md) — _verified_
- [Панель: Конструктор агентов](./panel-builder.md) — _verified_
- [Панели: Аналитика, затраты и ключи](./panel-analytics.md) — _verified_
- [Панель: A/B-тест промптов](./panel-ab-testing.md) — _verified_
- [Панель: Роли и консорциумы](./panel-roles.md) — _verified_
- [Панель: Проекты](./panel-projects.md) — _verified_
- [Панель: Исследовательский движок](./panel-research.md) — _verified_
- [Панель: Синтез мнений](./panel-synthesis.md) — _verified_
- [Панель: Планировщик](./panel-scheduler.md) — _verified_
- [Панель: Режиссёр](./panel-director.md) — _verified_
- [Панель: Форум](./panel-forum.md) — _verified_
- [Панели: Компании и корпоративный gateway](./panel-gateway.md) — _verified_
- [Панель: Диада](./panel-dyad.md) — _verified_
- [Панель: Групповой чат](./panel-group-chat.md) — _verified_
- [Панель: Закладки](./panel-bookmarks.md) — _verified_
- [Панель: Библиотека промптов](./panel-prompt-library.md) — _verified_
- [Панель: Автономия](./panel-autonomy.md) — _verified_
- [Панели: Умная маршрутизация](./panel-routing.md) — _verified_
- [Панель: Пул ключей провайдеров](./panel-pools.md) — _verified_
- [Панель: Пользовательские метрики](./panel-custom-metrics.md) — _verified_
- [Панель: Живые дебаты](./panel-debate-live.md) — _verified_
- [Панель: Анализ дебатов](./panel-debate-analysis.md) — _verified_
- [Панель: Качество дебатов](./panel-debate-quality.md) — _verified_
- [Панель: Турнир дебатов](./panel-debate-tournament.md) — _verified_
- [Панели: История дебатов и повтор](./panel-debate-history.md) — _verified_
- [Панель: Шаблоны дебатов](./panel-debate-templates.md) — _verified_
- [Инструменты анализа дебатов](./panel-debate-toolkit.md) — _documented_
- [Панель: Флот (Fleet Console)](./panel-fleet.md) — _verified_
- [Панели: Персоны агентов](./panel-persona.md) — _verified_
- [Панель: Каналы](./panel-channels.md) — _verified_
- [Панель: Комната (Room)](./panel-room.md) — _verified_
- [Панель: Ротация ключей](./panel-rotations.md) — _verified_
- [Панели: Сессии и привязки](./panel-sessions.md) — _verified_
- [Панель: Хранилище кристаллов](./panel-crystal-vault.md) — _verified_
- [Панель: Junction-движок](./panel-junction.md) — _verified_
- [Панель: Исследовательский движок](./panel-research-engine.md) — _verified_
- [Панель: Исследования — расширенные](./panel-research-advanced.md) — _verified_
- [Панель: Отчёты исследований](./panel-research-reports.md) — _verified_
- [Панель: Исследования системы дебатов](./panel-debate-system-research.md) — _verified_
- [Панель: Генератор гипотез](./panel-hypothesis-generator.md) — _verified_
- [Панель: Лаборатория соперников (Rival Labs)](./panel-rival-labs.md) — _verified_
- [Панель: Каталог Rivals-проектов](./panel-rivals-catalog.md) — _verified_
- [Панель: Исключения (вето)](./panel-exceptions.md) — _verified_
- [Панель: Линзы](./panel-lenses.md) — _verified_
- [Панели: Линзы и кристаллы](./panel-lenses-crystals.md) — _verified_
- [Панель: Датасеты оценки](./panel-eval.md) — _verified_
- [Панель: Влияние техник](./panel-quality-impact.md) — _verified_
- [Панель: Группы ключей](./panel-groups.md) — _verified_
- [Панель: Хранители (Guardians)](./panel-guardians.md) — _verified_
- [Панель: Дворец памяти](./panel-memory-palace.md) — _verified_
- [Панель: Генератор тем](./panel-topics.md) — _verified_
- [Панель: Генератор знаний](./panel-knowledge-generator.md) — _verified_
- [Панели: Провайдерские дополнения](./panel-providers-extra.md) — _verified_
- [Панели: Вклад и сообщество](./panel-contribution.md) — _verified_
- [Панель: Бюджеты компании (gateway)](./panel-costs.md) — _verified_
- [Панель: Заметки к ключам](./panel-key-notes.md) — _verified_
- [Панели: Исследования системы дебатов](./panel-debate-research.md) — _documented_
- [Панели: Метрики-анализаторы](./panel-eval-extra.md) — _documented_
- [Панели: Планирование и миссии](./panel-planning.md) — _documented_
- [Панели: Симуляция и контрфакты](./panel-simulation.md) — _documented_
- [Панели: Теневые прогоны и стратегия](./panel-shadow.md) — _documented_
- [Панели: Агенты — маркетплейс и протокол](./panel-agents-market.md) — _documented_
- [Панели: Федеративная память и перенос](./panel-memory-extra.md) — _documented_
- [Панели: Файлы, редакторы, обучение, голос](./panel-files-editors.md) — _documented_
- [Панели: История, аудит, версии, деплой](./panel-history-audit.md) — _documented_
- [Панели: Инфраструктура и платформа](./panel-infra-meta.md) — _documented_
- [Панели: Исследование (расширенное и Gemini)](./panel-research-extra.md) — _documented_
- [Панели: Связи, происхождение, очередь](./panel-provenance-junctions.md) — _verified_
- [Панель: Wiki](./panel-wiki.md) — _verified_
- [Каталог панелей: раздел → маршрут → компонент → статья](./panels-catalog.md) — _verified_
- [Панель: Помощник проекта](./panel-assistant.md) — _verified_
- [Перекрёстный допрос](./technique-cross-examination.md) — _documented_
- [Фокусировка на дельте](./technique-delta-focusing.md) — _documented_
- [Атака уязвимостей](./technique-vulnerability-targeting.md) — _documented_
- [Якорение на согласии](./technique-agreement-anchoring.md) — _documented_
- [Граф минимакса](./technique-graph-minimax.md) — _documented_
- [Бремя доказательства](./technique-burden-of-proof.md) — _documented_
- [Проверка согласованности](./technique-consistency-check.md) — _documented_
- [Оценка достоверности](./technique-credibility-scoring.md) — _documented_
- [Каузальный граф](./technique-causal-graph.md) — _documented_
- [Критик перед публикацией](./technique-pre-publish-critic.md) — _documented_
- [Проверка фактов](./technique-fact-checking.md) — _documented_
- [Эпистемическая калибровка](./technique-epistemic-calibration.md) — _documented_
- [Сократический разворот](./technique-socratic-pivot.md) — _documented_
- [Движок уступок](./technique-concession-engine.md) — _documented_
- [Байесовские судьи](./technique-bayesian-judges.md) — _documented_
- [Семплер DPO](./technique-dpo-sampler.md) — _documented_
- [Критик](./technique-critic.md) — _documented_
- [Пивот](./technique-pivot.md) — _documented_
- [Уступка](./technique-concession.md) — _documented_
- [Триангуляция](./technique-triangulation.md) — _documented_
- [Эмпатия](./technique-empathy.md) — _documented_
- [Накал](./technique-heat.md) — _documented_
- [Страж](./technique-sentinel.md) — _documented_
- [Избыточность](./technique-redundancy.md) — _documented_
- [Повтор](./technique-replay.md) — _documented_
- [Энтимема](./technique-enthymeme.md) — _documented_
- [Многошаговость](./technique-multi-hop.md) — _documented_
- [Эксплуатация искажений](./technique-bias-exploit.md) — _documented_
- [Прерывание](./technique-interrupt.md) — _documented_
- [Фрейминг](./technique-frame.md) — _documented_
- [Риторический приём](./technique-rhetorical-device.md) — _documented_
- [Нарративная дуга](./technique-narrative-arc.md) — _documented_
- [Лестница абстракции](./technique-abstraction-ladder.md) — _documented_
- [Обмен ролями](./technique-role-reversal.md) — _documented_
- [Туман войны](./technique-fog-of-war.md) — _documented_
- [Раскрытие улик](./technique-evidence-revelation.md) — _documented_
- [Юмор](./technique-humor.md) — _documented_
- [Динамика статуса](./technique-status-dynamics.md) — _documented_
- [Подбор стиля](./technique-style-matching.md) — _documented_
- [Динамическая персона](./technique-dynamic-persona.md) — _documented_
- [Стратегист](./technique-strategist.md) — _documented_
- [Шёпот-каналы](./technique-whisper-channels.md) — _documented_
- [Альянс](./technique-alliance.md) — _documented_
- [Рынок предсказаний](./technique-prediction-market.md) — _documented_
- [RT-OM](./technique-rtom.md) — _documented_
- [Отпечаток стратегии](./technique-strategy-fingerprint.md) — _documented_
- [Предвосхищение возражений](./technique-objection-anticipation.md) — _documented_
- [Триангуляция улик](./technique-evidence-triangulation.md) — _documented_
- [Гегелевский синтез](./technique-hegelian-synthesis.md) — _documented_
- [Распространение неопределённости](./technique-uncertainty-propagation.md) — _documented_
- [Безопасная риторика](./technique-rhetoric-safety.md) — _documented_
- [Слепая оценка](./technique-blind-evaluation.md) — _documented_
- [Торг за время](./technique-bidding-time.md) — _documented_
- [Адаптивный порядок](./technique-adaptive-order.md) — _documented_
- [Исполняемые улики](./technique-executable-evidence.md) — _documented_
- [Скрытые стимулы](./technique-hidden-incentives.md) — _documented_
- [Семантическое смешение](./technique-semantic-blending.md) — _documented_
- [Совещание судей](./technique-judge-deliberation.md) — _documented_
- [Memory Center](./panel-memory-center.md) — _documented_
- [Граф навигации](./panel-nav-graph.md) — _documented_
- [Карта дефектов](./panel-defect-map.md) — _documented_
- [Вики-мозг](./panel-wiki-brain.md) — _documented_
- [Карта архитектуры](./panel-architecture-map.md) — _documented_
- [Плагины](./panel-plugins.md) — _documented_
- [Маркетплейс плагинов](./panel-plugin-marketplace.md) — _documented_
- [Model Explorer](./panel-model-explorer.md) — _documented_
- [Админка ассистента](./panel-assistant-admin.md) — _documented_

## Агенты (2)

- [Роли агентов: как настраивать и использовать](./roles-for-agents.md) — _documented_
- [Агенты: устройство и управление](./agents.md) — _documented_

## Дебаты (3)

- [Дебаты: стратегии — обзор](./debate-strategies.md) — _verified_
- [Дебаты: шпаргалка стратегий (33)](./debate-strategies-cheatsheet.md) — _verified_
- [Дебаты: режимы и механика](./debates.md) — _verified_

## Знания и память (5)

- [Record a Skill: процедурная память агента](./record-a-skill.md) — _documented_
- [Memory Center: аудит памяти системы](./memory-center-audit.md) — _verified_
- [Знания и память](./memory.md) — _verified_
- [След исполнения: журнал, раны, зомби](./execution-trail.md) — _verified_
- [Память: что есть и чего нет (аудит)](./memory-audit.md) — _verified_

## Провайдеры (1)

- [Провайдеры и маршрутизация](./providers.md) — _verified_

## Диагностика (2)

- [Диагностика и известные проблемы](./diagnostics.md) — _documented_
- [Здоровье документации](./docs-health.md) — _verified_

## История разработки (28)

- [Последние коммиты за неделю](./weekly-commits.md) — _documented_
- [Зона 1: панели провайдеров и чата](./zone-1.md) — _documented_
- [Зона 2: дебаты](./zone-2.md) — _documented_
- [Зона 3: агенты и задачи](./zone-3.md) — _documented_
- [Зона 4: память и знания](./zone-4.md) — _documented_
- [Зона 5: система и мониторинг](./zone-5.md) — _documented_
- [Зона 6: governance и политики](./zone-6.md) — _documented_
- [Зона 7: инструменты и MCP](./zone-7.md) — _documented_
- [Зона 8: роутер и маршрутизация](./zone-8.md) — _documented_
- [Зона 9: настройки](./zone-9.md) — _documented_
- [Зона 10: логи и инспекции](./zone-10.md) — _documented_
- [Зона 11: workspace и проекты](./zone-11.md) — _documented_
- [Зона 12: качество](./zone-12.md) — _documented_
- [Зона 13: коммуникации](./zone-13.md) — _documented_
- [Зона 14: коннекторы](./zone-14.md) — _documented_
- [Зона 15: исследования](./zone-15.md) — _documented_
- [Зона 16: company gateway](./zone-16.md) — _documented_
- [Зона 17: debate research](./zone-17.md) — _documented_
- [Зона 18: SRE и пулы](./zone-18.md) — _documented_
- [Зона 19: прогнозы и симуляции](./zone-19.md) — _documented_
- [Зона 20: управление дебатами](./zone-20.md) — _documented_
- [Зона 21: качество аргументов](./zone-21.md) — _documented_
- [Зона 22: смещения и доверие](./zone-22.md) — _documented_
- [Зона 23: коммуникации-2](./zone-23.md) — _documented_
- [Зона 24: знания-2](./zone-24.md) — _documented_
- [Зона 25: конструкторы](./zone-25.md) — _documented_
- [Зона 26: остатки](./zone-26.md) — _documented_
- [История разработки](./dev-history.md) — _verified_

## Архитектура (3)

- [Аудит: консолидация архитектуры](./audit-type-architecture.md) — _verified_
- [Архитектура и связи](./architecture.md) — _documented_
- [Карта системы](./dev-system-map.md) — _verified_

## Компоненты и сервисы (75)

- [Компоненты и сервисы: как читать этот раздел](./comp-overview.md) — _verified_
- [Компонент: запуск ядра (bootstrap, container, runtime)](./comp-kernel-boot.md) — _verified_
- [Компонент: DI-контейнер и lazyService](./comp-di-container.md) — _verified_
- [Компонент: шина событий (EventBus)](./comp-event-bus.md) — _verified_
- [Компонент: транзакции состояния](./comp-transactions.md) — _verified_
- [Компонент: конфигурация и настройки](./comp-config.md) — _verified_
- [Компонент: персистентность (Dexie и storage-адаптеры)](./comp-persistence.md) — _verified_
- [Компонент: шифрование at-rest (SecurityService)](./comp-security-crypto.md) — _verified_
- [Компонент: управление ключами провайдеров](./comp-key-management.md) — _verified_
- [Компонент: роутинг и провайдеры](./comp-routing.md) — _verified_
- [Компонент: бюджет, цены и расход](./comp-budget-pricing.md) — _verified_
- [Компонент: агенты, роли и навыки](./comp-agents-roles-skills.md) — _verified_
- [Компонент: инструменты, MCP и sandbox](./comp-tools-mcp.md) — _verified_
- [Компонент: политики, секреты и вебхуки](./comp-policy-security.md) — _verified_
- [Компонент: консистентность и дрейф](./comp-consistency.md) — _verified_
- [Компонент: рантайм дебатов](./comp-debate-runtime.md) — _verified_
- [Дебаты: стратегии, режимы и техники качества](./comp-debate-techniques.md) — _verified_
- [Компонент: когнитивные трассы и оркестрация топологий](./comp-cognitive-orchestration.md) — _verified_
- [Компонент: память и знания](./comp-memory.md) — _verified_
- [Компонент: чат (ChatExecutor)](./comp-chat.md) — _verified_
- [Компонент: наблюдаемость (метрики, трейсы, мониторинг)](./comp-observability.md) — _verified_
- [Компонент: советник и runtime-intelligence](./comp-advisor-runtime-intelligence.md) — _verified_
- [Компонент: журналирование событий (event sourcing)](./comp-event-sourcing.md) — _verified_
- [Компонент: тайм-тревел, снапшоты и каузальность](./comp-time-travel.md) — _verified_
- [Компонент: задачи, планирование и расписание](./comp-task-planning.md) — _verified_
- [Компонент: флот, governance и аудит](./comp-fleet-governance.md) — _verified_
- [Компонент: интеграции и интероперабельность](./comp-integrations-interop.md) — _verified_
- [Компонент: рантайм провайдеров](./comp-provider-runtime.md) — _verified_
- [Компонент: LLM-мост (адаптеры crews/council/graph/frontier)](./comp-llm-bridge.md) — _verified_
- [Компонент: слой состояния (Zustand-сторы)](./comp-state-stores.md) — _verified_
- [Компонент: сквозные сценарии](./comp-scenarios.md) — _verified_
- [Компонент: экипажи и совет](./comp-crews-councils.md) — _verified_
- [Компонент: фронтир и разнообразие агентов](./comp-frontier-diversity.md) — _documented_
- [Компонент: лаборатория вариантов (rivals)](./comp-rivals-lab.md) — _documented_
- [Компонент: генерация знаний и RAG](./comp-knowledge-rag.md) — _verified_
- [Компонент: оценка и рейтинг (eval, elo)](./comp-eval-elo.md) — _verified_
- [Компонент: персоны и строитель (persona, builder)](./comp-persona-builder.md) — _verified_
- [Компонент: вызовы (invocation) и мета-агент](./comp-invocation-meta.md) — _verified_
- [Компонент: симуляция, компьютер и parity](./comp-simulation-world.md) — _verified_
- [Компонент: синтез, форум и junction-движок](./comp-synthesis-forum.md) — _verified_
- [Компонент: хранилище, таймлайн и проекции](./comp-storage-timeline.md) — _verified_
- [Компонент: каталог инструментов, способности и политики](./comp-tool-capability.md) — _verified_
- [Компонент: графы режимов и мост событий](./comp-graph-eventbridge.md) — _documented_
- [Компонент: аргументация (debateplus)](./comp-debateplus.md) — _documented_
- [Компонент: LLM-конвейер и декораторы](./comp-llm-pipeline.md) — _verified_
- [Компонент: адаптеры провайдеров LLM](./comp-llm-adapters.md) — _verified_
- [Компонент: секреты и распределённые блокировки](./comp-secrets-locks.md) — _verified_
- [Компонент: мессенджеры и внешние интеграции (n8n, Telegram)](./comp-messaging-integrations.md) — _verified_
- [Компонент: адаптер Gemini](./comp-adapter-gemini.md) — _verified_
- [Компонент: адаптер Anthropic (Claude)](./comp-adapter-anthropic.md) — _verified_
- [Компонент: адаптер Gemini Computer Use](./comp-adapter-gemini-computer.md) — _verified_
- [Компонент: адаптер OpenAI-совместимых провайдеров (DeepSeek, Kimi, MiniMax, Qwen, Cerebras)](./comp-adapter-openai-compatible.md) — _verified_
- [Компонент: адаптер OpenRouter](./comp-adapter-openrouter.md) — _documented_
- [Компонент: адаптер Groq](./comp-adapter-groq.md) — _documented_
- [Компонент: адаптер NVIDIA NIM](./comp-adapter-nvidia-nim.md) — _documented_
- [Компонент: адаптер Cloudflare](./comp-adapter-cloudflare.md) — _documented_
- [Компонент: MockAdapter](./comp-adapter-mock.md) — _documented_
- [Компонент: декораторы устойчивости LLM](./comp-decorator-resilience.md) — _verified_
- [Компонент: декораторы экономии LLM](./comp-decorator-optimization.md) — _verified_
- [Компонент: декораторы маршрутизации LLM](./comp-decorator-routing.md) — _verified_
- [Компонент: ядро LLM-конвейера (базы, middleware, утилиты)](./comp-middleware-core.md) — _verified_
- [Компонент: утилиты сети и безопасности (kernel/utils)](./comp-util-network-security.md) — _verified_
- [Компонент: утилиты эмбеддингов и детерминированного RNG](./comp-util-embeddings-rng.md) — _documented_
- [Компонент: утилиты наблюдения за памятью](./comp-util-memory-observability.md) — _documented_
- [Компонент: утилиты анализа дебатов и оценки токенов](./comp-util-debate-analysis.md) — _documented_
- [Компонент: утилиты персиста и провайдеров](./comp-util-persistence-helpers.md) — _documented_
- [Компонент: Data Access Layer (репозитории)](./comp-dal-repositories.md) — _verified_
- [Сквозной контур: дебаты](./comp-flow-debate.md) — _verified_
- [Сквозной контур: чат](./comp-flow-chat.md) — _verified_
- [Сквозной контур: знания и RAG](./comp-flow-knowledge.md) — _verified_
- [Сквозной контур: мультиагентное исполнение](./comp-flow-multiagent.md) — _verified_
- [Сквозной контур: инструменты и песочница](./comp-flow-tools.md) — _verified_
- [Сквозной контур: computer-use](./comp-flow-computer-use.md) — _verified_
- [Сквозной контур: восстановление сессии](./comp-flow-restore.md) — _verified_
- [Сквозной контур: самодиагностика](./comp-flow-diagnostics.md) — _verified_

## Заметки (5)

- [Исследование: мультиагентные ИИ-ОС](./research-multiagent-patterns.md) — _documented_
- [Исследования ИИ-ОС: индекс](./research-os-index.md) — _documented_
- [Скачанные сайты (каталог)](./fetched-sites.md) — _documented_
- [Учебник по аудитам больших ИИ-проектов](./audit-textbook.md) — _documented_
- [Планы и направления](./roadmap-notes.md) — _needs-check_

## Состояние разработки (11)

- [Завершённые задачи](./dev-status-done.md) — _needs-check_
- [Активная разработка](./dev-status-active.md) — _needs-check_
- [Критические проблемы](./dev-status-critical.md) — _needs-check_
- [Технический долг](./dev-status-debt.md) — _needs-check_
- [Отложенные баги](./dev-status-bugs.md) — _needs-check_
- [Состояние тестирования](./dev-status-testing.md) — _verified_
- [Документация](./dev-status-docs.md) — _needs-check_
- [Заблокированные задачи](./dev-status-blocked.md) — _needs-check_
- [Roadmaps](./dev-status-roadmaps.md) — _needs-check_
- [MD и другие файлы от разработки](./dev-status-files.md) — _needs-check_
- [Отложенные работы и фичи](./deferred-works-features.md) — _needs-check_

## Разработчикам (77)

- [Аудит: запуск и выживание UI](./audit-type-bootstrap.md) — _verified_
- [Аудит: сборка и целостность репозитория](./audit-type-build.md) — _verified_
- [Аудит: ключи и секреты](./audit-type-keys.md) — _verified_
- [Аудит: системный по доменам](./audit-type-domain.md) — _verified_
- [Аудит: данные, состояние и стриминг](./audit-type-data-streaming.md) — _verified_
- [Аудит: безопасность и hardening](./audit-type-security.md) — _verified_
- [Аудит: методология и процесс](./audit-methodology.md) — _verified_
- [Аудит: класс дефектов — утечки памяти/ресурсов](./audit-defect-memory-leaks.md) — _verified_
- [Аудит: класс дефектов — безопасность/auth/песочница/CSP](./audit-defect-security.md) — _verified_
- [Аудит: класс дефектов — целостность данных и репозитории](./audit-defect-data-integrity.md) — _verified_
- [Аудит: класс дефектов — гонки/жизненный цикл/async cleanup](./audit-defect-race-lifecycle.md) — _verified_
- [Аудит: класс дефектов — типы/контракты/дрейф событий](./audit-defect-types-contracts.md) — _verified_
- [Аудит: класс дефектов — производительность/индексы/кэш](./audit-defect-performance.md) — _verified_
- [Аудит: класс дефектов — UX/корректность](./audit-defect-ux-correctness.md) — _verified_
- [Аудит: класс дефектов — сборка/деплой/конфиг](./audit-defect-build-deploy-config.md) — _verified_
- [Аудит: класс дефектов — наблюдаемость/мониторинг](./audit-defect-observability.md) — _verified_
- [Аудит: класс дефектов — общие логические ошибки](./audit-defect-logic.md) — _verified_
- [Аудит: класс дефектов — состояние и «вторые правды»](./audit-defect-state-consistency.md) — _verified_
- [Аудит: класс дефектов — нарушения контрактов](./audit-defect-contract-violations.md) — _verified_
- [Аудиты: сводный индекс](./audit-index.md) — _verified_
- [Аудиты: полный обзор](./audit-overview.md) — _verified_
- [Разработчикам: структура и ворота](./for-developers.md) — _verified_
- [Разработчикам: обзор и слои](./dev-overview.md) — _verified_
- [Разработчикам: карта каталогов](./dev-layout.md) — _verified_
- [Разработчикам: boot, DI и контейнер](./dev-boot.md) — _verified_
- [Разработчикам: шина событий](./dev-events.md) — _verified_
- [Разработчикам: сервисы и lazyService](./dev-services.md) — _verified_
- [Разработчикам: компоненты и панели](./dev-components.md) — _verified_
- [Разработчикам: маршруты и добавление панели](./dev-routing.md) — _verified_
- [Разработчикам: состояние (stores) и хуки](./dev-stores.md) — _verified_
- [Разработчикам: локализация (i18n)](./dev-i18n.md) — _verified_
- [Разработчикам: тесты](./dev-testing.md) — _verified_
- [Разработчикам: ворота качества и CI](./dev-ci.md) — _verified_
- [Разработчикам: генераторы и сгенерированные файлы](./dev-generators.md) — _verified_
- [Разработчикам: конвенции кода](./dev-conventions.md) — _verified_
- [Разработчикам: глоссарий](./dev-glossary.md) — _verified_
- [Рецепты: типовые задачи](./dev-cookbook.md) — _verified_
- [Реестр архитектурных решений (ADR)](./dev-adr.md) — _verified_
- [Память OpenCode: команды и скрипты непрерывности сессий](./dev-opencode-memory.md) — _verified_
- [AGEMS Tasks: статус реализации (M0–M5)](./dev-tasks-agems-progress.md) — _documented_
- [Assistant: статус реализации (M0–M4)](./dev-assistant-progress.md) — _documented_
- [Obsidian Vault: рабочий буфер пользователя (интеграция)](./dev-obsidian-vault.md) — _documented_
- [Autonomy Governor: автономная работа по плану](./dev-autonomy-governor.md) — _documented_
- [Computer Use: управление рабочим столом Windows (desk-mcp)](./dev-computer-use.md) — _documented_
- [MCP-инструменты OpenCode: сводный каталог](./dev-mcp-tools.md) — _documented_
- [DeepWiki: облачная техническая документация на английском](./dev-deepwiki.md) — _documented_
- [Codebase Memory MCP: граф кода для агентов](./dev-codebase-memory-mcp.md) — _verified_
- [OpenCode Sidekick: шпаргалка по командам и центр управления](./dev-opencode-sidekick.md) — _documented_
- [GitHub workflow: MCP, команды и автономия](./dev-github-workflow.md) — _documented_
- [Universal Graph: проекция событий и провенанс](./dev-universal-graph.md) — _documented_
- [Wiki-Brain: статус реализации (F0–F8)](./dev-wiki-brain-progress.md) — _documented_
- [Из документов в навыки агентов](./dev-docs-to-skills.md) — _verified_
- [Каталог компонентов OS](./dev-component-catalog.md) — _verified_
- [Инвентаризация документации](./docs-inventory.md) — _verified_
- [Стандарт документации](./docs-standard.md) — _verified_
- [Граф знаний](./dev-graph.md) — _verified_
- [Проверки и показатели](./dev-checks.md) — _verified_
- [Внешние библиотеки](./dev-libraries.md) — _verified_
- [Матрица покрытия](./coverage-matrix.md) — _verified_
- [Каталог событий шины](./dev-event-catalog.md) — _verified_
- [Карта зависимостей ядра (DI)](./dev-service-map.md) — _verified_
- [Контракты ядра](./dev-contracts.md) — _verified_
- [Каталог сторов](./dev-store-catalog.md) — _verified_
- [Каталог локализации](./dev-i18n-catalog.md) — _verified_
- [Скрипты и CLI](./dev-scripts.md) — _verified_
- [Каталог тестов](./dev-tests-catalog.md) — _verified_
- [Плагины: возможности и использование](./plugins-guide.md) — _verified_
- [Как написать свой плагин](./plugins-create.md) — _verified_
- [Архитектура тестирования](./testing-architecture.md) — _verified_
- [Каталог тестов](./testing-catalog.md) — _verified_
- [Статистика тестов](./testing-stats.md) — _documented_
- [CI/CD Architecture](./ci-architecture.md) — _verified_
- [Полный перечень проверок CI](./ci-checks-full.md) — _verified_
- [История исправлений тестов](./testing-fixes-history.md) — _documented_
- [Пробелы покрытия](./testing-gaps.md) — _needs-check_
- [Инструкция по запуску тестов](./testing-runbook.md) — _verified_
- [NVIDIA SkillEvaluator — оценка агентных скиллов](./dev-skillevaluator.md) — _documented_

## Исследования и технологии (80)

- [Google SpannerCG: граф структуры кода для AI-агентов](./research-google-spannercg.md) — _needs-check_
- [StarNet: локальная станция для команды AI-агентов](./research-starnet-agent-station.md) — _needs-check_
- [Библиотека исследований и аналитики](./research-library-index.md) — _documented_
- [Research Knowledge Map — тематическая карта исследований](./research-knowledge-map.md) — _documented_
- [Herdr: серия интеграции рантайма](./research-hub-herdr.md) — _documented_
- [KOMPL: серия анализа базы знаний](./research-hub-kompl.md) — _documented_
- [MegaMemory: серия анализа памяти](./research-hub-megamemory.md) — _documented_
- [Память, second brain и графы знаний](./research-hub-memory-systems.md) — _documented_
- [Агентные рантаймы и координация команд](./research-hub-agent-runtimes.md) — _documented_
- [Когнитивные компоненты и методы рассуждения](./research-hub-cognitive-components.md) — _documented_
- [Бизнес-системы и продуктовые исследования](./research-hub-business-systems.md) — _documented_
- [Аудиты SuperAgents OS и состояние проекта](./research-hub-project-audits.md) — _documented_
- [Навыки, инструменты и интеграционные поверхности](./research-hub-tools.md) — _documented_
- [00 — OVERVIEW: Herdr (технологическая карточка-обзор)](./research-00-overview.md) — _documented_
- [02 — CAPABILITIES MAP: herdr-core (реальные возможности)](./research-02-capabilities.md) — _documented_
- [04 — CAPABILITY MAPPING: Herdr ↔ SuperAgents OS](./research-04-capability-mapping.md) — _documented_
- [05 — INTEGRATION ANALYSIS: варианты A–E](./research-05-integration-analysis.md) — _documented_
- [100x Engineer Skill: формальная верификация, мультиагентный контроль качества и интеграция с OpenCode и SuperAgents OS](./research-100x-engineer-skill-research-for-opencode-and-superagents-os.md) — _documented_
- [12 — RISKS, LIMITATIONS, OPEN QUESTIONS](./research-12-risks-and-limitations.md) — _documented_
- [Agentdesktop как инфраструктурный чертёж для SuperAgents OS](./research-agentdesktop-superagents-os.md) — _documented_
- [AgentTeams — коллаборативная мультиагентная среда: командная координация, жизненный цикл задач и интеграция с SuperAgents OS](./research-agentteams-collaborative-multiagent-os-research-for-superagents-os.md) — _documented_
- [SuperAgents OS (ai-os-new) — Host Application Dossier](./research-ai-os-host-dossier.md) — _documented_
- [Компоненты работы с информацией в ai-os-new](./research-ai-os-new-information-components.md) — _documented_
- [AI CO-FOUNDER: MASTER BUILD PROMPT](./research-ai-cofounder-master-prompt-v2-ru.md) — _documented_
- [Archestra: оркестрация агентов, governance, runtime-инфраструктура и возможности интеграции для SuperAgents OS](./research-archestra-agent-orchestration-research-for-superagents-os.md) — _documented_
- [Archify × SuperAgents OS — глубокое техническое исследование и архитектурная интеграция](./research-archify-superagents-os.md) — _documented_
- [SuperAgents OS — Baseline Capabilities (for framework comparison)](./research-baseline-capabilities.md) — _documented_
- [BrainOutside: Git-Native Personal Memory Infrastructure для мультиагентных систем](./research-brainoutside-superagents-os.md) — _documented_
- [Deep Technical Research: Интеграция Claude Code + Obsidian + Telegram Knowledge Infrastructure в SuperAgents OS](./research-claudecode-obsidian-telegram-integration-research-1.md) — _documented_
- [Когнитивные компоненты как переиспользуемые программные примитивы для многоагентных ИИ-операционных систем](./research-cognitive-components-ru-1.md) — _documented_
- [Направление D1: «Промптинг как программирование»](./research-d1.md) — _documented_
- [Направление «Компоненты рассуждений» (Reasoning Components) — разбор исходников (d2)](./research-d2.md) — _documented_
- [Направление d3 — «Компоненты поиска» (MCTS, Beam Search, Best-of-N, итеративное уточнение, деревья поиска для LLM)](./research-d3.md) — _documented_
- [Направление «Компоненты ролей» (Role Components) — разбор исходников](./research-d4.md) — _documented_
- [NotebookLM / Gemini Notebook Automation & MCP Ecosystem Dossier](./research-ecosystem.md) — _documented_
- [Herdr Integration Experiments — Log](./research-experiment-log.md) — _documented_
- [Deep Research: Freebuff / Codebuff — мультиагентная архитектура для SuperAgents OS](./research-freebuff-codebuff-research-superagents-os.md) — _documented_
- [Deep Technical Research: GBrain — Shared Long-Term Memory Infrastructure для SuperAgents OS](./research-gbrain-shared-memory-infrastructure-research.md) — _documented_
- [Graphify как общая инфраструктура графа знаний для SuperAgents OS и OpenCode](./research-graphify-for-superagents-os-and-opencode-research.md) — _documented_
- [KOMPL — Executive Summary](./research-kompl-executive-summary.md) — _documented_
- [KOMPL — Feature Matrix: Kompl vs существующий Wiki-Brain SuperAgents OS](./research-kompl-feature-matrix.md) — _documented_
- [KOMPL — Knowledge Graph Analysis](./research-kompl-knowledge-graph-analysis.md) — _documented_
- [KOMPL — MCP & Agent Analysis](./research-kompl-mcp-agent-analysis.md) — _documented_
- [KOMPL — Technical Facts](./research-kompl-technical-facts.md) — _documented_
- [Matt Pocock Skills — Agentic Engineering System: глубокое техническое исследование](./research-matt-pocock-skills-research.md) — _documented_
- [«AI Second Brain» Мэтта Вулфа: архитектура и переносимые идеи для SuperAgents OS](./research-matt-wolfe-second-brain-superagents-os.md) — _documented_
- [MegaMemory — Сравнение с SuperAgents OS](./research-megamemory-comparison.md) — _documented_
- [MegaMemory — Executive Summary](./research-megamemory-executive-summary.md) — _documented_
- [MegaMemory — Knowledge Graph & Merge Engine](./research-megamemory-graph-and-merge.md) — _documented_
- [MegaMemory — MCP & Agent Interoperability](./research-megamemory-mcp-analysis.md) — _documented_
- [MegaMemory — Memory Model](./research-megamemory-memory-model.md) — _documented_
- [MegaMemory — Technical Facts](./research-megamemory-technical-facts.md) — _documented_
- [NotebookLM MCP как внешний исследовательский движок для SuperAgents OS](./research-notebooklm-mcp-superagents-os.md) — _documented_
- [Obsidian × SuperAgents OS — Архитектурное исследование интеграции](./research-obsidian-superagents-integration-research.md) — _documented_
- [Open Notebook как компонент инфраструктуры знаний для SuperAgents OS](./research-opennotebook-superagents-os.md) — _documented_
- [Deep Technical Research: Orca — Parallel Coding Agents, Workspaces и Git Worktrees → интеграция в SuperAgents OS](./research-orca-parallel-agents-worktrees-integration-research.md) — _documented_
- [References (все проверены 2026-12-05)](./research-references.md) — _documented_
- [Code-Forensics Dossier: jacob-bd/gemini-notebook-mcp-cli](./research-repo-jacob-bd.md) — _documented_
- [Code-Forensics Dossier: Rafaspaziani/notebooklm-mcp](./research-repo-rafaspaziani.md) — _documented_
- [Code-Forensics Dossier: CharlieCardenasToledo/gemini-notebook-mcp](./research-repo-toledo.md) — _documented_
- [CrossMem и AntiGravity Features: глубокое техническое исследование и архитектура универсальной кросс-агентной памяти](./research-report-crossmem-memory-ru.md) — _documented_
- [Открытая агентная маркетинговая ОС: глубокое техническое исследование семи GitHub-проектов и архитектура интеграции на SuperAgents OS](./research-report-marketing-os-ru.md) — _documented_
- [Perplexity Multiplayer Teammates и Multiagent Effort: архитектурное исследование и проекция на SuperAgents OS](./research-report-perplexity-teammates-ru.md) — _documented_
- [Pydantic AI v2.79.0: агентные возможности, управление инструментами, durable execution и мультиагентная архитектура](./research-report-pydantic-ai-2-79-ru.md) — _documented_
- [Group A — AutoGen / CAMEL / AgentScope](./research-research-group-a.md) — _documented_
- [Group B — CrewAI / MetaGPT / ChatDev](./research-research-group-b.md) — _documented_
- [Group C — LangGraph / OpenAI Swarm / Agency Swarm](./research-research-group-c.md) — _documented_
- [Group D — Swarms / Magentic-One / AgentVerse](./research-research-group-d.md) — _documented_
- [Group E — Generative Agents / SWE-agent / OWL](./research-research-group-e.md) — _documented_
- [Second Brain Research Dashboard — глубокий технический анализ и потенциал интеграции с SuperAgents OS](./research-second-brain-research-dashboard.md) — _documented_
- [Second Brain Starter — глубокий технический анализ и потенциал интеграции с SuperAgents OS](./research-second-brain-starter.md) — _documented_
- [Self-Evolving Multi-Agent Ecosystems и Recursive Intelligence: исследование для SuperAgents OS](./research-self-evolving-multi-agent-ecosystems-research.md) — _documented_
- [Семь GitHub-проектов для агентной инженерии — архитектура, реюз и интеграция в SuperAgents OS](./research-seven-agentic-projects-research-ru.md) — _documented_
- [Совместные библиотеки навыков, загрузка по требованию и динамическое обнаружение возможностей агентов](./research-shared-skill-libraries.md) — _documented_
- [Strata — локальная ИИ-инфраструктура, движок инференса и агентный рантайм](./research-strata-local-inference-research-ru.md) — _documented_
- [SubQ Savant 1.4 для мультиагентных систем и SuperAgents OS](./research-subq-savant-1-4-superagents-os.md) — _documented_
- [SuperAgents OS as a SaaS Product — Technical & Commercial Feasibility Research Brief](./research-superagents-os-saas-feasibility-report-en.md) — _documented_
- [SuperAgents OS как SaaS-продукт — технико-коммерческое исследование](./research-superagents-os-saas-feasibility-report-ru.md) — _documented_
- [Herdr — Technology Graph Card](./research-technology-graph-card.md) — _documented_
- [Теория ограничений Голдратта как когнитивный фреймворк для мультиагентных AI-систем](./research-toc-superagents-os.md) — _documented_

## Аудиты проекта (8)

- [01 — SOURCE AUDIT: Herdr (herdr-core + herdr-app)](./research-01-source-audit.md) — _documented_
- [03 — SUPERAGENTS OS AUDIT (ai-os-new v4.5.0, commit 1e96f3d, 2026-11-25)](./research-03-superagents-os-audit.md) — _documented_
- [SuperAgents OS — Отчёт о готовности проекта и актуальности Wiki](./research-ai-os-new-readiness-report.md) — _documented_
- [Re-audit ai-os-new — 2026-11-24](./research-ai-os-new-reaudit-2026-11-24.md) — _documented_
- [UX/usability-аудит компонентов ai-os-new](./research-ai-os-new-ux-audit.md) — _documented_
- [Отчёт о готовности проекта SuperAgents OS (`ai-os-new`)](./research-ai-os-new-readiness-report-2.md) — _documented_
- [SuperAgents OS (ai-os-new): аудит и карта пробелов до полноценной мультиагентной системы](./research-gap-analysis-superagents-os.md) — _documented_
- [OpenReach: Deep Technical Audit — адаптация для этичного education lead generation](./research-openreach-audit-ru-1.md) — _documented_

## Планы и спецификации исследований (21)

- [06 — TARGET ARCHITECTURE (предлагаемая)](./research-06-target-architecture.md) — _documented_
- [07 — SPEC: интеграция SuperAgents OS ↔ herdr-core](./research-07-spec.md) — _documented_
- [08 — IMPLEMENTATION ROADMAP (этапы независимы, каждый проверяем)](./research-08-implementation-roadmap.md) — _documented_
- [09 — FILE CHANGE PLAN (предполагаемые изменения SuperAgents OS)](./research-09-file-change-plan.md) — _documented_
- [10 — TEST PLAN](./research-10-test-plan.md) — _documented_
- [11 — ACCEPTANCE CRITERIA](./research-11-acceptance-criteria.md) — _documented_
- [13 — IMPLEMENTATION HANDOFF (пакет для Coding Agent)](./research-13-implementation-handoff.md) — _documented_
- [Deep Technical Research: Archify — Architecture Intelligence Layer для SuperAgents OS](./research-archify-architecture-intelligence-research.md) — _documented_
- [Diagrams (Mermaid)](./research-architecture.md) — _documented_
- [KOMPL — Architecture Analysis](./research-kompl-architecture-analysis.md) — _documented_
- [KOMPL — Integration Roadmap для SuperAgents OS](./research-kompl-integration-roadmap.md) — _documented_
- [MegaMemory — Architecture Analysis](./research-megamemory-architecture-analysis.md) — _documented_
- [MegaMemory — Integration Roadmap для SuperAgents OS](./research-megamemory-integration-roadmap.md) — _documented_
- [SuperAgents OS — Роадмап развития: декабрь 2026 — май 2027](./research-superagents-os-roadmap.md) — _documented_
- [Topic Graph: дорожная карта развития](./research-topicgraph-roadmap.md) — _documented_
- [Stochastic Exclusion Search — исходное ТЗ](./component-spec-ses.md) — _documented_
- [Role Stochastic Search — исходное ТЗ](./component-spec-role-stochastic-search.md) — _documented_
- [Concept Blending — исходные документы](./component-spec-concept-blending.md) — _documented_
- [Knowledge Gap Discovery + Enriched Knowledge — общий пакет ТЗ](./component-spec-kgd-ek.md) — _documented_
- [Topic Research System — исходный пакет исследований](./component-spec-topic-research-system.md) — _documented_
- [Agent Presence System — исходное исследование](./component-spec-agent-presence.md) — _documented_
