# AbacusAI Ecosystem Technical Research 2026-12-15

**Source email:** Abacus777  
**Date:** 2026-12-16T13:46:23Z  
**Source:** self-sent Gmail archive  
**Status:** imported historical research. Its assertions reflect the original document's date and evidence labels; no new verification or implementation was performed during this mail-import task.

---

# ABACUS.AI: техническое исследование открытой экосистемы для SuperAgents OS

**Отчёт:** ABACUS_AI_TECHNICAL_RESEARCH_FOR_SUPERAGENTS_OS_RU
**Дата исследования:** 15 декабря 2026 г.
**Объекты:** открытая экосистема Abacus.AI (github.com/abacusai, Hugging
Face `abacusai`, abacus.ai/open-source) и SuperAgents OS (
github.com/egilyad/ai-os-new, v4.5.0)
**Характер работы:** независимое техническое исследование и рекомендации.
Код SuperAgents OS не изменялся, pull request'ы не создавались.
**Метод:** полная инвентаризация организации GitHub (HTML-листинг, 38
репозиториев), shallow-клонирование и инспекция 20+ репозиториев Abacus.AI
и полного репозитория SuperAgents OS, чтение первоисточников (README,
исходный код, docs/, CHANGELOG, arXiv, abacus.ai/open-source). Все проверки
выполнены 15.12.2026.

---

## Легенда меток достоверности

Каждое существенное утверждение в отчёте промаркировано одной из четырёх
меток. Это защищает читателя от смешения проверенных фактов с выводами и
гипотезами.

| Метка | Значение | Пример источника |
|---|---|---|
| **[VERIFIED]** | Подтверждено напрямую в этой сессии: файл склонирован и
прочитан, код/цитата видны | `abacusai-bot/docs/harness.md`,
`ai-os-new/src/kernel/container.ts` |
| **[DOCUMENTED]** | Описано в официальной документации/README/публикации,
но внутренняя реализация не инспектировалась | README `abacusai/DeepAgent`,
abacus.ai/open-source |
| **[INFERRED]** | Архитектурный вывод автора отчёта из совокупности
фактов; не подтверждается одной цитатой | выводы о переносимости паттернов |
| **[UNKNOWN]** | Данных недостаточно; честное признание пробела |
внутренности закрытых сервисов |

Терминология: технические названия сохранены на английском (agent loop,
tool dispatch, context window, LoRA, MCP и т.д.) — это стандартная практика
и требование задачи; пояснения даются по-русски.

---

## 1. Executive Summary

Исследование отвечает на один вопрос: какие инженерные решения открытой
экосистемы Abacus.AI реально полезны для развития SuperAgents OS —
браузерной локальной когнитивной ОС с архитектурой Kernel → Services →
Panels. Ответ получен на уровне кода, а не маркетинга: организация
`abacusai` содержит 38 публичных репозиториев, из которых ключевые были
склонированы и изучены построчно, а архитектура SuperAgents OS проверена по
фактическому дереву исходников (`src/kernel`, `src/components`,
`server/*.mjs`).

Главный структурный вывод: **открытая экосистема Abacus.AI устроена по
принципу «open shell, closed core»** — открытая оболочка при закрытом ядре
**[INFERRED на основе VERIFIED-фактов]**. Флагманский продукт DeepAgent
(облачный «AI Super Assistant», desktop-приложение, VS Code-расширение и
CLI) не имеет открытого кода: репозитории `abacusai/DeepAgent` и
`abacusai/abacusai-desktop` содержат только README и логотипы **[VERIFIED:
в клоне DeepAgent ровно 3 файла — README.md, .gitignore, codellm.svg]**.
Зато полностью открыт и активен другой продукт — `abacusai/abacusai-bot`
(MIT, v1.0.86, TypeScript-монорепо, последний коммит 14.12.2026):
desktop-приложение «личных агентов» для мессенджеров, браузера и сервисов.
Именно оно, вместе с инструментом `simless`, даёт основную массу
переносимой инженерии.

Восемь находок имеют прямое практическое значение для SuperAgents OS.
Во-первых, `abacusai-bot` реализует набор **детерминированных расширений
вокруг стохастического agent loop** — tool-timeouts, stuck-guard,
verify-loop, output-repair, spend-governor, budgets **[VERIFIED:
`packages/agent/src/extensions/*.ts`]**; в SuperAgents OS для этого уже
есть контракт `src/kernel/contracts/agent-middleware.ts`, то есть паттерн
переносится без смены архитектуры. Во-вторых, управление контекстом через
**spill** (большой вывод инструментов уходит на диск, модель получает
ограниченные выдержки) и **compaction pruning** (срезание объёмного старого
вывода до суммаризации) — недостающее звено в Context Management
SuperAgents OS. В-третьих, **изоляция агента отдельным child-процессом на
сессию** (обмен newline-delimited JSON через stdio) — зрелый ответ на
вопрос отказоустойчивости Execution Gateway. В-четвёртых, **декларативный
реестр коннекторов с автогенерацией текста для промпта модели**
(`packages/connectors/src/describe.ts`) — готовый паттерн для Capability
Registry. В-пятых, `simless` демонстрирует **представление UI как
компактного accessibility-дерева (~150 токенов на экран)** — переносимая
идея для наблюдаемости браузерных панелей агентами. В-шестых, правовая
модель полномочий из трёх режимов (Default / Auto-Accept / Plan) с
guardrails «read-before-edit» дополняет существующие approval-сервисы.
В-седьмых, исследовательская линия **NoLiMa** предлагает методологию оценки
без буквальных совпадений — прямое сырьё для Evaluation Engine. В-восьмых,
модельная линия **Smaug 2026** (Smaug Flash / Mini / Agentic, дообученные
под длинные агентные циклы открытые модели с контекстом до 1M токенов)
подключается как обычный провайдер через существующие LLM-адаптеры
SuperAgents OS.

Сопоставление по 13 направлениям показало: в координации и «когнитивных»
подсистемах SuperAgents OS объективно впереди — например, дебаты
реализованы в 899 файлах против нуля открытых аналогов у Abacus.AI, а
Memory Mesh, Knowledge Graph и Debate Arena не имеют в экосистеме Abacus.AI
открытых конкурентов **[VERIFIED по grep-подсчёту и листингу
организации]**. Заимствовать у Abacus.AI следует не подсистемы, а
**инженерные паттерны малой площади**: middleware-цепочку вокруг agent
loop, дисциплину контекста, изоляцию процессов, реестр коннекторов и
культуру внешних бенчмарков. Полная матрица рекомендаций (раздел 8)
содержит 4 ADOPT, 6 ADAPT, 3 WRAP, 5 STUDY и 10 REJECT-позиций с
обоснованиями.

Отдельные предупреждения: всё, что касается умственных способностей
DeepAgent и ChatLLM (планирование, декомпозиция, agentic browsing) —
закрытый SaaS, интеграция с ним возможна только как с внешним API;
бенчмарки Smaug/DeepAgent отчасти vendor-reported; кластер форков
infra-репозиториев (vllm, DeepSpeed, sglang и др.) — тренировочная
инфраструктура, для SuperAgents OS бесполезная.

---

## 2. GitHub Ecosystem Map

### 2.1. Организация и способы доступа

Официальная организация — **github.com/abacusai** **[VERIFIED: HTTP 200]**.
Адрес `github.com/Abacus.AI` не существует и не может существовать: имена
организаций GitHub не допускают точек, сервер отвечает `406 Not Acceptable`
**[VERIFIED: проверено curl'ом 15.12.2026]**; регистр в URL для организаций
нечувствителен (`github.com/AbacusAI` → 200, редирект на `abacusai`).
Репозиторий `abacusai/python-package` также не существует — настоящий SDK
живёт в **`abacusai/api-python`** (PyPI-пакет `abacusai`, поле Homepage в
PyPI указывает именно туда) **[VERIFIED: clone `python-package` завершается
ошибкой авторизации/404; PyPI JSON `info.project_urls.Homepage =
github.com/abacusai/api-python`]**.

Инвентаризация выполнена полистовым HTML-листингом `
github.com/orgs/abacusai/repositories?type=all` (REST API GitHub в момент
исследования был rate-limited). Получено **38 репозиториев**; все 20
значимых — склонированы (`git clone --depth 1`) и осмотрены; объёмные форки
не клонировались, но учтены по листингу. Данные о звёздах в отчёте не
используются из-за ограничений API; активность зафиксирована по датам
последних коммитов клонов **[VERIFIED]**.

### 2.2. Карта экосистемы по категориям

| Категория | Репозитории | Что это даёт SuperAgents OS |
|---|---|---|
| **A. Открытые продукты с кодом** | `abacusai-bot`, `simless` | Главные
доноры паттернов (разделы 4, 9) |
| **B. Витрины закрытых продуктов** | `DeepAgent`, `abacusai-desktop`,
`deepagent-releases`, `deepagent-desktop-terminal-bench-results`,
`abacusai-terminal-bench-leaderboard` | Только бенчмарки и артефакты
релизов; код закрыт |
| **C. Исследовательский код** | `Long-Context`, `EasyContext`,
`LiveCodeBench`, `xai-bench`, `ForecastPFN`, `to-the-cutoff`,
`detect-pretrain-code-contamination`, `gh200-llm`,
`Puzzle-Generator-and-Solver`, `Smaug-Decisions-Mobile`,
`intraprocessing_debiasing` | Методологии обучения/оценки; почти всё —
Python/GPU |
| **D. Датасеты и модели (HF)** | Hugging Face `abacusai`: Smaug-линейка
2026, SystemChat, DPO few-shot, WikiQA LongEval | Готовые артефакты для
Evaluation Engine и выбора моделей |
| **E. SDK и клиентские библиотеки** | `api-python` (PyPI `abacusai`),
`streaming-javascript`, `notebooks` | WRAP-интеграция платформы как
внешнего провайдера |
| **F. Форки upstream-инфраструктуры** | `vllm`, `sglang`, `DeepSpeed`,
`peft`, `transformers`, `xformers`, `llama.cpp`, `merlin-core`,
`Transformers4Rec`, `lm-evaluation-harness` (+`-hf`), `airbyte`,
`transformers-bloom-inference`, `mcp-use`, `min-tfs-client`,
`flake8-obey-import-goat` | Тренировочно-инференсная база; для SuperAgents
OS нерелевантны (REJECT) |

```mermaid
flowchart LR
  subgraph CLOSED["Закрытое ядро (SaaS)"]
    direction TB
    DA["DeepAgent cloud<br/>deepagent.abacus.ai"]
    DT["Abacus AI Desktop<br/>+ abacusai CLI"]
    CL["ChatLLM / Enterprise"]
  end
  subgraph OSS["Открытая экосистема github.com/abacusai"]
    direction TB
    BOT["abacusai-bot (MIT)<br/>агенты для мессенджеров/сервисов"]
    SIM["simless (Apache-2.0)<br/>UI как a11y-дерево для агентов"]
    SDK["api-python / streaming-js<br/>клиенты платформы"]
    RES["Исслед. код: Long-Context,<br/>EasyContext,
LiveCodeBench,<br/>NoLiMa-методология, xai-bench"]
    SMAUG["Smaug-линейка 2026<br/>(модели на Hugging Face)"]
    BENCH["Terminal-Bench логи,<br/>leaderboard-репозитории"]
  end
  BOT -.->|"питает идеями"| SA["SuperAgents OS<br/>(egilyad/ai-os-new)"]
  SIM -.->|"паттерн наблюдаемости"| SA
  SMAUG -.->|"провайдер модели"| SA
  RES -.->|"методологии оценки"| SA
  DA -.-|"закрыт: только API"| BENCH
```

### 2.3. Hugging Face: модели и датасеты организации

На Hugging Face организация `abacusai` ведёт активную линейку 2026 года
**[VERIFIED: HF API, сортировка по lastModified]**. Модели:
`Smaug-Nemotron-3.5` (+ квантование NVFP4),
`Smaug-Qwen4-35B-A3B-Uncensored-Directional/Dial` (+GGUF),
`Smaug-Humanizer` (+Dial), `Smaug-AI-Text-Detector-E4B` и
`Smaug-AI-Text-Detector-35B-A3B`, `Smaug-AI-Image-Detector` (+GGUF),
`Smaug-Toxicity-Perspective`, `Smaug-Decisions`
(+`Smaug-Audio-Decisions-0.7B`, +`LiteRT`-вариант для телефонов),
`Smaug-Political-Uncensored` (+GGUF), `Gemma-4-12B-Uncensored`,
`Qwen4-35B-A3B-GGUF`. Датасеты: `SystemChat-1.1` и `SystemChat` (системные
промпты/диалоги с операционными средами), `ARC_DPO_FewShot`,
`HellaSwag_DPO_FewShot`, `MetaMath_DPO_FewShot` (для DPOP-обучения),
`WikiQA-Altered_Numeric_QA`, `WikiQA-Free_Form_QA`, `LongChat-Lines` (для
длинноконтекстной оценки), `MetaMathFewshot`. Эта линия подробно разобрана
в разделе 6.

---
## 3. Repository Inventory

Полная опись 38 репозиториев организации по состоянию на 15.12.2026.
Колонка «Ценность для SA OS» — сжатый вердикт (расшифровка категорий
ADOPT/ADAPT/WRAP/STUDY/REJECT — в разделе 8). Даты последних коммитов — из
shallow-клонов **[VERIFIED]**.

| Репозиторий | Назначение | Стек / статус | Лицензия | Ценность для SA OS |
|---|---|---|---|---|
| `abacusai-bot` | Desktop-приложение «личных агентов» для мессенджеров,
браузера, сервисов; сайт bot.abacus.ai | TypeScript-монорепо
(pnpm+Turbo+oxlint), Electron; v1.0.86, коммит 14.12.2026 — активный | MIT
| **Главная**: middleware-харнесс, коннекторы, изоляция процессов (ADAPT) |
| `simless` | Рендер SwiftUI-экранов в compact accessibility tree + запуск
iOS-тестов без Simulator; «built for AI coding agents» | Swift 5/6, macOS
15+, Xcode 26+; коммит 13.12.2026 — активный | Apache-2.0 | Паттерн «UI как
a11y-дерево» (ADAPT) |
| `DeepAgent` | Витрина облачного DeepAgent (deepagent.abacus.ai) +
desktop; только README, .gitignore, SVG | 3 файла; последний коммит
25.02.2026 | нет (нет кода) | REJECT как донор кода; STUDY по продуктовой
модели |
| `abacusai-desktop` | Витрина Abacus AI Agent: VS Code-расширение +
`abacusai` CLI + Desktop («works with any model») | 5 файлов
(README+CI+логотип); коммит 12.10.2026 | нет (нет кода) | REJECT как донор
кода |
| `deepagent-releases` | Feed автообновления desktop-приложения:
`stable/{linux,darwin,win32}/latest.json` | манифесты electron-builder;
коммит 05.01.2026 | нет | REJECT (артефакт релизной логистики) |
| `deepagent-desktop-terminal-bench-results` | Официальные логи
Terminal-Bench-экспериментов DeepAgent | 21 890 файлов, ~2.7 ГБ; коммит
31.10.2025 | — | STUDY (сырьё для анализа отказов агентов) |
| `abacusai-terminal-bench-leaderboard` | Те же Terminal-Bench логи,
поддерживаемый вариант | Python-скрипты + данные | — | STUDY |
| `api-python` | Официальный Python SDK платформы: 433 .py-файла, включая
`abacusai/agent.py`, `agent_chat_message.py` | автогенерированный клиент;
v1.4.126 на PyPI, коммит 14.12.2026 | MIT | WRAP (внешнее API) |
| `streaming-javascript` | JS-библиотека встраивания streaming-приложений
Abacus (`static.abacus.ai/sdk/js/streaming.v10.min.js`) | JS | — | REJECT |
| `notebooks` | How-to ноутбуки для работы с Abacus.AI API | Jupyter | — |
STUDY (документация API-поверхности) |
| `Long-Context` | Проект Giraffe: расширение контекста Llama (RoPE linear
scaling, IFT) + оценка (WikiQA, LongEval) | Python; последний коммит
17.11.2023 — исторический | (файл LICENSE присутствует) | STUDY
(методология long-context оценки) |
| `EasyContext` | Рецепт обучения контексту до 1M токенов на 8–16 A100;
train.py < 200 строк | Python, DeepSpeed, FlashAttention; коммит 26.04.2024
| — | STUDY |
| `LiveCodeBench` | «Holistic and Contamination Free Evaluation» LLM для
кода | Python; коммит 23.08.2024 | — | STUDY (модель живого бенчмарка для
Evaluation Engine) |
| `xai-bench` | Бенчмарк feature attribution техник на синтетике (NeurIPS
Datasets Track) | Python; коммит 12.10.2021 | — | REJECT (иная предметная
область) |
| `ForecastPFN` | Synthetically-Trained Zero-Shot Forecasting |
Python/Rust; коммит 06.03.2024 | — | REJECT |
| `to-the-cutoff` | Лонгитюдное исследование data contamination (ICLR 2024,
arXiv 2310.10628); 11 572 файла | Python + данные | — | STUDY (гигиена
Evaluation Engine) |
| `detect-pretrain-code-contamination` | Скрипты детекции контаминации кода
в претрейн-датасетах | Python | — | STUDY |
| `gh200-llm` | Docker-образ для LLM-инференса на NVIDIA GH200 (FSDP, vLLM)
| Docker; коммит 22.06.2026 | — | REJECT (кластерная инфраструктура) |
| `Puzzle-Generator-and-Solver` | Два независимых Python-файла: генератор и
солвер головоломок | Python | — | REJECT |
| `Smaug-Decisions-Mobile` | «State-of-the-art audio decisions in a 4B
model that also sees and reads, running offline on phones» | мобильный
рантайм (LiteRT) | — | STUDY (мультимодальные решения on-device) |
| `smaug` | Релиз Smaug-72B/34B (DPOP, arXiv 2402.13228): README +
datasheet + датасеты | 8 файлов, без кода; коммит 22.02.2024 | Apache-2.0
(LICENSE) | STUDY (метод DPOP) |
| `mcp-use` | Форк pietrozullo/mcp-use «Connect any LLM to any MCP server»,
v1.3.7 | Python; коммит 31.07.2025 | MIT (upstream) | REJECT для TS-стека;
WRAP при необходимости |
| `min-tfs-client` | Изолированный TF-Serving клиент | Python | — | REJECT |
| `flake8-obey-import-goat` | Линтер импортов | Python | — | REJECT |
| **Форки:** `vllm`, `sglang`, `DeepSpeed`, `peft`, `transformers`,
`xformers`, `llama.cpp`, `merlin-core`, `Transformers4Rec`,
`lm-evaluation-harness`, `lm-evaluation-harness-hf`,
`transformers-bloom-inference`, `airbyte`, `intraprocessing_debiasing` |
Тренировочно-инференсная и рек-инфраструктура; дельта относительно upstream
не проверялась **[UNKNOWN]** | — | — | REJECT (не нужны browser-first ОС) |

Подтверждённые детали инвентаря, важные для дальнейших разделов.
Репозиторий `abacusai-bot` — самое крупное открытое инженерное достижение
организации: 4236 файлов (2177 `.ts`, 672 `.tsx`), монорепо `apps/{desktop,
host, updater, web}` + `packages/{agent, connectors, contract, config,
test-support}`, инфраструктура pnpm workspace + Turborepo + oxlint/oxfmt +
lefthook **[VERIFIED]**. Репозиторий `api-python` покрывает, судя по именам
модулей (`abacusai/agent.py`, `agent_chat_message.py`, `abacus_api.py`), и
агентную часть платформы — это документированная поверхность закрытого ядра
**[VERIFIED]**. Репозитории `merlin-core` и `intraprocessing_debiasing` без
README; их назначение установлено только по названиям **[UNKNOWN]**.

### 3.1. Возможность локального запуска

Из открытого кода локально запускаемы: `abacusai-bot` (Electron-приложение,
репозиторий содержит CI и CONTRIBUTING; конкретные шаги сборки — в
`docs/getting-started.md` **[DOCUMENTED]**), `simless` (macOS-инструмент,
требует Xcode 26+ и macOS 15+ **[DOCUMENTED: README]**), исследовательские
репозитории (`Long-Context`, `EasyContext`, `LiveCodeBench`, `xai-bench`,
`ForecastPFN` — Python с `requirements.txt`). Продукты
DeepAgent/Desktop/ChatLLM запускаются только как сервис Abacus.AI;
самостоятельный запуск их agent runtime невозможен **[VERIFIED: исходников
нет]**. SDK `api-python` требует API-ключ платформы (`
abacus.ai/app/profile/apikey`) **[DOCUMENTED]**.

---

## 4. Agent Architecture

### 4.1. Что открыто, а что закрыто

Ключевой вопрос задачи — какие механизмы реализованы в коде, а какие
доступны только через закрытые сервисы — имеет чёткий ответ. **Закрыты**:
планирование и декомпозиция задач DeepAgent, его agentic
browsing/listening/coding-способности, мультиагентная координация
платформы, Research Engine и вся «интеллектуальная» часть
ChatLLM/Enterprise — исходников в организации нет **[VERIFIED по
инвентаризацию; README DeepAgent отсылает к deepagent.abacus.ai и
desktop.abacus.ai]**. **Открыты**: архитектура приложения-носителя агентов
(`abacusai-bot`), детерминированный харнесс вокруг agent loop, реестр
коннекторов, MCP-интеграция, права доступа, обновления, и
исследовательско-оценочный контур (бенчмарки, модели, датасеты).

Продуктовая модель DeepAgent при этом документирована: «AI Super
Assistant», доступный как облачный сервис; сопутствующие репозитории
фиксируют его оценки на Terminal-Bench (README заявляет 62.3% и «Top 3
Worldwide» — это **[DOCUMENTED vendor claim]**, не независимо проверенная
цифра; сами логи прогонов открыты в
`deepagent-desktop-terminal-bench-results`).

### 4.2. abacusai-bot: процессы и жизненный цикл агентов

Архитектура приложения описана в `abacusai-bot/docs/architecture.md`
**[VERIFIED]** и подтверждается деревом кода. Три роли процессов:

1. **Electron main** — владелец файловой системы, Git, терминалов,
устройств, сетевых сервисов, обновлений и **жизненных циклов агентов**
(`apps/desktop/src/main/`).
2. **Chromium renderer** — интерфейс (`apps/web/src/`); прямого доступа к
Node/файлам нет, связь через типизированный preload-мост; для браузерной
сборки есть отдельный режим (WebSocket-подключение к headless-host).
3. **Agent child process** — main запускает **отдельный child-процесс на
каждую живую сессию**; обмен — newline-delimited JSON через stdio. Цитата:
«The child-process boundary lets the app cancel or restart an agent without
sharing Electron's heap or event loop».

Это зрелый паттерн изоляции сессий агентов, прямо переносимый в Execution
Gateway SuperAgents OS: отказ или зависание одного агента не роняет
носителя; рестарт — это смерть процесса, а не очистка разделяемого
состояния. Протокол, впрочем, описан как внутренний и «may change»
**[VERIFIED: architecture.md]**.

В `packages/agent/src/` есть и дальний горизонт долгоживущих агентов:
каталог `forever/` (компоненты «вечных» сессий), `extensions/background.ts`
(фоновые tool-вызовы, регистрируемые через `pi.registerTool({...})`),
каталог `phone/` (мобильные «пузыри» UI), `send-media.ts`, `providers.ts` и
`openllm.ts` (подключение моделей) **[VERIFIED: дерево исходников]**.

### 4.3. Харнесс: детерминированные проверки вокруг стохастического цикла

`abacusai-bot/docs/harness.md` формулирует философию дословно: «AbacusAI
Bot uses **pi** for model streaming, tool dispatch, and session state. The
project adds deterministic checks around that loop» **[VERIFIED]**. Роль
`pi` — внешний agent-харнесс (его API виден в коде: `pi.registerTool`,
`pi.api`, тип `ToolDefinition<TParams, TDetails, TState>` в
`extensions/tool-timeouts.ts`); какой именно upstream-проект скрывается за
именем `pi`, в организации abacusai не опубликован **[UNKNOWN]**. Набор
детерминированных слоёв (таблица из harness.md, подтверждена файлами в
`packages/agent/src/extensions/`):

| Слой | Поведение | Файл в репозитории |
|---|---|---|
| Guardrails | «Require a read before an edit, protect selected paths, and
reject dangerous write patterns» | extensions (guardrails в harness) |
| Spill | «Store large tool output on disk and give the model bounded
excerpts» | `extensions/spill.ts` |
| Tool deadlines | «Stop a tool call from waiting forever» |
`extensions/tool-timeouts.ts` |
| Compaction pruning | «Remove bulky old output before conversation
summarization» | extensions |
| Batch tools | «Read several files or apply several edits within one tool
budget» | extensions |
| Edit recovery | «Match small whitespace drift but reject an over-broad
match» | `extensions/edit-tool.ts` (`createEditToolDefinition`) |
| Syntax checks | валидация результатов правок | extensions |

Дополнительно, сверх таблицы harness.md, в `packages/agent/src/extensions/`
найдены: `spend-governor.ts` (управление расходами), `output-repair.ts`
(починка вывода), `verify-loop.ts` (цикл верификации результата),
`stuck-guard.ts` (детектор зависаний), `budgets.ts` (бюджеты),
`test-runner.ts` (запуск тестов как tool, `pi.registerTool` на строках
339), `background.ts` (фоновые инструменты, `pi.registerTool` на строках
302 и 451) **[VERIFIED: grep по исходникам]**. Для SuperAgents OS это
готовый каталог именованных middleware — от таймаутов инструментов до
анти-спин-защиты; в разделе 9 показано, как он ложится на контракт
`agent-middleware.ts`.

### 4.4. Инструменты, MCP и реестр коннекторов

Инструменты регистрируются в харнессе типизированно: `pi.registerTool({ ...
})` c `ToolDefinition<TParams, TDetails, TState>`; обёртка таймаута —
`withTimeout(tool: ToolDefinition<...>): ToolDefinition<...>`
(`extensions/tool-timeouts.ts`, строки 157–159) — то есть каждый инструмент
декорируется, а не переписывается **[VERIFIED]**. MCP-поддержка
распределена по трём слоям: `packages/agent/src/mcp/index.ts` (клиент в
агенте), `packages/connectors/src/registry.ts` + `describe.ts` (реестр
коннекторов) и `apps/desktop/src/main/services/mcp/mcp-browser-server.ts`
(MCP-сервер, экспонирующий браузер; в тестах —
`mcp-browser-server.test.ts`) **[VERIFIED]**. В `packages/test-support/`
есть `fake-mcp-server.ts` и `fake-pi.ts` — тестовые двойники для
детерминированных тестов агентных сценариев.

Особого внимания заслуживает `packages/connectors/src/describe.ts` —
генератор текста, который сообщается модели о коннекторе. Цитата из
комментария: «What the model is told about connectors, generated from the
registry so a connector added or changed there is described correctly
everywhere on the same day» **[VERIFIED]**. Реестр описывает: `routes` (по
каким словам задача маршрутизируется), `kind === "platform"` + `via` (когда
сервис подключается через другой, например GitHub через `gh`),
`connectable` (какие сервисные ключи разрешают подключение), и — важно —
«Static across a process, so it costs the prompt cache nothing»: описание
статично и спроектировано под кеширование промпта. Это законченный паттерн
для Capability Registry SuperAgents OS: единый реестр возможностей →
автогенерация канонического текста для промпта → маршрутизация без хардкода.

Мессенджер-интеграции: в `apps/desktop/src/main/services/` есть
`messaging/` (включая тест `whatsapp-session-loss.test.ts` — устойчивость
WhatsApp-сессий) и `browser/` (`connected-sites.ts`,
`browser-profiles-service.ts`) **[VERIFIED]**. Продуктово заявлены
«personal agents for your messaging apps, tools and services»
**[DOCUMENTED: README]**.

### 4.5. Контекст и память

Память сессий в `abacusai-bot` — это не vector store, а дисциплина
контекста: spill выносит громоздкий вывод инструментов на диск, оставляя
модели ограниченные выдержки; compaction pruning удаляет объёмный старый
вывод до суммаризации; `agui/bounded.ts` ограничивает очереди событий
интерфейса (AG-UI — протокол стриминга agent↔UI, реализован в
`packages/agent/src/agui/`: `wire.ts`, `emit.ts`, `queue.ts`, `channel.ts`)
**[VERIFIED]**. Персистентность сессии — `thread-store` в сервисах desktop;
атомарная запись — `atomic-file.ts` (и его тест) в `packages/agent/src/`
**[VERIFIED]**. Никакой экзотики: PostgreSQL нет, всё локально — что
идеально совпадает с local-first-ограничениями SuperAgents OS.

### 4.6. Права доступа и автономность

`docs/permissions.md` задаёт три режима сессии: **Default** (правки файлов
— спросить; shell — спросить, внутри sandbox), **Auto-Accept** (применять
внутри workspace; shell — всё равно спросить), **Plan** (только план)
**[VERIFIED]**. Режим сохраняется при переключении разговоров. Вместе с
guardrails «read-before-edit» это даёт трёхуровневую модель автономности —
точно та ось «supervised ↔ autonomous», которая в SuperAgents OS размечена
контрактами `approval.ts`, `approval-service.ts`,
`approval-execution-bridge-service.ts` и
`autonomy-runner.ts`/`autonomy-orchestrator.ts`. CHANGELOG показывает и
продуктовую эволюцию автономных сценариев: Routines, Artifacts
(отчёты/дашборды/диаграммы/«small working tools» с версионированием),
Library (единый каталог connectors, messaging, MCP-серверов, skills и
tools), компаньон в Mac notch / у системных часов Windows **[VERIFIED:
CHANGELOG.md, раздел Unreleased]**.

### 4.7. simless: UI как наблюдаемое состояние агента

`simless` решает проблему «агент не видит экран»: инструмент рендерит
реальные SwiftUI-экраны **нативно на Mac как невидимый host**, без загрузки
Simulator, и отдаёт агенту **compact accessibility tree** — «about 150
tokens per screen» — с координатами, трейтами, значениями контролов и
проверками доступности (например, «tap target 338×34 is smaller than
44×44»); PNG рендерится только по запросу; hot-reload отредактированного
view ≈ 2 секунды; несколько агентов работают параллельно на одном Mac
**[DOCUMENTED/VERIFIED: README с примером вывода]**. Репозиторий активен
(коммит 13.12.2026), Apache-2.0. Для SuperAgents OS ценен не Swift-код, а
паттерн: **сжатое дерево доступности как стандартизованное наблюдение UI
для агента** — дешёвая альтернатива скриншотов, применимая к собственным
React-панелям и к browser-use-агентам (раздел 9, трек E).

### 4.8. Планирование и декомпозиция

Механизмы планирования, декомпозиции задач и мультиагентного взаимодействия
DeepAgent в открытый доступ не выложены: README репозитория `DeepAgent`
перечисляет возможности («automating all kinds of work», agentic
browsing/listening/coding CLI и editor), но кода нет **[VERIFIED]**. Всё,
что SuperAgents OS может взять в этом направлении у Abacus.AI, — косвенные
артефакты: модельные карточки Smaug (как обучается «runaway reasoning
suppression», раздел 6.1) и логи Terminal-Bench (как выглядят многочасовые
агентные трассы: медиана 78 шагов на задачу без инфраструктурных сбоев —
**[DOCUMENTED vendor claim]**).

---
## 5. Infrastructure & Engineering

### 5.1. API и SDK

Официальный Python SDK — `abacusai/api-python` (PyPI: `abacusai`,
актуальная версия 1.4.126, лицензия MIT) **[VERIFIED: клон + PyPI JSON]**.
Это автогенерированный клиент: 433 `.py`-файла, единая точка входа `from
abacusai import ApiClient; client = ApiClient('YOUR_API_KEY')`;
документация — на GitHub Pages (`abacusai.github.io/api-python`). Состав
модулей показывает поверхность закрытой платформы: `abacus_api.py`,
`agent.py`, `agent_chat_message.py`, `ad_template.py` и т.д. — то есть
**агентная функциональность платформы доступна наружу только через этот
API** **[VERIFIED: список файлов]**. Для SuperAgents OS это определяет
единственно возможную форму интеграции с закрытым ядром Abacus.AI: WRAP
через HTTP API, без надежды перенести внутренние механизмы. Репозиторий
`notebooks` дополняет SDK how-to ноутбуками по работе с API **[DOCUMENTED:
README]**, а `streaming-javascript` — встраиваемой JS-библиотекой для
streaming-приложений платформы **[DOCUMENTED]**.

### 5.2. CLI и дистрибуция

Продуктовая линейка Abacus AI Agent документирована в README
`abacusai-desktop`: VS Code-расширение (Marketplace + Open VSX),
терминальный `abacusai` CLI и Desktop-приложение — «with the same account
and conversation history» **[DOCUMENTED]**. Исходный код
CLI/расширения/desktop-агента закрыт: в `abacusai-desktop` пять файлов
(README, CI, логотип) **[VERIFIED]**. Дистрибуция организована как
electron-builder feed:
`deepagent-releases/stable/{linux,darwin,win32}/{arm64,x64,ia32}/latest.json`
— машиночитаемые манифесты автообновления **[VERIFIED: дерево файлов]**.
Для SuperAgents OS важно само существование паттерна «один агент — три
интерфейса (IDE, CLI, GUI) с общей историей», но переносить здесь нечего,
кроме идеи.

### 5.3. Execution environments и runtime

Открытый runtime-инжиниринг сосредоточен в `abacusai-bot`. Три процесса
(раздел 4.2), sandbox для shell-команд (`docs/permissions.md`: команды
выполняются «inside the sandbox»), браузерные профили и connected-sites как
управляемая среда (`apps/desktop/src/main/services/browser/`), и
тест-раннер как инструмент агента (`extensions/test-runner.ts`,
регистрируемый через `pi.registerTool`) — полный набор сред исполнения для
кода, shell и браузера **[VERIFIED]**. Обновления — через выделенный
workspace `apps/updater`: «The experience builder, change classifier, and
read-only TUF update repository» **[VERIFIED: описание пакета в
package.json]**, то есть обновления защищены TUF-моделью доверия, а
классификация изменений («experience builder») вынесена в отдельный
классификатор.

### 5.4. Task orchestration, observability, качество

Оркестрация задач в `abacusai-bot` — продуктовая (Routines, сессии, фоновые
инструменты), не фреймворковая: каждый агент живёт в своём child-процессе,
координатор верхнего уровня в открытом коде отсутствует — сознательное
упрощение «personal agents» **[INFERRED]**. Наблюдаемость: бюджеты и
расходы как первоклассные сущности (`extensions/budgets.ts`,
`spend-governor.ts`), ограниченные очереди событий AG-UI, аналитика
уведомлений в компаньоне у notch. Инженерное качество среды высокое и
верифицируемо: pnpm workspace + Turborepo, oxlint/oxfmt (быстрые
Rust-линтеры), lefthook, knip (детектор мёртвого кода), e2e-тесты, тестовые
двойники `fake-pi.ts`/`fake-mcp-server.ts` в отдельном пакете
`test-support` **[VERIFIED: конфигурационные файлы и дерево]**. Паттерн
«test-support как отдельный пакет с фейковым model provider» — образец
детерминированного тестирования стохастических агентов, прямо применимый в
SuperAgents OS (где уже есть `golden-scenarios.test.ts` в kernel).

### 5.5. Evaluation и benchmarking

Оценочная инфраструктура — самое последовательное направление Abacus.AI.
Открыты: логи Terminal-Bench-прогонов DeepAgent (2.7 ГБ в
`deepagent-desktop-terminal-bench-results`, плюс поддерживаемый
`abacusai-terminal-bench-leaderboard`) **[VERIFIED]**; `LiveCodeBench` —
«Holistic and Contamination Free Evaluation of Large Language Models for
Code» с периодическим обновлением задач **[DOCUMENTED: README]**;
инструменты контроля контаминации (`to-the-cutoff`, ICLR 2024, arXiv
2310.10628; `detect-pretrain-code-contamination`) **[DOCUMENTED]**; форки
`lm-evaluation-harness` (+`-hf`) как стандартный прогонщик **[VERIFIED:
листинг]**. Отдельно — исследовательские бенчмарки собственной методологии:
NoLiMa (раздел 6.3) и xai-bench. Внутренние бенчмарки модельной линейки
(AutomationBench, NL2Repo-Bench, LiveBench Agentic Coding) опубликованы как
результаты на abacus.ai/open-source, при этом «Base DeepSWE, NL2Repo-Bench
and AutomationBench scores are vendor-reported; the rest were run by
Abacus.AI under the same harness» **[VERIFIED: цитата со страницы]** — то
есть организация сама размечает, каким цифрам доверять больше.

### 5.6. Управление моделями и большие контексты

Инфраструктура обучения/сервинга — это форки стандартного стека (vllm,
sglang, DeepSpeed, peft, transformers, xformers, llama.cpp) и docker-образ
`gh200-llm` для GH200 **[VERIFIED]**. Практические рецепты контекста
открыты в `Long-Context` (Giraffe: линейное масштабирование RoPE + IFT,
обучающие и оценочные скрипты, веса на HF) и `EasyContext` (1M токенов без
аппроксимаций на 8–16 A100, `train.py` < 200 строк: sequence parallelism,
DeepSpeed ZeRO-3 offload, FlashAttention с fused cross-entropy, activation
checkpointing) **[VERIFIED: README + деревья файлов]**. Важно, что
Smaug-модели 2026 сохраняют совместимость с базовыми стеками сервинга: «any
serving stack that runs DeepSeek V4 Flash runs Smaug Flash unmodified»
**[DOCUMENTED]** — значит, для потребителя моделей (каковым является
SuperAgents OS) никакой специальной инфраструктуры не требуется.

### 5.7. Механизмы, применимые без переноса платформы

Суммирую инженерное ядро, извлекаемое из экосистемы целиком, без принятия
закрытой платформы: (1) каталог middleware вокруг agent loop; (2) модель
изоляции «один агент — один процесс»; (3) дисциplina контекста
spill/compaction; (4) декларативный реестр коннекторов с автогенерацией
промпта; (5) права доступа из трёх режимов + guardrails; (6)
TUF-обновления; (7) тестовые двойники агента; (8) внешние бенчмарки как
артефакты. Всё перечисленное — малые по площади паттерны, не требующие ни
серверной инфраструктуры, ни смены стека: это то, что SuperAgents OS может
заимствовать инкрементально **[INFERRED]**.

---

## 6. Research Technologies

### 6.0. Текущий фокус исследований

Страница abacus.ai/open-source формулирует фокус дословно: «Today our focus
is fine-tuning frontier open-weight models into reliable AI agents» и
описывает единую методологию: «human-curated, real-world agentic traces
combined with synthetic data grounded in hard examples» **[DOCUMENTED,
получено 15.12.2026]**. Это важный сигнал: организация сместилась от
«больших бенчмарк-моделей» (Smaug-72B, 2024) к **надёжности агентных
циклов** — теме, прямо пересекающейся с SuperAgents OS.

### 6.1. Smaug-линейка 2026: Flash, Mini, Agentic

**Smaug Flash** — «the workhorse»: агентный fine-tune DeepSeek V4 Flash для
непрерывно работающих enterprise-агентов: «loops that stay alive for hours,
carry a long context from step to step, and spend most of their tool calls
outside code». Технически интересно ограничение адаптации: «Only the
attention factor matrices are adapted — three LoRA adapters merged as full
deltas — so the weights load exactly like the official release, with the
same 1M-token context». Заявленные приросты над базой: +14.3 LiveBench
agentic coding, +13.7 AutomationBench, +19.1 NL2Repo-Bench; «leads Claude
Sonnet 5 on every benchmark we compared» (последнее — vendor claim)
**[DOCUMENTED]**.

**Smaug Agentic** — масштабная демонстрация рецепта: агентный supervised
fine-tune Kimi K3, «trained on filtered multi-turn, tool-using coding
trajectories with reasoning tokens masked from the loss» — маскирование
reasoning-токенов из лосса подавляет runaway reasoning при сохранении
обычной делиберации. Заявленные результаты: GPQA Diamond 94.1 (vs 93.5),
DeepSWE 69.9 (vs 67.5), SciCode 60.8 (vs 58.7), LiveBench Agentic Coding
64.6 (vs 62.2); и главное для агентов — «across 113 agentic coding tasks
and more than seven hours of continuous work it ran a median of 78 agent
steps per task with no infrastructure errors and no timeouts»
**[DOCUMENTED]**. **Smaug Mini** — компактная мультимодальная модель на
Qwen3.8 27B.

Переносимый смысл для SuperAgents OS не в коде, а в факте: существуют
открытые веса, дообученные именно под длинные инструментные циклы
(анти-спин, устойчивость к длинному контексту между шагами). Это прямой
кандидат в модельный пул провайдеров SuperAgents OS (трек D раздела 9),
особенно для Autonomy Runner'а.

### 6.2. Long-Context / Giraffe

Репозиторий `Long-Context` (2023) — проект Giraffe: систематические
эксперименты по расширению контекста Llama с RoPE. Выводы README: линейная
интерполяция — самый робастный подход; масштаб N не даёт N-кратного
контекста (scale 16 практически работает до ~16k, не до 32k); IFT
(instruction fine-tuning на Vicuna + LoRA) улучшает длинноконтекстное
качество; обученные веса выложены
(`abacusai/Giraffe-v1-delta-13b-scaled-16`), оценка — WikiQA в двух версиях
(Free-Form и Altered-Numeric) с метрикой «Presence Accuracy» **[VERIFIED:
README + `python/eval/wikiqa/run_inference_WikiQA.py`,
`compute_metrics_WikiQA.ipynb`, `python/train/finetune_context.py`]**.
Сегодня это в первую очередь методологический артефакт: оценка длинного
контекста должна быть отдельной дисциплиной, а не строчкой в спецификации
модели.

### 6.3. NoLiMa: оценка без буквальных совпадений

NoLiMa («Long-Context Evaluation Beyond Literal Matching», arXiv
2502.05167, Modarressi et al., ICML 2025) расширяет needle-in-a-haystack:
вопросы и «иголки» имеют минимальное лексическое пересечение, поэтому поиск
требует ассоциативного, а не строкового извлечения. Вывод статьи:
производительность моделей резко падает с длиной контекста, даже с
reasoning-усилителями; цитата аннотации: «We publicly release the dataset
and evaluation code» **[VERIFIED: страница arXiv, цитата]**. Расположение
репозитория кода в организации `abacusai` не обнаружено (в листинге 38
репозиториев его нет) — **[UNKNOWN]**; датасет на HF в быстрой проверке
тоже не найден. Для SuperAgents OS это методология, а не датасет: тесты
Wiki-Brain/Graph-ретрива и RAG должны включать задачи **без** лексического
пересечения запроса и факта, иначе Evaluation Engine меряет string
matching, а не память.

### 6.4. EasyContext

`EasyContext` — «Memory optimization and training recipes to extrapolate
language models' context length to 1 million tokens, with minimal
hardware», без новых идей: sequence parallelism + ZeRO-3 offload +
FlashAttention (+fused cross-entropy) + activation checkpointing; 700K на 8
A100 (7B), 1M на 16 A100 (13B), полная точность (full finetuning, full
attention, full sequence length) **[VERIFIED: README, `train.py`,
`train_scripts/*.sh`]**. Для SA OS — теоретический интерес (своих
GPU-тренировок нет), но практический вывод есть: длинный контекст в
open-source достижим без исследовательского бюджета, значит выбор «держать
всю память сессии в контексте» vs «RAG» можно решать экономически.

### 6.5. Smaug DPOP (2024)

Репозиторий `smaug` — релизная витрина Smaug-72B-v0.1 (первая открытая
модель со средним >80% на HF Open LLM Leaderboard) и Smaug-34B; техническая
база — DPOP (DPO-Positive, arXiv 2402.13228): на датасетах с малой
edit-distance между предпочтённым и отвергнутым ответами (математика)
стандартный DPO-лосс способен **снижать** вероятность предпочитаемого
класса; DPOP это исправляет. Репозиторий содержит README, datasheet и
лицензию Apache-2.0, кода обучения нет; датасеты выложены на HF
(`ARC_DPO_FewShot`, `HellaSwag_DPO_FewShot`, `MetaMath_DPO_FewShot`)
**[VERIFIED: файлы репозитория; DOCUMENTED: статья]**.

### 6.6. Прочие исследовательские артефакты

`SystemChat`/`SystemChat-1.1` — датасеты системных промптов и диалогов в
операционных средах (заявлялся как крупнейший на момент релиза); полезен
для бенчмаркинга system-prompt-инжиниринга в SA OS **[DOCUMENTED: HF]**.
`Smaug-Decisions-Mobile` — «state-of-the-art audio decisions in a 4B model
that also sees and reads, running offline on phones»
(аудио+изображение+текст, фиксированные варианты ответа; LiteRT-вариант)
**[DOCUMENTED: README]**. `xai-bench` (NeurIPS 2021) — синтетический
бенчмарк feature attribution; `ForecastPFN` (arXiv 2311.01933) — zero-shot
прогнозирование на синтетически обученном PFN; оба — предметно далёкие от
SuperAgents OS. Линейка детекторов (AI-Text-Detector E4B/35B,
AI-Image-Detector, Toxicity-Perspective) и Humanizer/Uncensored-варианты —
отражение продуктовой стратегии, для SA OS не релевантны **[INFERRED]**.

### 6.7. Синтез

Из исследовательского портфеля для SuperAgents OS извлекаются три вещи: (1)
**методология оценки** — NoLiMa-принцип (тесты без буквальных совпадений) +
дисциплина контроля контаминации (to-the-cutoff/detect-pretrain) для
Evaluation Engine; (2) **готовые открытые веса** Smaug-линейки как
кандидаты в пул моделей для долгих миссий; (3) **доказанный практикой
факт**, что агентная надёжность (анти-спин, устойчивость 7+ часов, 78 шагов
медианно) достижима дообучением, а не только промптингом — это ориентир для
будущих экспериментов SA OS с собственными agent-моделями.

---
## 7. Architecture Comparison

### 7.0. Верифицированный срез SuperAgents OS

Для честного сопоставления архитектура SuperAgents OS зафиксирована по коду
репозитория `egilyad/ai-os-new` (v4.5.0, MIT, коммит 15.12.2026)
**[VERIFIED]**. Технологический стек: React ^19.2.5, Vite ^8.1.6,
TypeScript ~6.0.2, Zustand ^4.5.7, Dexie ^4.4.2 (IndexedDB), Zod, TipTap,
Monaco, @xyflow/react, vis-network, Orama, Mermaid, groq-sdk,
@google/generative-ai **[VERIFIED: package.json]**. Слои (README_EN): UI
Layer (React+Zustand) → **EventBus** → Kernel Layer (SystemKernel,
EventBus, Container, Bootstrap, KeyService, RouterService, MemoryService,
RotationService, AdvisorService, ToolService, Contracts 96+, Events 216+) →
Infrastructure Layer (LLM-адаптеры OpenRouter/Gemini/Groq/NVIDIA, Web
Workers `memory.worker`/`sandbox.worker`, Dexie). Декларированные паттерны:
reducer-ядро (все мутации через чистую `reduce()`), event sourcing,
сервис-ориентированность **[VERIFIED: README_EN]**. Ядро:
`src/kernel/container.ts` — DI-контейнер с `register`/`registerFactory`
(ленивый singleton)/`registerTransient`/`override`, графом зависимостей
(`recordDependency`, B-06) и TTL на повтор неудачной фабрики (5 c);
`src/kernel/events/event-bus.ts` — строгий singleton `export const eventBus
= new EventBus(true)` с EventValidators, DeadLetterQueue, TraceContext и
санитайзингом **[VERIFIED: исходники; описание также в
`src/components/WikiPanel/wiki-components.ts`]**. В kernel: `agents/` (16
специализированных агентов + `registry.ts`), `contracts/` (96+ контрактов,
включая `agent-runtime.ts`, `agent-middleware.ts`, `agent-mailbox.ts`,
`a2a.ts`, `autonomy.ts`, `auto-debate.ts`, `auto-swarm-builder.ts`,
`browser-harness.ts`, `budget-guard.ts`, `approval.ts`), `services/` (сотни
сервисов: `agent-execution-service.ts`, `agent-project-runtime.ts`,
`agent-runtime/`, `autonomy-orchestrator.ts`, `agems-*` —
approval/audit/budget/catalog/meeting/skill-lifecycle/task,
`approval-execution-bridge-service.ts`, `agent-marketplace.ts`,
`agent-journal-service.ts`, `agent-health-monitor.ts` и др.) **[VERIFIED:
дерево src/kernel]**. Панели: 150+ компонентов, включая
DebatePanel/DebateLive/DebateRuntimePanel/DebateResearch, CouncilPanel,
GoTDeliberationPanel, BayesianJudgePanel, BlindEvalPanel, CalibrationPanel,
WikiPanel, GraphStudioPanel, KnowledgeGraphView, MCPPanel, GeminiResearch,
AgentsPanel, AutonomyPanel, BudgetPanel, GuardrailsPanel, FleetPanel
**[VERIFIED: дерево src/components]**. Серверная часть — лёгкие
Node-сайскары `server/*.mjs`: `browser-sidecar.mjs` (+url-guard),
`code-runner-sidecar.mjs` (+policy), `sync-server.mjs`,
`heartbeat-loop.mjs`, `tasks-router.mjs`, `write-queue.mjs`, `ws-auth.mjs`,
`sse-replay.mjs`, `autocycle-guard.mjs` **[VERIFIED]**. Документация:
встроенная Wiki (819 документов в `docs/**`), `llms.txt`,
`docs/manifest.json` **[VERIFIED]**.

Плотность реализации по направлениям (grep по src, число файлов): debate
899, memory 563, runtime 471, graph 409, context 380, research 320, mission
222, wiki 176, mcp 159, skill 156, capability 105, gateway 59, evaluation
55 **[VERIFIED]**. Это снимок фактической реализации, а не заявлений.

### 7.1. Сопоставление по направлениям

**1. Agent Runtime.** SA OS: контракты `agent-runtime.ts`, сервисы
`agent-execution-service.ts`/`agent-project-runtime.ts`, reducer-ядро, Web
Worker'ы; агенты — декларативные персоны в kernel-реестре. Abacus: agent
loop в `pi` (внешний), а вокруг — детерминированные middleware (timeouts,
stuck-guard, verify-loop, spend-governor). Различие принципиальное: у SA OS
runtime — часть ядра с event sourcing; у Abacus — внешний харнесс,
декорируемый расширениями. Чего не хватает SA OS: явно не хватает слоёв
жёсткого контроля цикла (таймауты инструментов, анти-спин, починка вывода).
Заимствовать: паттерн декорирования инструментов (`withTimeout(tool):
ToolDefinition`); подключать — через существующий контракт
`agent-middleware.ts` без смены архитектуры. Адаптер не нужен, нужен
внутренний модуль. **[INFERRED]**

**2. Multi-Agent Coordination.** SA OS: `agent-mailbox.ts`, `a2a.ts`,
Fleet, Council, topology, `auto-swarm-builder.ts`,
`agent-channel-service.ts` — богатая координация. Abacus: мультиагентности
в открытом коде нет; каждый агент изолирован в своём процессе/сессии. SA OS
объективно впереди; заимствовать нечего, но полезна дисциплина «один агент
= один процесс» как опция изоляции для недоверенных долгих миссий.
**[INFERRED]**

**3. Mission Orchestration.** SA OS: `agems-task-service.ts` + `agems-*`
(governance-контур миссий), `autonomy-orchestrator.ts`,
`autonomy-runner.ts`. Abacus: продуктовые Routines и фоновые инструменты
(`extensions/background.ts`, `forever/`). Чего не хватает SA OS: формата
«рутина» как персистентного, переживаемого перезапуск шаблона поведения — у
SA OS миссии богаче, но это ближе к автозапуску сессий. Паттерн к
заимствованию: декларативное описание рутины + её живой статус в UI-рельсе.
**[INFERRED]**

**4. Memory Architecture.** SA OS: MemoryService, `memory.worker`,
Dexie-персистентность сессий/ключей/памяти/трейсов. Abacus: память =
дисциплина контекста (spill, compaction, thread-store, atomic-file).
Подсистемы разного класса; недостающее звено SA OS — не «ещё одна БД», а
**менеджер границ контекста** (см. направление 13). Паттерн к
заимствованию: атомарная запись и «тред как единица хранения».
**[INFERRED]**

**5. Knowledge Graph.** SA OS: GraphStudioPanel, KnowledgeGraphView,
@xyflow, vis-network, Orama-поиск. Abacus: открытых аналогов нет.
Переносить нечего — REJECT по заимствованию; SA OS здесь самодостаточен.
**[VERIFIED: отсутствие в листинге организации]**

**6. Capability Registry.** SA OS: реестр агентов
(`kernel/agents/registry.ts`), `agent-marketplace.ts`,
PluginMarketplacePanel, contracts (`agent-registry-query.ts`). Abacus:
`packages/connectors` — реестр с декларативными дескрипторами (`routes`,
`kind: platform` + `via`, `connectable`) и автогенерацией текста промпта из
реестра (`describe.ts`), спроектированной под prompt cache. Чего не хватает
SA OS: генерации канонического описания реестра для промптов из единого
источника истины. Это лучший кандидат на ADAPT в направлении. **[INFERRED]**

**7. Skills.** SA OS: `agems-skill-lifecycle.ts`, регистрация skills в
Agent System (README: «Skills registration ✅»). Abacus: Library (каталог
connectors+messaging+MCP+skills+tools) и `pi`-навыки. Сопоставимо по
замыслу; заимствовать паттерн «единая библиотека возможностей» с поиском.
**[INFERRED]**

**8. Tool / MCP integrations.** SA OS: ToolService, MCPPanel
(+MCPEditorModal/MCPServerCard), `server/tasks-router.mjs`,
browser-sidecar. Abacus: `mcp/index.ts` в агенте, `mcp-browser-server`
(MCP-обёртка над браузером), форк `mcp-use` (Python — для SA OS
нерелевантен). Паттерн к заимствованию: экспонирование собственного
браузерного окружения как MCP-сервера — прямое усиление browser-use
направления SA OS. **[INFERRED]**

**9. Research Engine.** SA OS: ResearchAgent, GeminiResearch,
DebateResearch, встроенная research library (docs/research с источниками и
вложениями). Abacus: закрытый DeepAgent; открытых механик нет. REJECT
заимствование; SA OS самодостаточен. **[VERIFIED]**

**10. Debate & Synthesis.** SA OS: 899 файлов (Debate arena, Council, GoT,
BayesianJudge, AdversarialSource, Credibility, BlindEval). Abacus: ноль
открытых. REJECT; здесь Abacus.AI мог бы учиться у SA OS, а не наоборот.
**[VERIFIED]**

**11. Evaluation Engine.** SA OS: BlindEvalPanel, CalibrationPanel,
DriftDetectorPanel, golden-scenarios, ab-test-service. Abacus: культура
внешних бенчмарков (Terminal-Bench, LiveCodeBench, NoLiMa, контаминация).
Чего не хватает SA OS: внешнего, воспроизводимого контура оценки агентов и
методологии «без буквальных совпадений» (NoLiMa-принцип) для тестов
ретрива. ADAPT методологию; WRAP — сами бенчмарки как данные. **[INFERRED]**

**12. Execution Gateway.** SA OS: `code-runner-sidecar` +
`code-runner-policy`, browser-sidecar, approval-сервисы, write-queue.
Abacus: 3-процессная изоляция, sandbox, права из трёх режимов, guardrails
read-before-edit. Чего не хватает SA OS: формализованных режимов сессии
(Default/Auto-Accept/Plan) и «read-before-edit» как свойства шлюза, а не
отдельного UI. ADAPT. **[INFERRED]**

**13. Context Management.** SA OS: BudgetPanel, контекстные сервисы,
SSE-replay. Abacus: spill + compaction pruning + bounded AG-UI-очереди. Это
самое очевидное пересечение «недостающего у SA OS ↔ лучшего у Abacus»:
менеджер контекста, который физически ограничивает, что попадает в окно
модели. ADAPT (трек B раздела 9). **[INFERRED]**

---

## 8. Матрица ADOPT / ADAPT / WRAP / STUDY / REJECT

| # | Компонент Abacus.AI (репозиторий/файл) | Техническая идея | Аналог в
SuperAgents OS | Рекомендация |
|---|---|---|---|---|
| 1 | `abacusai-bot` `extensions/tool-timeouts.ts` | Декоратор
`withTimeout(tool)` вокруг каждого инструмента | `ToolService` без сквозных
таймаутов | **ADOPT** |
| 2 | `extensions/stuck-guard.ts` | Детектор спина/зависания цикла агента |
`agent-health-monitor.ts` (без анти-спин эвристики) | **ADOPT** |
| 3 | `extensions/spill.ts` | Большой вывод инструментов → диск + bounded
excerpts | нет прямого аналога | **ADOPT** |
| 4 | Guardrails «read-before-edit» (`docs/harness.md`) | Запрет правки
файла, не прочитанного ранее | `code-runner-policy.mjs`, approval-сервисы |
**ADOPT** |
| 5 | `extensions/` compaction pruning | Срезание объёмного старого вывода
до суммаризации | context-сервисы без pruning | **ADAPT** |
| 6 | Agent child process per session (`docs/architecture.md`) | Изоляция
агентов процессами, NDJSON stdio | server-сайскары как процессы | **ADAPT**
|
| 7 | `docs/permissions.md` | Режимы Default / Auto-Accept / Plan + sandbox
| `approval*`-сервисы, `autonomy-runner` | **ADAPT** |
| 8 | `connectors/src/describe.ts` + `registry.ts` | Реестр возможностей →
автотекст промпта (prompt-cache-aware) | Capability Registry (registry.ts,
marketplace) | **ADAPT** |
| 9 | `simless` | UI как compact accessibility tree (~150 токенов) |
KnowledgeGraphView (визуализация, не наблюдение) | **ADAPT** |
| 10 | `agui/bounded.ts` + AG-UI | Ограниченные очереди стриминга agent↔UI
| EventBus + `sse-replay.mjs` | **ADAPT** |
| 11 | Smaug Flash / Smaug Agentic (HF `abacusai`) | Открытые веса для
длинных агентных циклов, 1M контекст | LLM-адаптеры
(OpenRouter/Gemini/Groq) | **WRAP** |
| 12 | `api-python` (PyPI `abacusai`) | Платформенное API
агентов/артефактов | внешние провайдеры через адаптеры | **WRAP** |
| 13 | `abacusai-bot` целиком | Готовое приложение-агент для мессенджеров |
нет (SA OS не мессенджер-агент) | **WRAP** (мост, не встраивание) |
| 14 | NoLiMa (arXiv 2502.05167) | Оценка длинного контекста без literal
matching | Evaluation Engine (BlindEval, Calibration) | **STUDY** |
| 15 | `LiveCodeBench`, `to-the-cutoff`,
`detect-pretrain-code-contamination` | Живые бенчмарки + контроль
контаминации | golden-scenarios | **STUDY** |
| 16 | Рецепт Smaug-линейки (masked reasoning loss, LoRA attention factors)
| Обучение надёжности агентного цикла | собственные модели SA OS (будущее)
| **STUDY** |
| 17 | `deepagent-desktop-terminal-bench-results` | Логи многочасовых
агентных трасс (78 шагов медиана) | AgentJournalPanel | **STUDY** |
| 18 | `apps/updater` (TUF) | Доверенные автообновления desktop-приложения
| нет (web-first) | **STUDY** (если появится distributable) |
| 19 | Форки инференс-стека: `vllm`, `sglang`, `llama.cpp`, `xformers`,
`transformers-bloom-inference` | Сервинг моделей | не нужно (browser-first)
| **REJECT** |
| 20 | Форки обучения: `DeepSpeed`, `peft`, `transformers`, `merlin-core`,
`Transformers4Rec` | Тренировочные библиотеки | нет GPU-тренировок |
**REJECT** |
| 21 | `lm-evaluation-harness` (+`-hf`) | Прогон LM-бенчмарков извне |
внутренний Evaluation Engine | **REJECT** |
| 22 | `airbyte` | Data pipelines | Dexie-слой SA OS | **REJECT** |
| 23 | DeepAgent / Abacus AI Desktop / ChatLLM (закрытые) | Закрытый agent
core | собственный runtime | **REJECT** (только API) |
| 24 | `mcp-use` (форк, Python) | MCP-клиент для LLM | MCPPanel + TS SDK |
**REJECT** (стек TS) |
| 25 | `streaming-javascript` | Встраивание приложений Abacus | нет |
**REJECT** |
| 26 | `xai-bench`, `ForecastPFN` | Предметные бенчмарки XAI/forecasting |
нет | **REJECT** |
| 27 | `gh200-llm` | Docker для GPU-кластера | нет | **REJECT** |
| 28 | `Puzzle-Generator-and-Solver`, `min-tfs-client`,
`flake8-obey-import-goat`, `intraprocessing_debiasing`, `merlin-core` |
Утилиты/наследие | нет | **REJECT** |

Итого: **4 ADOPT, 6 ADAPT, 3 WRAP, 5 STUDY, 10 REJECT**. Логика вердиктов:
ADOPT — механика включается в существующие контракты SA OS без
архитектурных изменений; ADAPT — паттерн переносится с адаптацией к
Kernel→Services→Panels и Dexie; WRAP — использование только как внешней
системы по API; STUDY — источник методологии, внедрять после анализа;
REJECT — не соответствует стеку, лицензионной модели или назначению
SuperAgents OS.

---

## 9. Integration Architecture

### 9.1. Ограничения, принятые как рамка

Интеграция проектируется строго внутри верифицированной архитектуры
SuperAgents OS: React 19 / Vite 8 / TypeScript 6; Zustand-сторы и Dexie
(IndexedDB) как персистентность; Kernel → Services → Panels; EventBus как
единая внутренняя шина (строгий singleton); DI-контейнер с ленивыми
`registerFactory`; local-first (данные остаются на машине); существующие
подсистемы Assistant, Wiki-Brain, Graph, Debate не заменяются. Тяжёлая
серверная инфраструктура не добавляется: всё новое — это модули kernel и
сервисы, регистрируемые в Container, плюс опциональное переиспользование
существующих `server/*.mjs`-сайскаров **[VERIFIED ограничения; INFERRED
рамка]**.

### 9.2. Пять треков интеграции

**Трек A — AgentLoopMiddleware (из ADOPT #1–2, #4).** В kernel добавляется
стандартная цепочка декораторов вокруг вызова инструментов в
`agent-execution-service`. Каждый инструмент оборачивается по образцу
`withTimeout`, цикл агента проходит через stuck-guard (эвристики повторов
одинаковых вызовов), а write-инструменты — через guardrail
read-before-edit. Регистрация — обычным `container.registerFactory`,
интеграция с событиями — через EventBus (события таймаута/спина попадают в
AgentJournalPanel). Интерфейс концептуально таков:

```ts
// концептуальный контракт (по образцу ToolDefinition из abacusai-bot)
interface ToolMiddleware {
  readonly id: string;
  wrap<T extends ToolDefinition>(tool: T): T; // декоратор, не обёртка-хаб
}
// цепочка применяется в agent-execution-service:
const hardened = [timeoutGuard, stuckGuard, readBeforeEdit, spendGovernor]
  .reduce((tool, mw) => mw.wrap(tool), baseTool);
```

**Трек B — ContextGate (из ADOPT #3, ADAPT #5, #10).** Между llm-адаптерами
и сервисами чата встаёт менеджер границ контекста по образцу
spill/compaction из `abacusai-bot`: вывод инструмента свыше порога
(например, 8 КБ) записывается в Dexie/OPFS, модели отдаётся выдержка +
ссылка на spill-запись; перед суммаризацией сессии старый объёмный вывод
вырезается. Ограниченные очереди событий (образец — `agui/bounded.ts`)
защищают стриминг в UI; в SA OS это ложится на EventBus + `sse-replay.mjs`.
Это прямое усиление Context Management без новых хранилищ.

**Трек C — Capability Registry с автогенерацией промпта (ADAPT #8).**
Единый реестр возможностей SA OS (агенты, панели, tools, MCP-серверы,
skills) дополняется генератором `describe`-текста по образцу
`packages/connectors/src/describe.ts`: из декларативного дескриптора
(routes, kind, via, connectable) собирается канонический, статичный между
рендерами текст для промпта — статичность важна для prompt-кэша
провайдеров. Реестр становится единственным источником истины для
Assistant-маршрутизации (у SA OS уже есть `panel-actions-catalog.ts` в
Assistant — трек C обобщает его до kernel-сервиса).

**Трек D — Smaug как провайдер (WRAP #11).** Smaug Flash/Agentic
подключаются через существующий адаптер OpenRouter (или нативный API Abacus
через `api-python`-совместимый HTTP) как модели для Autonomy Runner и
долгих миссий: их заявленный профиль (часовые циклы, анти-спин, 1M
контекст) совпадает со сценариями `autonomy-orchestrator`. Никакого кода
Abacus не переносится — только конфигурация провайдера и, при желании,
карточка модели с предупреждением о vendor-reported бенчмарках.

**Трек E — Accessibility Observer (ADAPT #9, #8-MCP).** По образцу simless
вводится компактное наблюдение DOM-панелей: сервис строит accessibility
tree активной панели (~сотни токенов вместо скриншота) и отдаёт его агентам
browser-use/Assistant как дешёвый канал наблюдения; опционально —
экспонирование браузерного окружения как MCP-инструментов через
существующий `browser-sidecar.mjs` (по образцу `mcp-browser-server` из
abacusai-bot). Это усиливает Execution Gateway и Computer/Browser Use без
единого байта закрытого кода.

### 9.3. Целевая диаграмма

```mermaid
flowchart TB
  subgraph UI["UI Layer: React 19 + Zustand (Panels)"]
    P["Панели: Assistant, Wiki, Graph, Debate, Fleet, Autonomy"]
  end
  subgraph K["Kernel (DI Container, Event Sourcing)"]
    EB["EventBus (strict, DeadLetterQueue)"]
    AES["agent-execution-service"]
    MW["ТРЕК A: middleware-цепочка<br/>timeoutGuard → stuckGuard
→<br/>readBeforeEdit → spendGovernor"]
    TS["ToolService + skills"]
    CR["ТРЕК C: Capability Registry<br/>+ describe-генератор промпта"]
    AO["ТРЕК E: Accessibility Observer"]
    CG["ТРЕК B: ContextGate<br/>spill → Dexie/OPFS, compaction"]
  end
  subgraph INFRA["Infrastructure (local-first)"]
    LLM["LLM-адаптеры: OpenRouter / Gemini / Groq<br/>ТРЕК D: + Smaug
Flash/Agentic"]
    DEX["Dexie (IndexedDB): сессии, память, трейсы, spill"]
    SIDE["server/*.mjs: browser-sidecar,<br/>code-runner-sidecar
(+MCP-мост)"]
    WK["Web Workers: memory.worker, sandbox.worker"]
  end
  P --> EB
  EB --> AES
  AES --> MW --> TS
  AES --> CG --> LLM
  CR --> AES
  AO --> EB
  MW --> SIDE
  DEX --- CG
  WK --- DEX
```

### 9.4. Поэтапный план

Фаза 0 (анализ, без кода): прочитать
`abacusai-bot/packages/agent/src/extensions/*.ts` и
`connectors/src/{registry,describe}.ts`; составить таблицу соответствия на
контракты SA OS (`agent-middleware.ts`, `agent-runtime.ts`). Фаза 1 (трек
A, 1–2 недели): таймауты и stuck-guard как kernel-модули + события в
AgentJournal; критерий готовности — golden-тест с зависающим инструментом.
Фаза 2 (трек B): spill + compaction в существующем сервисе чата; критерий —
сессия с 50 инструментальными вызовами не раздувает промпт. Фаза 3 (трек
C+D+E): реестр-генератор, провайдер Smaug, a11y-наблюдатель. Чего
сознательно **не** делаем: не добавляем Python-сервисы (mcp-use), не
встраиваем Electron, не тащим форки инференс-стека, не заменяем
EventBus/Dexie, не строим серверную оркестрацию — всё новое живёт в kernel
и существующих сайскарах **[INFERRED: план автора]**.

### 9.5. Риски

Главный риск — лицензионно-поведенческий, а не технический: `abacusai-bot`
— MIT (паттерны переносимы свободно), `simless` — Apache-2.0 (совместима),
но дословное копирование кода между проектами всё равно следует
сопровождать атрибуцией. Второй риск — дрейф upstream: `abacusai-bot`
активно развивается (коммиты декабря 2026), паттерны стоит фиксировать в
виде спецификации, а не vendoring. Третий: любые интеграции с закрытым
ядром Abacus (трек D, API) создают внешнюю зависимость от чужого SLA — их
следует изолировать за адаптером провайдера. **[INFERRED]**

---

## 10. Top Technical Findings

### 10.1. TOP-10 технических находок

1. **Middleware-декораторы вокруг agent loop** — `withTimeout(tool)`,
stuck-guard, verify-loop, output-repair, spend-governor, budgets
(`packages/agent/src/extensions/`) — каталог готовых ответов на отказы
агентов **[VERIFIED]**.
2. **Spill + compaction pruning** — физическая дисциплина контекста:
громоздкий вывод на диск, bounded excerpts модели, срезание старого перед
суммаризацией **[VERIFIED]**.
3. **Один агент — один child-процесс** с NDJSON-stdio: рестарт агента без
разделения кучи носителя **[VERIFIED]**.
4. **Guardrails «read-before-edit»** и права из трёх режимов
(Default/Auto-Accept/Plan) — минимальная, но полная модель автономности
**[VERIFIED]**.
5. **`describe.ts`: реестр → канонический текст промпта**, спроектированный
под prompt-cache (статичный в рамках процесса) **[VERIFIED]**.
6. **simless: UI как compact accessibility tree** (~150 токенов/экран,
hot-reload ~2 c) — дешёвое наблюдение UI для агентов **[DOCUMENTED]**.
7. **MCP-browser-server** — экспонирование браузера как MCP-инструментов
агента **[VERIFIED]**.
8. **NoLiMa-методология** — оценка retrieval/контекста без лексического
пересечения запроса и факта (arXiv 2502.05167, ICML 2025) **[DOCUMENTED]**.
9. **Smaug-линейка 2026** — открытые веса, дообученные под часовые агентные
циклы (маскирование reasoning-токенов в лоссе; медиана 78 шагов/задача без
сбоев — vendor claim) **[DOCUMENTED]**.
10. **TUF-updater + test-support с fake-pi/fake-mcp-server** — доверенные
обновления и детерминированные тесты стохастических агентов **[VERIFIED]**.

### 10.2. TOP-5 архитектурных паттернов

1. «**Детерминированные проверки вокруг стохастического цикла**» — вся
надёжность агента в middleware, а не в промпте.
2. «**Процессная изоляция сессий**» — отказоустойчивость через границы
процессов, а не try/catch.
3. «**Контекст как управляемый ресурс**» — spill/compaction как бюджет, а
не надежда на большое окно.
4. «**Реестр как источник промпта**» — единственный источник истины для
возможностей, маршрутизации и текста модели.
5. «**Бенчмарк как открытый артефакт**» — оценка живёт в открытых
репозиториях и логах, а не в маркетинге.

### 10.3. TOP-5 потенциальных интеграций

1. AgentLoopMiddleware (трек A) в `agent-execution-service` — ADAPT.
2. ContextGate (трек B) перед llm-адаптерами — ADOPT/ADAPT.
3. Capability Registry + describe-генератор (трек C) — ADAPT.
4. Smaug Flash/Agentic как провайдер долгих миссий через OpenRouter-адаптер
(трек D) — WRAP.
5. Accessibility Observer + MCP-мост браузера (трек E) — ADAPT/WRAP.

### 10.4. Что изучить отдельно

`deepagent-desktop-terminal-bench-results` (анатомия реальных отказов и
длинных трасс), `abacusai-bot` целиком как эталон product-инжиниринга
агентов (особенно `agui/` и `forever/`), метод DPOP (arXiv 2402.13228) для
будущих дообучений, `SystemChat-1.1` для бенчмаркинга системных промптов,
устройство `apps/updater` (TUF) на случай дистрибутируемой сборки SA OS.

### 10.5. Что существенно усилит автономность SuperAgents OS

Комбинация треков A+B: stuck-guard и verify-loop дают «агент не крутится и
не галлюцинирует результат», а spill/compaction — «агент переживает часовые
миссии без деградации контекста». Вместе с провайдером Smaug-класса (трек
D) это закрывает три главных ограничения длинных автономных сценариев:
зависание, раздувание контекста и спин модели. Четвёртое усиление — режимы
автономности (трек из permissions) как явная политика, видимая и в UI, и в
журнале **[INFERRED]**.

---

## 11. Limitations and Unknowns

Честные границы исследования. (1) **Закрытое ядро**: механизмы DeepAgent
(планирование, декомпозиция, мультиагентность, browsing/listening) не
инспектировались — их нет в открытых репозиториях; все утверждения о них —
vendor claims **[UNKNOWN]**. (2) **Идентичность `pi`**: харнесс, на котором
построен abacusai-bot, в организации не опубликован; его API виден по
использованию (`pi.registerTool`, `ToolDefinition`), но upstream неизвестен
**[UNKNOWN]**. (3) **Дельты форков**: насколько форки (vllm, DeepSpeed,
peft и др.) отличаются от upstream, не проверялось **[UNKNOWN]**. (4)
**NoLiMa**: заявленный «dataset and evaluation code» не найден в
организации abacusai; ссылка в статье ведёт на ресурс, не инспектированный
в этой сессии **[UNKNOWN]**. (5) **Бенчмарки Smaug/DeepAgent** частично
vendor-reported (организация сама это помечает). (6) **API GitHub** был
rate-limited: метрики звёзд/форков не собирались; активность — по датам
коммитов клонов. (7) **Глубина инспекции**: abacusai-bot (4236 файлов) и
SuperAgents OS (4752 файла) осмотрены структурно и выборочно по исходникам;
построчное чтение всего кода не выполнялось. (8) **Юридическая проверка**
лицензионной совместимости не проводилась; рекомендации по копированию кода
требуют юрэкспертизы (MIT/Apache-2.0 считаются совместимыми с MIT SA OS по
общепринятой практике, но это не юридическое заключение). (9) Отчёт —
снимок на 15.12.2026: оба проекта активны, факты могли измениться.

---

## 12. Sources

**GitHub-репозитории Abacus.AI** (все клонированы и осмотрены 15.12.2026):
[abacusai-bot](https://github.com/abacusai/abacusai-bot) · [simless](
https://github.com/abacusai/simless) · [DeepAgent](
https://github.com/abacusai/DeepAgent) · [abacusai-desktop](
https://github.com/abacusai/abacusai-desktop) · [deepagent-releases](
https://github.com/abacusai/deepagent-releases) ·
[deepagent-desktop-terminal-bench-results](
https://github.com/abacusai/deepagent-desktop-terminal-bench-results) ·
[abacusai-terminal-bench-leaderboard](
https://github.com/abacusai/abacusai-terminal-bench-leaderboard) ·
[api-python](https://github.com/abacusai/api-python) ·
[streaming-javascript](https://github.com/abacusai/streaming-javascript) ·
[notebooks](https://github.com/abacusai/notebooks) · [Long-Context](
https://github.com/abacusai/Long-Context) · [EasyContext](
https://github.com/abacusai/EasyContext) · [LiveCodeBench](
https://github.com/abacusai/LiveCodeBench) · [xai-bench](
https://github.com/abacusai/xai-bench) · [ForecastPFN](
https://github.com/abacusai/ForecastPFN) · [to-the-cutoff](
https://github.com/abacusai/to-the-cutoff) ·
[detect-pretrain-code-contamination](
https://github.com/abacusai/detect-pretrain-code-contamination) ·
[gh200-llm](https://github.com/abacusai/gh200-llm) · [smaug](
https://github.com/abacusai/smaug) · [Smaug-Decisions-Mobile](
https://github.com/abacusai/Smaug-Decisions-Mobile) · [mcp-use](
https://github.com/abacusai/mcp-use) · [Puzzle-Generator-and-Solver](
https://github.com/abacusai/Puzzle-Generator-and-Solver) · [min-tfs-client](
https://github.com/abacusai/min-tfs-client) · [flake8-obey-import-goat](
https://github.com/abacusai/flake8-obey-import-goat) · форки: [vllm](
https://github.com/abacusai/vllm), [sglang](
https://github.com/abacusai/sglang), [DeepSpeed](
https://github.com/abacusai/DeepSpeed), [peft](
https://github.com/abacusai/peft), [transformers](
https://github.com/abacusai/transformers), [xformers](
https://github.com/abacusai/xformers), [llama.cpp](
https://github.com/abacusai/llama.cpp), [merlin-core](
https://github.com/abacusai/merlin-core), [Transformers4Rec](
https://github.com/abacusai/Transformers4Rec), [lm-evaluation-harness](
https://github.com/abacusai/lm-evaluation-harness),
[lm-evaluation-harness-hf](
https://github.com/abacusai/lm-evaluation-harness-hf),
[transformers-bloom-inference](
https://github.com/abacusai/transformers-bloom-inference), [airbyte](
https://github.com/abacusai/airbyte), [intraprocessing_debiasing](
https://github.com/abacusai/intraprocessing_debiasing).

**Ключевые файлы** (цитаты и инспекция):
`abacusai-bot/docs/architecture.md`, `docs/harness.md`,
`docs/permissions.md`, `CHANGELOG.md`,
`packages/agent/src/extensions/{tool-timeouts,stuck-guard,verify-loop,output-repair,spend-governor,budgets,background,edit-tool,spill}.ts`,
`packages/agent/src/agui/{bounded,wire,emit,queue,channel}.ts`,
`packages/agent/src/mcp/index.ts`,
`packages/connectors/src/{registry,describe}.ts`,
`apps/desktop/src/main/services/mcp/mcp-browser-server.ts`,
`apps/desktop/package.json`; `simless/README.md`,
`simless/Sources/simless/*` (SimulatorLane, TestEngine, RuntimeHost);
`Long-Context/python/{train/finetune_context.py,eval/wikiqa/run_inference_WikiQA.py}`;
`EasyContext/train.py`;
`api-python/abacusai/{agent.py,agent_chat_message.py}`.

**SuperAgents OS**: [egilyad/ai-os-new](https://github.com/egilyad/ai-os-new)
— `package.json`, `README_EN.md`, `README.md`, `llms.txt`,
`src/kernel/container.ts`, `src/kernel/events/event-bus.ts`,
`src/kernel/contracts/agent-middleware.ts` (и весь
`src/kernel/contracts/`), `src/kernel/services/` (agent-execution,
agent-project-runtime, autonomy-orchestrator, agems-*, approval-*),
`src/kernel/agents/registry.ts`, `src/components/` (DebatePanel,
CouncilPanel, MCPPanel, WikiPanel, GraphStudioPanel, KnowledgeGraphView,
BlindEvalPanel и др.), `server/*.mjs`, `docs/wiki/docs-index.md`.

**Публикации и внешние источники**: [
abacus.ai/open-source](https://abacus.ai/open-source) (Smaug
Flash/Mini/Agentic, методология, бенчмарки; получено 15.12.2026) · [
bot.abacus.ai](https://bot.abacus.ai/) · [deepagent.abacus.ai](
https://deepagent.abacus.ai) / [desktop.abacus.ai](https://desktop.abacus.ai)
· NoLiMa: [arXiv 2502.05167](https://arxiv.org/abs/2502.05167), ICML 2025 ·
DPOP/Smaug-72B: [arXiv 2402.13228](https://arxiv.org/abs/2402.13228) ·
Giraffe/Long-Context: [arXiv 2308.10882](https://arxiv.org/abs/2308.10882)
· ForecastPFN: [arXiv 2311.01933](https://arxiv.org/abs/2311.01933) ·
xai-bench: [arXiv 2106.12543](https://arxiv.org/abs/2106.12543) ·
to-the-cutoff: [arXiv 2310.10628](https://arxiv.org/abs/2310.10628) ·
LiveCodeBench: [livecodebench.github.io](https://livecodebench.github.io/)
· Terminal-Bench: [tbench.ai](https://www.tbench.ai/) · PyPI [`abacusai`](
https://pypi.org/project/abacusai/) · Hugging Face [`abacusai`](
https://huggingface.co/abacusai) (модели и датасеты, через HF API).
