<div align="center">

# 🧠 SuperAgents OS

### Операционная система для распределённого интеллекта

**Дебаты моделей, команды агентов, память и когнитивные конвейеры — локально в браузере, без сервера. Все данные остаются на вашей машине.**

[![TypeScript](https://img.shields.io/badge/TypeScript-6.0-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev)
[![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)](https://vitejs.dev)
[![CI](https://github.com/egilyad/ai-os-new/actions/workflows/ci.yml/badge.svg)](https://github.com/egilyad/ai-os-new/actions/workflows/ci.yml)
[![GitHub stars](https://img.shields.io/github/stars/egilyad/ai-os-new?style=flat&logo=github)](https://github.com/egilyad/ai-os-new/stargazers)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)
[![Version](https://img.shields.io/badge/version-4.5.0-blue)](CHANGELOG.md)

**Русский** · [English](./README_EN.md)

[🌐 Сайт](https://egilyad.github.io/ai-os-new/website/) · [🖥️ Demo админка](https://egilyad.github.io/ai-os-new/demo.html) · [🧭 Dev Hub](https://egilyad.github.io/ai-os-new/website/dev-hub/) · [🎬 Фильм](https://youtu.be/qyVvJ7oiVHc) · [📚 Вики](./docs/wiki/README.md) · [⚡ Быстрый старт](#-быстрый-старт) · [🏗 Архитектура](#-архитектура) · [🤝 Contributing](#-contributing) · [📖 Цитирование](#-цитирование)

</div>

> ⭐ **Если SuperAgents OS вам интересен — поставьте звезду репозиторию.** Это помогает проекту развиваться и находить новых участников.

<details>
<summary><b>📑 Оглавление</b></summary>

- [Принципы дизайна](#-принципы-дизайна)
- [Почему SuperAgents OS](#-почему-superagents-os)
- [Что можно построить](#-что-можно-построить)
- [Возможности](#-возможности)
- [Быстрый старт](#-быстрый-старт)
- [Провайдеры](#-провайдеры)
- [Архитектура](#-архитектура)
- [Технологический стек](#-технологический-стек)
- [Документация и вики](#-документация-и-вики)
- [Безопасность — честно](#-безопасность--честно)
- [Contributing](#-contributing)
- [Цитирование](#-цитирование)
- [Лицензия](#-лицензия)

</details>

---

## 🎨 Принципы дизайна

- 🔒 **Local-first** — сервера системы нет: всё работает в браузере, данные и ключи хранятся в IndexedDB на вашей машине. Запросы уходят только выбранным LLM-провайдерам напрямую.
- ⚡ **Event-driven** — всё общение через типизированный EventBus: панели и сервисы развязаны, ядро не импортирует UI, сервисы зависят от контрактов, а не друг от друга.
- 🗣 **Debate-driven** — модели не просто отвечают, а спорят и проверяют друг друга: факт-чек, гейт повторов, триангуляция источников в каждом раунде.
- 🔭 **Observable** — каждое действие агентов видно: след исполнения, трейсы, бюджеты, health-панели и time machine.

## 💡 Почему SuperAgents OS

Обычный чат-бот — это один диалог с одной моделью в чужом облаке: один ответ, никакой проверки, память до конца сессии. SuperAgents OS — операционная система: несколько провайдеров, команды агентов с ролями, дебаты, память и полная наблюдаемость в одном локальном приложении.

| | 💬 Чат-бот | 🧠 SuperAgents OS |
|---|---|---|
| Модели | одна | Gemini, OpenRouter, Groq, NVIDIA, Anthropic, OpenAI-совместимые и кастомные |
| Проверка ответа | нет | дебаты pro/con/neutral, факт-чек и триангуляция источников |
| Память | до конца чата | гибридная BM25 + семантика, RAG прошлых дебатов, переживает перезагрузки |
| Маршрутизация | фиксированная модель | UCB1-бандит, race, broadcast, cost-optimized, бюджеты |
| Наблюдаемость | чёрный ящик | след исполнения, трейсы, DLQ, time machine |
| Данные | облако провайдера | локально, IndexedDB, без сервера системы |

## 🚀 Что можно построить

1. **🔬 Исследовательскую арену** — сталкивайте модели в дебатах по спорному вопросу: 33 стратегии в каталоге, 75 техник качества, живой веб-поиск каждый раунд с цитируемыми источниками.
2. **👥 Команду агентов** — 15 встроенных агентов плюс свои персоны с ролями, политиками и топологиями: экипажи, советы, консорциумы.
3. **🧩 Когнитивный конвейер** — визуальный конструктор на React Flow: узлы, параллельные ветки, деплой топологий в один клик.
4. **📊 Сравнение провайдеров** — race и broadcast режимы, side-by-side ответы, бюджеты и аналитика стоимости по каждому вызову.

## ✨ Возможности

| Область | Что внутри |
|---|---|
| 🗣 **Дебаты** | 3 позиции (pro/con/neutral), 33 стратегии и 75 техник в каталоге*, факт-чек, гейт повторов, триангуляция, human-in-the-loop, метрики качества |
| 👥 **Агенты** | 15 встроенных + свои персоны, роли, политики, топологии, экипажи и советы, режимы доступа |
| 🧠 **Память и RAG** | 7 типов памяти, BM25 (Orama) + семантика (Transformers.js), RRF-слияние, дебатный RAG |
| 🔀 **Роутинг** | UCB1, race, broadcast, fallback-цепочки, circuit breaker, пулы ключей, бюджеты |
| 🧩 **Конструктор** | визуальные когнитивные пайплайны на React Flow с деплоем |
| 🛠 **Инструменты и MCP** | 10 дефолтных инструментов, MCP-клиент и встроенный MCP-сервер памяти, computer-use контур с human-approve |
| 🔭 **Наблюдаемость** | след исполнения, трейсы, timeline, health, DLQ, аудиты, time machine |
| 📚 **Документация** | вики из 482 статей внутри приложения и markdown-зеркало в репозитории, CI проверяет синхронность |

> \* Честно: бо́льшая часть из 33 стратегий — декларативный каталог. Исполняемое ядро сегодня: 3 формата (socratic, argument_tree, constrained) и 5 топологий (roundtable, linear, judge, tree-of-thought, red-blue). Подробности — в [вики о дебатах](./docs/wiki/debates.md).

## ⚡ Быстрый старт

**Требуется:** Node.js ≥ 22, npm ≥ 9, современный браузер.

```bash
git clone https://github.com/egilyad/ai-os-new
cd ai-os-new
npm install

# dev-сервер + прокси + typecheck вместе
npm run dev:shared
```

Откройте `http://localhost:5173`. Либо по отдельности: `npm run dev` и во втором терминале `npm run proxy`.

**Первые шаги:**

1. Добавьте ключ провайдера — **Провайдеры → Установленные → Добавить ключ** (начните с OpenRouter).
2. Дождитесь зелёного health-статуса — проверка соединения проходит автоматически.
3. Откройте **Чат** и отправьте сообщение.
4. Заведите агентов в **Ролях**, затем зарегистрируйте способности.
5. Постройте конвейер в **Конструкторе** и разверните его.

## 🔌 Провайдеры

| Провайдер | Стриминг | Health-check | Обнаружение моделей |
|---|---|---|---|
| **Gemini** | ✅ native SSE | ✅ | ✅ |
| **OpenRouter** | ✅ | ✅ | ✅ |
| **Groq** | ✅ | ✅ | частично |
| **NVIDIA NIM** | ✅ | ✅ | ✅ |
| **Anthropic** | ✅ SSE + vision + computer-use | ✅ | — |
| **OpenAI-совместимые** | ✅ | ✅ | частично |
| **Cloudflare / Cerebras / Azure** | ✅ | ✅ | частично |
| **Кастомные** | зависит | зависит | — |

Каждый вызов проходит цепочку декораторов: `логирование → кэш → cost → очередь → circuit breaker → retry → rate-limit → адаптер`.

## 🏗 Архитектура

Три слоя, как в настоящей ОС: **панели** — рабочий стол, **ядро** — шина событий, DI-контейнер и контракты, **инфраструктура** — адаптеры провайдеров, воркеры и IndexedDB. Внутри — сотни сервисов и панелей.

```mermaid
flowchart TD
    User["👤 Пользователь"] --> UI["🖥 Панели (React UI)"]
    UI --> Bus["⚡ EventBus (типизированные события)"]
    Bus --> Svc["🧩 Сервисы ядра (DI + контракты)"]
    Svc --> LLM["🔌 LLM-провайдеры"]
    Svc --> Tools["🛠 Инструменты и MCP"]
    Svc --> DB["💾 IndexedDB (Dexie)"]
    Svc --> Mem["🧠 Память: BM25 + семантика"]
```

```
src/
├── kernel/          # ядро: DI, контракты, сервисы, события, состояние
├── components/      # панели UI по секциям навигации
├── llm/             # адаптеры провайдеров + декораторы
├── stores/          # состояние UI
├── i18n/            # локализация (en, ru)
└── routes.tsx       # маршруты по секциям

docs/wiki/           # markdown-зеркало вики (482 статьи)
```

Детальнее: [архитектура](./docs/wiki/architecture.md), [структура проекта](./docs/wiki/dev-layout.md), [System Manifest](./docs/SYSTEM_MANIFEST.md).

## 🧰 Технологический стек

| Категория | Технология |
|---|---|
| Язык | TypeScript 6.x |
| UI | React 19.x |
| Сборка | Vite 8.x |
| База | Dexie.js (IndexedDB) |
| Состояние | React hooks + типизированный EventBus |
| Workflows | React Flow (@xyflow/react 12.x) |
| Поиск | Orama (BM25) + Transformers.js |
| Воркеры | Web Workers (memory, sandbox) |
| Валидация | Zod 4.x |
| Диаграммы | Mermaid 12.x |
| Тесты | Vitest + React Testing Library |

**Основные скрипты:** `npm run dev:shared` (всё вместе), `npm run build`, `npm run test`, `npm run lint`, `npm run typecheck`, `npm run gen:wiki-docs`, `npm run docs:health`. Полный список — в [английском README](./README_EN.md#scripts) и [вики](./docs/wiki/dev-scripts.md).

## 📚 Документация и вики

Полная документация — [docs/wiki](./docs/wiki/README.md): тот же материал, что в панели Wiki приложения, но читается прямо на GitHub. Также: [🌐 сайт проекта](https://egilyad.github.io/ai-os-new/website/), [🎬 промо-фильм](https://youtu.be/qyVvJ7oiVHc), [Google Sites](https://sites.google.com/view/superagents-os), [DeepWiki (EN)](https://deepwiki.com/egilyad/ai-os-new).

### Основное

| Материал | О чём |
|---|---|
| [Что такое SuperAgents OS](./docs/wiki/what-is.md) | Философия, отличия от чат-бота |
| [Возможности ОС](./docs/wiki/capabilities.md) | Обзор функций |
| [Архитектура](./docs/wiki/architecture.md) | Слои, паттерны, поток данных |
| [Путь идеи](./docs/wiki/idea-path.md) | Как провести идею через всю систему |
| [Как пользоваться панелями](./docs/wiki/panels-guide.md) | Навигация и типовой сценарий |
| [След исполнения](./docs/wiki/execution-trail.md) | Наблюдаемость шагов агентов |

### Домены

| Материал | О чём |
|---|---|
| [Дебаты](./docs/wiki/debates.md) | Форматы, стратегии, метрики качества |
| [Агенты](./docs/wiki/agents.md) | Роли, персоны, топологии, консорциумы |
| [Память](./docs/wiki/memory.md) | BM25 + семантика, RAG дебатов |
| [Провайдеры](./docs/wiki/providers.md) | Ключи, роутер, health, бюджеты |
| [Диагностика](./docs/wiki/diagnostics.md) | Логи, трейсы, здоровье, аудиты |

### Разработчикам

[Обзор](./docs/wiki/dev-overview.md) · [Структура](./docs/wiki/dev-layout.md) · [Boot и DI](./docs/wiki/dev-boot.md) · [События](./docs/wiki/dev-events.md) · [Сервисы](./docs/wiki/dev-services.md) · [Компоненты](./docs/wiki/dev-components.md) · [Маршруты](./docs/wiki/dev-routing.md) · [Сторы](./docs/wiki/dev-stores.md) · [i18n](./docs/wiki/dev-i18n.md) · [Тесты](./docs/wiki/dev-testing.md) · [CI](./docs/wiki/dev-ci.md) · [Генераторы](./docs/wiki/dev-generators.md) · [Конвенции](./docs/wiki/dev-conventions.md) · [Глоссарий](./docs/wiki/dev-glossary.md) · [Рецепты](./docs/wiki/dev-cookbook.md)



**Component Registry — исходные спецификации:** [Agent Presence](./docs/wiki/component-spec-agent-presence.md) · [Concept Blending](./docs/wiki/component-spec-concept-blending.md) · [KGD + EK](./docs/wiki/component-spec-kgd-ek.md) · [Role Stochastic Search](./docs/wiki/component-spec-role-stochastic-search.md) · [Stochastic Exclusion Search](./docs/wiki/component-spec-ses.md) · [Topic Research System](./docs/wiki/component-spec-topic-research-system.md)

Глубокие статьи о подсистемах, гайды по каждой панели, история разработки и авто-каталоги — в [индексе вики](./docs/wiki/README.md). Машиночитаемые индексы: [manifest.json](./docs/manifest.json), [graph.json](./docs/graph.json), [inventory.json](./docs/inventory.json). Зеркало вики генерируется скриптом `npm run gen:wiki-docs`; CI проверяет, что оно не устарело.

## 🔐 Безопасность — честно

- До создания passphrase-vault API-ключи хранятся в IndexedDB **в открытом виде** — их может прочитать любой код в этом профиле браузера. После создания vault ключи шифруются at-rest (PBKDF2 + AES-GCM, fail-closed). Для постоянной работы **создайте vault**.
- Инструмент однопользовательский и одномашинный (как ключи в `.env`): RBAC нет, **не используйте на общих машинах**.
- Sandbox-исполнение кода включено только в DEV или при `VITE_SANDBOX_ENABLED=true`; computer-use действия требуют human-approve по политике.
- Траты на LLM-провайдеров — на пользователе: следите за бюджетами в панели провайдеров.

## 🤝 Contributing

1. Форк и ветка (`git checkout -b feat/your-feature`).
2. Следуйте стилю и паттернам кода, добавляйте тесты.
3. `npx tsc -b --noEmit` без ошибок, `npm run lint` чисто.
4. Откройте Pull Request.

Руководства: [конвенции](./docs/wiki/dev-conventions.md), [рецепты](./docs/wiki/dev-cookbook.md), [AGENTS.md](./AGENTS.md).

## 📖 Цитирование

Если вы используете SuperAgents OS в исследовании или проекте, пожалуйста, сошлитесь:

```bibtex
@software{superagents_os_2026,
  title  = {SuperAgents OS: A Browser-Based Cognitive Operating System for Distributed Intelligence},
  author = {Gilyadov, Evgeny},
  year   = {2026},
  url    = {https://github.com/egilyad/ai-os-new},
  note   = {Version 4.5.0, MIT License}
}
```

## 📄 Лицензия

[MIT](LICENSE) © 2026 SuperAgents OS

---

<div align="center">

**Сделано с 🧠 для тех, кто оркестрирует интеллект, а не просто чатится с ним.**

[⭐ Поставить звезду](https://github.com/egilyad/ai-os-new) · [🌐 Сайт](https://egilyad.github.io/ai-os-new/website/) · [📚 Вики](./docs/wiki/README.md)

</div>

---

## 📋 Сгенерированные каталоги из кода

> Блоки ниже собираются из исходников скриптом `npm run gen:readme-maps` — не редактировать вручную.

<!-- README-MAPS-RU:STRATEGIES:BEGIN -->

_Сгенерировано из кода 2026-11-17, скрипт `npm run gen:readme-maps` — не редактировать вручную, перезапускать скрипт._

<details>
<summary><b>Все 33 встроенных стратегий дебатов (из кода)</b></summary>

| Стратегия                            | ID                                    | Что делает                                                                           |
| ------------------------------------ | ------------------------------------- | ------------------------------------------------------------------------------------ |
| **Round Robin**                      | `builtin.round_robin`                 | Classic sequential round-robin where each agent speaks once per round                |
| **Socratic Method**                  | `builtin.socratic`                    | Question-driven inquiry that probes assumptions through iterative questioning        |
| **Argument Tree**                    | `builtin.argument_tree`               | Tree-structured argumentation with challenges and refinements                        |
| **Constrained Debate**               | `builtin.constrained`                 | Debate with specific constraints on argument structure and evidence requirements     |
| **Moderated Debate**                 | `builtin.moderated`                   | Debate with a neutral moderator controlling flow and enforcing rules                 |
| **Free-for-All**                     | `builtin.free_for_all`                | Multiple agents debate simultaneously without turn ordering                          |
| **Jury Trial**                       | `builtin.jury_trial`                  | Adversarial format with prosecution, defense, witnesses, and jury                    |
| **Brainstorming**                    | `builtin.brainstorming`               | Free-form idea generation without critique, followed by clustering                   |
| **Delphi Method**                    | `builtin.delphi`                      | Iterative anonymous consensus-building with controlled feedback                      |
| **Debate-athon**                     | `builtin.debate_athon`                | Extended marathon format with multiple rounds, breaks, and endurance scoring         |
| **Meta-Debate**                      | `builtin.meta_debate`                 | Debate about the debate itself — rules, framing, methodology                         |
| **Post-Mortem / Autopsy**            | `builtin.autopsy`                     | Retrospective analysis of a past event, decision, or failure                         |
| **Simulated Negotiation**            | `builtin.simulated_negotiation`       | Role-play negotiation between parties with competing interests                       |
| **Premortem**                        | `builtin.premortem`                   | Assume a project has failed and work backwards to identify what went wrong           |
| **Red Teaming**                      | `builtin.red_teaming`                 | Adversarial testing where one team attacks and another defends                       |
| **Rhetorical Triangle**              | `builtin.rhetorical_triangle`         | Analyze arguments through ethos, pathos, and logos lenses                            |
| **Evidence-Based Policy Debate**     | `builtin.evidence_based_policy`       | Policy debate requiring cited evidence for each claim                                |
| **Principle-Based Negotiation**      | `builtin.principle_based_negotiation` | Harvard-style principled negotiation focusing on interests not positions             |
| **Uncertainty Quantification**       | `builtin.uncertainty_quantification`  | Systematically identify and quantify uncertainties in arguments                      |
| **Multi-Criteria Decision Analysis** | `builtin.multi_criteria`              | Evaluate options against multiple weighted criteria                                  |
| **Stakeholder Mapping**              | `builtin.stakeholder_mapping`         | Identify and analyze stakeholders, their interests, and influence                    |
| **Cross-Examination**                | `builtin.cross_examination`           | Intense back-and-forth questioning between two parties                               |
| **Trial by Argument**                | `builtin.trial`                       | Full trial format with opening, evidence, witnesses, closing, and verdict            |
| **Parliamentary Debate**             | `builtin.parliamentary`               | Formal debate with government and opposition teams following parliamentary procedure |
| **Oxford Union Debate**              | `builtin.oxford_union`                | Traditional Oxford Union format with proposition, opposition, and floor votes        |
| **Lincoln-Douglas Debate**           | `builtin.lincoln_douglas`             | Values-based one-on-one debate with structured case construction                     |
| **Spontaneous Argumentation**        | `builtin.spontaneous_argumentation`   | Impromptu arguments with minimal preparation, testing quick thinking                 |
| **Asynchronous Marathon**            | `builtin.asynchronous_marathon`       | Extended multi-day debate where agents respond at their own pace                     |
| **Flash Debate**                     | `builtin.flash_debate`                | Ultra-fast debate with very short response times and limited characters              |
| **Collaborative Consensus**          | `builtin.collaborative_consensus`     | Non-adversarial format focused on finding common ground and shared understanding     |
| **Scenario Testing**                 | `builtin.scenario_testing`            | Test assumptions by exploring multiple hypothetical scenarios                        |
| **Hypothesis Testing**               | `builtin.hypothesis_testing`          | Scientific method approach: hypothesis, test, evidence evaluation, conclusion        |
| **Contest Mode**                     | `builtin.contest_mode`                | Competitive format with judges scoring each round, winner declared at end            |

</details>
<!-- README-MAPS-RU:STRATEGIES:END -->

<!-- README-MAPS-RU:TECHNIQUES:BEGIN -->

_Сгенерировано из кода 2026-11-17, скрипт `npm run gen:readme-maps` — не редактировать вручную, перезапускать скрипт._

<details>
<summary><b>Все 75 техник качества дебатов (из кода)</b></summary>

**P0** (18)

- **Cross-Examination** (`cross-examination`) — Directly question opponent claims, demand missing evidence
- **Delta-Focusing** (`delta-focusing`) — Highlight only points of disagreement, skip consensus
- **Shadow Opponent** (`shadow-opponent`) — Anticipate and pre-rebut unspoken counter-arguments
- **Adversarial Source** (`adversarial-source`) — Verify factual claims against source URLs, flag fabrications
- **Vulnerability Targeting** (`vulnerability-targeting`) — Identify and attack weakest claims in opponent argument graph
- **Agreement Anchoring** (`agreement-anchoring`) — Start from shared premises, then reveal logical inconsistencies
- **Belief Mining** (`belief-mining`) — Detect contradictions between stated positions and earlier claims
- **Graph Minimax** (`graph-minimax`) — Plan argument moves several steps ahead using argument graph
- **Meta-Agent** (`meta-agent`) — Tactical directives: when to attack, defend, pivot, or concede
- **Steelman** (`steelman`) — Strengthen opponent position before refuting — steelman fallacies
- **Burden of Proof** (`burden-of-proof`) — Track which claims remain unsupported; demand evidence
- **Entanglement** (`entanglement`) — Force opponent to defend two incompatible positions simultaneously
- **Consistency Check** (`consistency-check`) — Detect self-contradictions across rounds
- **Credibility Scoring** (`credibility-scoring`) — Track source reliability of each participant
- **Causal Loop Mapping** (`causal-graph`) — Force systems thinking: detect feedback loops and second-order effects
- **Objection Anticipation Slot** (`objection-anticipation`) — Dedicate a thinking slot to pre-rebut unspoken counter-arguments
- **Evidence Triangulation Requirement** (`evidence-triangulation`) — Require cross-referencing claims against multiple independent sources
- **Executable Evidence** (`executable-evidence`) — Write executable code (Python/JS) to numerically verify factual claims

**P1** (33)

- **Pre-Publish Critic** (`pre-publish-critic`) — Internal critic evaluates argument before release
- **Fact-Checking** (`fact-checking`) — Verify factual claims in real-time against knowledge base
- **Epistemic Calibration** (`epistemic-calibration`) — Enforce confidence calibration: penalize over/under-confidence
- **Socratic Pivot** (`socratic-pivot`) — Switch from arguing to questioning when opponent is inconsistent
- **Concession Engine** (`concession-engine`) — Monitor concession opportunities based on argument strength shift
- **Bayesian Judges** (`bayesian-judges`) — Reward acknowledging uncertainty and limitations
- **Stance Drift** (`stance-drift`) — Detect when agent silently changes position across rounds
- **Persona Mixer** (`persona-mixer`) — Blend multiple persona archetypes for richer argumentation
- **DPO Sampler** (`dpo-sampler`) — Sample argument styles from high-win-rate past debates
- **Self-Critic** (`critic`) — Pre-validate own argument before submission
- **Pivot Strategy** (`pivot`) — Change argument direction when current approach is failing
- **Strategic Concession** (`concession`) — Concede minor points to gain credibility on major ones
- **Counterfactual Analysis** (`counterfactual`) — Explore "what if" scenarios to test opponent logic
- **Synthesis Engine** (`synthesis`) — Combine best arguments from both sides into coherent whole
- **Triangulation** (`triangulation`) — Cross-reference claims against multiple independent sources
- **Empathy Mirroring** (`empathy`) — Acknowledge opponent perspective before refuting
- **Heat Detection** (`heat`) — Detect emotional escalation, adjust tone accordingly
- **Argument Sentinel** (`sentinel`) — Monitor for abandoned claims and re-introduce them
- **Redundancy Detector** (`redundancy`) — Penalize repeating same evidence or reasoning
- **Insight Bus** (`insight-bus`) — Broadcast cross-argument patterns to all agents
- **Replay Selector** (`replay`) — Re-engage with strongest unresolved points from earlier rounds
- **Enthymeme Attack** (`enthymeme`) — Target hidden premises in opponent arguments
- **Multi-Hop Reasoning** (`multi-hop`) — Require multi-step justification for complex claims
- **Bias Exploitation** (`bias-exploit`) — Identify and exploit opponent cognitive biases
- **Clarification Interrupt** (`interrupt`) — Send targeted clarification requests to ambiguous claims
- **Stakeholder Mapper** (`stakeholder`) — Map which groups are affected by each position
- **Frame Tracker** (`frame`) — Track how each side frames the issue, reframe strategically
- **Expert Witness** (`expert-witness`) — Cite relevant domain experts and their credibility scores
- **Hegelian Dialectical Synthesis** (`hegelian-synthesis`) — Push agents to synthesize thesis + antithesis into coherent resolution
- **Uncertainty Propagation** (`uncertainty-propagation`) — Explicitly propagate confidence levels through multi-step reasoning chains
- **Hidden Incentives Mining** (`hidden-incentives`) — Generate 3 reasoning branches, synthesize strongest into public argument
- **Semantic Concept Blending** (`semantic-blending`) — When deadlocked, invent new frameworks combining opposing concepts
- **Outcome Forecaster** (`outcome-forecaster`) —

**P2** (24)

- **Rhetorical Device** (`rhetorical-device`) — Inject rhetorical devices (anaphora, tricolon, chiasmus)
- **Hidden Scratchpad** (`scratchpad`) — Internal deliberation before public response
- **Narrative Arc** (`narrative-arc`) — Structure arguments as story arcs (hero journey, mystery, etc.)
- **Abstraction Ladder** (`abstraction-ladder`) — Switch between concrete evidence and abstract principles
- **Role-Reversal** (`role-reversal`) — Occasionally argue from opponent perspective
- **Fog of War** (`fog-of-war`) — Limit information available to each agent
- **Evidence Revelation** (`evidence-revelation`) — Stage evidence release by round
- **Humor Injection** (`humor`) — Inject wit, irony, or analogy where appropriate
- **Status Dynamics** (`status-dynamics`) — Assign social status levels that affect persuasiveness
- **Style Matching** (`style-matching`) — Mirror opponent communication style
- **Dynamic Persona** (`dynamic-persona`) — Topic-matched persona variant selection
- **Strategist** (`strategist`) — Adaptive strategic directives (flank, fortify, probe, etc.)
- **Whisper Channels** (`whisper-channels`) — Private coordination signals between allied agents
- **Audience Sentiment** (`audience`) — Simulate audience reactions to each argument
- **Dynamic Alliance** (`alliance`) — Form and leverage coalitions between agents
- **Prediction Market** (`prediction-market`) — Agents predict debate trajectory, reputation on the line
- **Theory of Mind** (`rtom`) — Model other agents beliefs about the debate state
- **Strategy Fingerprinting** (`strategy-fingerprint`) — Detect and counter opponent debate strategies
- **Rhetoric Safety Layer** (`rhetoric-safety`) — Monitor for ad hominem, inflammatory language, and rhetorical manipulation
- **Blind Evaluation** (`blind-evaluation`) — Judge arguments without knowing which agent made them
- **Bidding for Speaking Time** (`bidding-time`) — Agents bid for speaking time — concise, high-impact arguments win the floor
- **Adaptive Speaking Order** (`adaptive-order`) — Shuffle speaking order dynamically based on argument patterns
- **Judge Deliberation** (`judge-deliberation`) —
- **Best-of-N Selection** (`best-of-n`) —

</details>
<!-- README-MAPS-RU:TECHNIQUES:END -->

<!-- README-MAPS-RU:PANELS:BEGIN -->

_Сгенерировано из кода 2026-11-17, скрипт `npm run gen:readme-maps` — не редактировать вручную, перезапускать скрипт._

<details>
<summary><b>Все 272 панелей по разделам (из кода)</b></summary>

**Панель** (`dashboard`, 31)

- Обзор (`dashboard`)
- Помощник (`assistant`)
- провайдеры (`keys`)
- знания (`knowledge`)
- Topic Graph (`topic-graph`)
- проводник Project OS (`project-os`)
- Когнитивные линзы (`lenses`)
- Исключения (вето) (`exceptions`)
- Memory Center (`memory-center`)
- Граф навигации (`nav-graph`)
- Graph Workbench (`graph-workbench`)
- Graph Studio (`graph-studio`)
- Universal Graph (`universal-graph`)
- Карта дефектов (`defect-map`)
- Хранилище кристаллов (`crystals`)
- Движок связей (`junctions`)
- Движок синтеза (`synthesis`)
- Генератор знаний (`knowledge-generator`)
- Форум агентов (`forum`)
- Конструктор (`builder`)
- Директор разговоров (`director`)
- Комнаты агентов (`room`)
- Проекты (`projects`)
- Каналы (`channels`)
- Групповой чат (`group-chat`)
- Планировщик (`scheduler`)
- Планировщик (`planner`)
- Автономия (`autonomy`)
- Диада (`dyad`)
- SOP (`sop`)
- Очередь запусков (`run-queue`)

**Бюджет AI** (`budget`, 7)

- аналитика (`analytics`)
- экономика (`pricing`)
- Бюджет (`budget`)
- Аналитика стоимости (`cost-analytics`)
- Оптимизация стоимости (`cost-optimization`)
- Оповещения о бюджете (`budget-alerts`)
- Траты компании (`costs`)

**Чат** (`chat`, 4)

- Чат (`chat`)
- Сессии чата (`chat-sessions`)
- Хаб сессий (`session-hub`)
- закладки (`bookmarks`)

**Дебаты** (`debates`, 17)

- Арена дебатов (`debate`)
- Живые дебаты (`debate-live`)
- Комнаты дебатов (`debate-workspace`)
- Повтор дебатов (`debate-replay`)
- турнир (`debate-tournament`)
- аудитория (`audience`)
- Аргумент Граф (`argument-graph`)
- Стратегия Конструктор (`strategy-builder`)
- Анализ дебатов (`debate-analysis`)
- Дебаты История (`debate-history`)
- Менеджер дебатов (`debates-manager`)
- темы (`topics`)
- Шаблоны дебатов (`debate-templates`)
- Качество дебатов (`debate-quality`)
- Влияние техник (`quality-impact`)
- Эксперименты (`experimental`)
- Черновик (`scratchpad`)

**Стратегия и анализ** (`debate-strategy`, 4)

- Прогноз исхода (`outcome-forecaster`)
- Минимакс (`minimax-planner`)
- Сходство (`similarity`)
- Детектор дрейфа (`drift-detector`)

**Техники** (`techniques`, 84)

- Стальной аргумент (`steelman`)
- Байесовский судья (`bayesian-judge`)
- Слепая оценка (`blind-eval`)
- Достоверность (`credibility`)
- Калибровка (`calibration`)
- Согласованность (`consistency`)
- Трекер фреймов (`frame-tracker`)
- Дрейф позиции (`stance-drift`)
- Шина инсайтов (`insight-bus`)
- Запутывание (`entanglement`)
- Якорение (`anchoring`)
- Смешение концептов (`concept-blender`)
- Добыча убеждений (`belief-mining`)
- Эксперт-свидетель (`expert-witness`)
- Риторика (`rhetoric`)
- Профайлер искажений (`bias-profiler`)
- Детектор выгод (`incentive-detector`)
- Стейкхолдеры (`stakeholder`)
- Миксер персон (`persona-mixer`)
- Трекер бремени (`bop-tracker`)
- Граф мыслей (`got-deliberation`)
- Теневой оппонент (`shadow-opponent`)
- Враждебный источник (`adversarial-source`)
- Атака уязвимостей (`vuln-targeting`)
- Обоснование (`justification`)
- Логическая форма (`logical-form`)
- Cross Examination (`cross-examination`)
- Delta Focusing (`delta-focusing`)
- Vulnerability Targeting (`vulnerability-targeting`)
- Agreement Anchoring (`agreement-anchoring`)
- Graph Minimax (`graph-minimax`)
- Burden Of Proof (`burden-of-proof`)
- Consistency Check (`consistency-check`)
- Credibility Scoring (`credibility-scoring`)
- Causal Graph (`causal-graph`)
- Pre Publish Critic (`pre-publish-critic`)
- Fact Checking (`fact-checking`)
- Epistemic Calibration (`epistemic-calibration`)
- Socratic Pivot (`socratic-pivot`)
- Concession Engine (`concession-engine`)
- Bayesian Judges (`bayesian-judges`)
- Dpo Sampler (`dpo-sampler`)
- Critic (`critic`)
- Pivot (`pivot`)
- Concession (`concession`)
- Triangulation (`triangulation`)
- Empathy (`empathy`)
- Heat (`heat`)
- Sentinel (`sentinel`)
- Redundancy (`redundancy`)
- Replay (`replay`)
- Enthymeme (`enthymeme`)
- Multi Hop (`multi-hop`)
- Bias Exploit (`bias-exploit`)
- Interrupt (`interrupt`)
- Frame (`frame`)
- Rhetorical Device (`rhetorical-device`)
- Narrative Arc (`narrative-arc`)
- Abstraction Ladder (`abstraction-ladder`)
- Role Reversal (`role-reversal`)
- Fog Of War (`fog-of-war`)
- Evidence Revelation (`evidence-revelation`)
- Humor (`humor`)
- Status Dynamics (`status-dynamics`)
- Style Matching (`style-matching`)
- Dynamic Persona (`dynamic-persona`)
- Strategist (`strategist`)
- Whisper Channels (`whisper-channels`)
- Alliance (`alliance`)
- Prediction Market (`prediction-market`)
- Rtom (`rtom`)
- Strategy Fingerprint (`strategy-fingerprint`)
- Objection Anticipation (`objection-anticipation`)
- Evidence Triangulation (`evidence-triangulation`)
- Hegelian Synthesis (`hegelian-synthesis`)
- Uncertainty Propagation (`uncertainty-propagation`)
- Rhetoric Safety (`rhetoric-safety`)
- Blind Evaluation (`blind-evaluation`)
- Bidding Time (`bidding-time`)
- Adaptive Order (`adaptive-order`)
- Executable Evidence (`executable-evidence`)
- Hidden Incentives (`hidden-incentives`)
- Semantic Blending (`semantic-blending`)
- Judge Deliberation (`judge-deliberation`)

**Агенты** (`agents`, 16)

- агенты (`agents`)
- роли (`roles`)
- роли: консорциумы (`roles-consortia`)
- SRE-агент (`sre`)
- Журнал агента (`agent-journal`)
- Админка ассистента (`assistant-admin`)
- Контроль миссии (`mission`)
- живое рабочее пространство (`live`)
- Маркетплейс агентов (`agent-marketplace`)
- Сравнение агентов (`agent-comparison`)
- Протокол агента (`agent-protocol`)
- маркетплейс персон (`persona-marketplace`)
- выбор персоны (`persona-picker`)
- навыки (`skills`)
- таблица лидеров (`leaderboard`)
- Мета-агент (`meta-agent`)

**Диагностика** (`diagnostics`, 19)

- Лог Браузер (`logs`)
- трейсы (`debugger`)
- Маршрутизатор Трассировка (`router-trace`)
- Память (`memory`)
- Здоровье (`health`)
- Система Здоровье (`system-health`)
- Документы Здоровье (`docs-health`)
- Карта давления (`pressure`)
- Карта давления рантайма (`runtime-pressure`)
- что если (`what-if`)
- Граф зависимостей (`dependency-map`)
- диагностика (`diagnostics`)
- инспектор состояния (`state-inspector`)
- профилировщик производительности (`performance-profiler`)
- тень (`shadow`)
- каузальный отладчик (`causal-debugger`)
- контрфактический (`counterfactual`)
- сканер пробелов наблюдаемости (`obs-gaps`)
- Пользовательский Метрики (`custom-metrics`)

**Вики** (`wiki`, 3)

- Вики (`wiki`)
- Вики-мозг (`wiki-brain`)
- Карта архитектуры (`architecture-map`)

**Флот** (`fleet`, 12)

- Консоль флота (`fleet`)
- Флот — Команды (`fleet-crews`)
- Флот — Советы (`fleet-councils`)
- Флот — Графы (`fleet-graphs`)
- Флот — Персона (`fleet-persona`)
- Флот — Интероп (`fleet-interop`)
- Флот — Рубеж (`fleet-frontier`)
- Компании (`companies`)
- Задачи (`issues`)
- Запуски heartbeat (`runs`)
- Задачи агента (`agent-tasks`)
- Граф происхождения (`provenance`)

**Google AI** (`google`, 4)

- Google Studio (`google-studio`)
- Google Кэш (`google-cache`)
- Gemini Live (`gemini-live`)
- исследование Gemini (`research-gemini`)

**Исследования** (`research`, 8)

- Исследовательский движок (`research-engine`)
- Research Cockpit (`research-cockpit`)
- Исследование дебатов (`debate-system-research`)
- исследовательские отчёты (`research-reports`)
- Расширенное исследование (`research-advanced`)
- Генератор гипотез (`hypothesis-gen`)
- Лаборатория rivals (`rival-labs`)
- Проекты Rivals (`rivals-catalog`)

**Интеграции** (`integrations`, 1)

- воркфлоу (`workflows`)

**Рандомс** (`randoms`, 2)

- руководства (`tutorials`)
- Общий доступ к шаблону (`template-sharing`)

**AI провайдеры и ключи** (`ai-providers`, 14)

- Пулы ключей (`pools`)
- группы (`groups`)
- Ключевые заметки (`key-notes`)
- ротации (`rotations`)
- Привязки сессии (`session-bindings`)
- Умная маршрутизация (`smart-routing`)
- Маршрутизация Ии (`routing`)
- Провайдер Панель (`provider-dashboard`)
- Модели (Model Explorer) (`model-explorer`)
- Маркетплейс провайдеров (`provider-marketplace`)
- Аналитика использования ключей (`key-usage-analytics`)
- Скорость Groq (`groq-speed`)
- Nvidia Enterprise (`nvidia-enterprise`)
- OpenRouter ◈ (`openrouter`)

**Системные сервисы** (`system`, 13)

- инструменты (`tools`)
- коннекторы (`connectors`)
- MCP-серверы (`mcp`)
- Сервис Реестр (`service-registry`)
- шаблоны топологии (`topology-templates`)
- Кэш (`cache`)
- Вебхуки (`webhooks`)
- Плагин Сдк (`plugin-sdk`)
- Плагин Сдк (`plugins`)
- Плагин Сдк (`plugin-marketplace`)
- стражи (`guardians`)
- Адаптеры агентов (`adapters`)
- Переносимость (`portability`)

**Безопасность и правила** (`security`, 11)

- Настройки (`settings`)
- политики (`policies`)
- Редактор политик (`policy-editor`)
- Аудит Лог (`audit`)
- Конфиг История (`history`)
- Экспорт Импорт (`export-import`)
- машина времени (`time-machine`)
- Управление / RBAC (`governance`)
- Ограничения (`guardrails`)
- проверка безопасности (`security`)
- Одобрения (`approvals`)

**Системная память** (`memory`, 3)

- Дворец памяти (`memory-palace`)
- Федеративная память (`federated-memory`)
- Память Экспорт Импорт (`memory-export-import`)

**Лаборатория** (`lab`, 8)

- наборы данных для оценки (`eval-datasets`)
- Эксперименты маршрутизации моделей (`routing-experiments`)
- песочница (`playground`)
- A/B-тестирование (`ab-testing`)
- Ревью архитектуры (`arch-review`)
- Аудит стратегии промпта (`prompt-audit`)
- Лаборатория симуляций (`simulation`)
- Стресс-тест управления (`gov-stress-test`)

**Остальное** (`other`, 11)

- редакторы (`editors`)
- промпты (`prompts`)
- История версий промпта (`prompt-versions`)
- пакетная обработка (`batch`)
- командная работа (`team-collaboration`)
- сообщество (`community-hub`)
- Голосовой ввод (`voice-input`)
- аквариум (`aquarium`)
- Граф вклада (`contribution-graph`)
- задачи (`tasks`)
- файлы (`files`)

> Имена/описания стратегий и техник берутся из кода (без перевода);
> панели подписаны русскими локалями `nav.*`.

</details>
<!-- README-MAPS-RU:PANELS:END -->

