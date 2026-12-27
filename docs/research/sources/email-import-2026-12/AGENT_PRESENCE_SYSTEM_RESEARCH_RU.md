# Agent Presence System для SuperAgents OS
## Исследование: Muse Agent Avatar → собственная система живых персонажей

**Проект:** SuperAgents OS (egilyad/ai-os-new, v4.5.0) · **Тип документа:** глубокое техническое исследование с предпроектной архитектурой
**Дата:** 2026-12-18 · **Версия:** 1.0
**Аудит кода:** реальный, по клону `github.com/egilyad/ai-os-new` (commit 167c608), 3 603 файла в `src/`, проверено тремя независимыми проходами + прямыми чтениями ключевых файлов

**Маркировка достоверности:**
- **[FACT-OS]** — подтверждено кодом SuperAgents OS (путь к файлу прилагается);
- **[FACT-EXT]** — подтверждено внешним источником (ссылка);
- **[PROPOSED]** — проектное предложение для SuperAgents OS;
- **[UNKNOWN]** — неизвестно/не раскрыто в проверенных источниках (не выдумываем);
- **[EST]** — оценка, требующая проверки прототипом.

---

## 1. Executive Summary

SuperAgents OS — событийная браузерная когнитивная ОС (React 19 + Vite + TypeScript + Zustand + Dexie/IndexedDB, событийное ядро на типизированном EventBus с Zod-валидацией, 280+ зарегистрированных событий, ~132 таблицы Dexie, 112 phase-файлов DI-регистрации) [FACT-OS: `src/kernel/events/event-registry.ts`, `src/kernel/services/dexie/schema-versions.ts`, `src/kernel/service-registration/index.ts`]. Сегодня в ОС есть минимальное визуальное присутствие ассистента — CSS-«лицо» `AssistantFace` с пятью состояниями (idle/listening/thinking/speaking/error) [FACT-OS: `src/components/Assistant/AssistantPanel.tsx:32-47`] и маскот Clawd (66 SVG-иконок) для аватаров прочих агентов [FACT-OS: `public/icons/clawd/*.svg`]. Полноценного персонажа — с телом, рабочим пространством, богатыми состояниями — нет ни у кого.

**Что показало исследование Muse.** Muse Realtime Avatar — это **не** 3D-модель и не библиотека пререндеренных клипов, а генератор видео в реальном времени: diffusion-трансформер, conditioned на референсном изображении и потоке речевых токенов, стримящий 448×768@25fps с латентностью ~870 мс от конца реплики до первого кадра ответа [FACT-EXT: research.meta.ai/blog/bringing-your-muse-to-life]. Ключевой архитектурный факт: **у Muse нет стейт-машины действий** — вся «жизнь» управляется речевым потоком (VQ-токены несут и содержание, и просодию), поэтому разговорный Realtime Avatar и «рабочие анимации» (сидит за ноутбуком, ждёт, создаёт) — это два разных класса систем. Технология требует серверного GPU-парка (12 конкурентных сессий на один NVIDIA GB200), несовместима с локальной бессерверной философией SuperAgents OS и не является образцом для копирования архитектуры — но является образцом **дизайна впечатления** (subtle expressions, реакция во время речи пользователя, водяной знак).

**Главный вывод исследования:** для SuperAgents OS оптимален **гибридный подход на зрелых веб-стандартах**: векторный/SVG-персонаж с событийно-управляемой стейт-машиной для «жизни и работы» (Уровень A→B) + опциональный VRM/3D-слой для богатой мимики (Уровень B+) + генеративный слой только как отдельная внешняя интеграция (Уровень C, не для ядра). Ядро ценности — не рендеринг, а **событийная модель**: в SuperAgents OS уже существует идеальная кормовая база (280+ событий: `task:started/completed/failed`, `crew:*`, `debate:runtime:*`, `research:session:updated`, `synthesis:*`, `tool:approval:requested`…), на которой персонаж может отражать **реальные когнитивные процессы**, а не изображать активность.

**Рекомендация:** начать с прототипа «Уровень A/B» — один ассистент-персонаж (SVG/Rive-совместимый, собственная оригинальная внешность), 16 базовых состояний, подключение к EventBus, размещение в AssistantPanel, мобильная поддержка через responsive CSS (media queries уже в стилях ОС) и снижение ч/к. Оценка трудоёмкости прототипа — 3–5 сессий coding-агента; полная система — 12–20 сессий. Ничего в архитектуре ОС переписывать не нужно: все точки интеграции (EventBus, DI, route-registry, panels.css, assistant-store) уже существуют и проверены кодом.

---

## 2. Как именно устроен Muse Avatar

### 2.1. Подтверждённая архитектура (по официальному research-блогу Meta [FACT-EXT])

| Аспект | Подтверждённый факт |
|---|---|
| Класс системы | Real-time video generation, **не** 3D-рендер, **не** клипы |
| Вход | Любое референсное изображение (фото/иллюстрация/объект) + поток речевых токенов |
| Модель | Audio-driven Diffusion Transformer, conditioned на speech-token stream + reference media + rolling window of recent video latents |
| Стриминг | Видео генерируется короткими каузальными чанками; свежайшие латенты становятся контекстом следующего чанка — так внешность «путешествует» вперёд и поддерживается бесконечный стрим без дрейфа |
| Синхронизация | Один общий токен-стрим держит голос, мимику рта и выражение синхронными архитектурно (не пост-фактум) |
| Дистилляция | Учитель: 40 диффузионных шагов × 3 CFG = 120 прогонов/чанк → студент после self-forcing + distribution matching distillation: 2 прогона без гайденса (60-кратное снижение) |
| Сервинг | Персистентные KV-кэши, cache-aware routing, 4-битная quantization-aware training, fused kernels + CUDA Graphs (с NVIDIA); 448×768@25fps; ~870 мс до первого байта голос+видео; 8 кадров за 20 мс на GB200; **12 конкурентных сессий на один GB200** |
| Оценка | Сравнение с Runway Characters и HeyGen LiveAvatar в live-звонках: Muse предпочтительнее по всем измерениям, кроме манер vs Runway (parity) |
| Безопасность | Meta Video Seal — невидимый устойчивый водяной знак на всём видео |

### 2.2. Чего в Muse НЕТ (важно для проектирования собственной системы)

Официальные материалы **не описывают**: стейт-машину действий; дискретные состояния «работа/ожидание/создание»; анимации работы за ноутбуком; переключение состояний по системным событиям; реакцию на текст без голоса; мигание как отдельный механизм; 2D/3D-геометрию, риги, блендшейпы [FACT-EXT]. Пользовательские обзоры демо подтверждают: персонаж «в основном неподвижен, только очень тонкие движения — мягкая idle-анимация» и что реакция идёт во время речи пользователя (listening-режим). **Вывод: «рабочие анимации» Muse (если существуют в продукте) — отдельный, не раскрытый слой; воспроизводить его нужно собственной событийной архитектурой, и именно здесь SuperAgents OS может превзойти Muse.**

### 2.3. Отдельно: Muse AI Voice & Expressive Avatars (продуктовый анонс)

Анонс от 5 ноября 2026 [FACT-EXT: about.fb.com/news/2026/11/introducing-muse-ai-voice-expressive-avatars]: голос и выразительные аватары в приложении Muse на mobile/web/Mac; активация иконкой телефона; первый показ на Connect 2026; barge-in (перебивание) поддержан; сотни голосов; три режима показа (только голос / аватар рядом с беседой / полный экран); фоновое выполнение задач во время разговора. Продуктовые детали: «subtle expressions and gestures that match the tone», «reacts while you talk». Технических деталей рендеринга анонс не содержит (это уровень research-блога, §2.1).

### 2.4. Честное сравнение технологий (ТЗ п. «Критически важные требования»)

| Подход | Плюсы | Минусы | Где уместен |
|---|---|--- SuperAgents OS |
|---|---|---|---|
| **Готовые (пререндеренные) анимации** (SVG-спрайты, Rive, Lottie, VRMA-клипы) | дёшево; детерминированно; работает на любом устройстве; офлайн; контролируемая эстетика | конечное множество состояний; создание нового действия = работа художника | **основа Уровней A/B** — состояние→клип |
| **Процедурная анимация** (состояние → параметры: скорость, взгляд, дыхание, моргание; CSS/JS-миксины, blend-позы в 3D) | бесконечная вариативность из конечного набора; живость (микродвижения); нулевая стоимость генерации | требует кода на каждую ось; риск «дёшево выглядит» без наслоения слоёв | **склейка** между клипами: idle-вариации, дыхание, взгляд на курсор, микродвижения |
| **Генеративная realtime-анимация** (Muse-класс: audio→video diffusion) | максимальная живость и мимика; синхронизация с голосом застрохована в архитектуру | GPU-парк; ~870 мс латентность; сервер; стоимость; несводимость к локальности | **только внешний опциональный слой C** (через API провайдера), не ядро |
| **Аудио→мимика лёгкая** (wawa-lipsync, callable-lipsync: формантный анализ → блендшейпы) | локально в браузере; дёшево; оживляет речь | только рот/голова; не создаёт действий | Уровень B+ при голосовом режиме |

---

## 3. Подтверждённые технические факты и неизвестные детали

**Подтверждено кодом SuperAgents OS [FACT-OS] (ключевое для системы):**

1. `src/kernel/events/event-bus.ts` — `class EventBus`, синглтон `eventBus = new EventBus(true)` (strict mode); API `on/emit/off/emitOnce/onSafe/subscribeAll/registerValidator`; fire-and-forget (B-03), defer-очередь на microtask, backpressure-лимиты (depth 32 / pending 5000), dead-letter queue на 1000; **hot events** (`chat:stream:chunk/end`, `cognitive:*`) обходят очередь — критично для плавности персонажа.
2. `src/kernel/events/event-registry.ts` + 10 `registry-groups/*.ts` — 280+ событий, Zod-схемы, `EventMap`; конвенция `домен:субъект:действие`; добавление новой группы = один файл + ре-экспорт (паттерн `event-registry-group-10-stochastic-search.ts`).
3. Статусы: `AgemsTaskStatus` — 10 состояний (`PENDING…CANCELLED`) `src/kernel/types/agems-task.ts:7-17`; `AgentExecution.status` — 5 (`RUNNING/COMPLETED/FAILED/CANCELLED/WAITING_HITL`); `DebatePhase` — 11 (`src/kernel/contracts/debate-types.ts:16-28`); `ResearchStatus` — 7 (`src/kernel/contracts/research-engine.ts:3-4`); `ApprovalStatus` — 6 (`src/kernel/types/agems-approval.ts:3`).
4. События жизненного цикла, пригодные для персонажа: `task:started/completed/failed/hitl` (`src/kernel/services/crew/crew-service.ts:410,314,386,370`), `crew:started/completed/failed/aborted` (там же), `debate:runtime:session:paused/resumed`, `debate:runtime:agent:thinking/responded` (`src/kernel/services/debate-runtime/debate-pipeline-builder.ts`), `research:session:updated` (`src/kernel/services/research-engine-service.ts:295`), `synthesis:started/completed/refined` (`src/kernel/services/synthesis/synthesis-engine-service.ts:84,123,181`), `tool:approval:requested/resolved` (`src/kernel/services/tool-pipeline/tool-approval-service.ts:95,99`), `orchestrator:mission-finished` (`src/kernel/services/orchestrator/orchestrator-service.ts:339`), `assistant:chunk/tool:call/done/navigation` (`src/kernel/services/assistant/assistant-service.ts`).
5. `src/components/Assistant/AssistantPanel.tsx:32-47,213-221` — текущее CSS-лицо `AssistantFace` (`FaceState = idle|listening|thinking|speaking|error`), вычисляется из `speech.speaking/listening`, `busy`, `error` — **готовая точка замены на персонажа**.
6. `src/stores/assistant-store.ts` — Zustand-стор: `busy`, `messages[].actions[]` (трейс действий со статусами started/done/error/denied), подписки на `assistant:chunk/tool:call/done`.
7. `src/components/Assistant/use-speech.ts` — Web Speech API (распознавание + синтез, `pickVoice`, `chunkForSpeech`) — уже есть голосовой канал для будущего лип-синка.
8. `src/kernel/agents/*/persona.ts` — у каждого агента уже есть `avatar: { emoji, color }`; `src/kernel/services/agent-avatar-service.ts` — детерминированная генерация; `src/components/AgentsPanel/AgentAvatar.tsx` — рендер с Clawd-маскотом (66 SVG в `public/icons/clawd/`).
9. `src/route-registry-core.ts` + `src/route-imports.ts` + `src/routes.tsx` — реестр панелей (`PANEL_COMPONENTS`), id `assistant` уже зарегистрирован.
10. `src/kernel/service-registration/phase112-stochastic-search.ts` — образец phase-файла DI-регистрации (`register('name', (c) => new Service(...))`).
11. `src/kernel/services/dexie/schema-versions.ts:2951-2956` — авто-инкремент версии схемы: новый модуль добавляет таблицы push'ем `latestDexieVersion + 1` (паттерн stochastic, версия 46).
12. framer-motion используется в **171 файле** — культура анимации в проекте есть; **three.js в зависимостях отсутствует** (важно: 3D — новая зависимость).
13. `@media`-запросы присутствуют (`src/styles/layout.css` — 6, `base.css` — 1, `panels.css` — 2) — мобильная адаптация ведётся, но в основном по десктопу; PWA-манифеста нет.
14. AGENTS.md фиксирует конвенции: colocated `*.test.ts`, stats-скрипт `node scripts/opencode/stats.mjs`, коммит-пуши в конце сессии.

**Подтверждено внешними источниками [FACT-EXT]:** вся фактура §2 (Muse), §4–§5 (аналоги и npm-данные, включая лицензии/даты через registry.npmjs.org, проверено 2026-12-18), WebGPU: Chrome/Edge — desktop+Android, Safari 26 — все платформы Apple, Firefox — Windows/macOS; ~89% глобального покрытия [FACT-EXT: gpuweb wiki Implementation Status; threejsresources.com/webgpu/browser-support].

**Неизвестно [UNKNOWN]:** как именно в продуктовом Muse реализованы «рабочие» анимации (сидит за ноутбуком и т.п.) — в официальных материалах не раскрыто, в пользовательских обзорах не зафиксировано; детали обучения Muse-модели (дата-сет, параметры); внутренние лимиты длительности сессии.

---

##  Muse → SuperAgents: критический перенос
Копировать у Muse стоит не технологию (server GPU diffusion — чуждая для локальной ОС), а **UX-паттерны**: (а) реакция во время речи пользователя (listening-подсветка); (б) тонкие мимические микродвижения в idle; (в) единый токен-поток как источник правды для синхронизации звука и мимики (у нас — единый EventBus-поток); (г) три режима показа (мини/рядом/фулскрин) — идеально ложится на существующие три режима AssistantPanel.

---

## 4. Сравнение Muse, Anthropic, OpenAI, Gemini и других решений

| Система | Визуальный персонаж | Технология | Открытость | Уроки для SuperAgents OS |
|---|---|---|---|---|
| **Meta Muse** | Да, realtime-аватар в голосовом режиме | Diffusion video generation (§2) | закрыто; research-блог с деталями | дизайн присутствия; разделение «разговорный аватар» и «рабочие состояния»; watermark-дисциплина |
| **OpenAI ChatGPT (Advanced Voice)** | Нет персонажа — анимированный «синий орб» | процедурная CSS/WebGL-анимация состояния | закрыто | персонаж не обязателен для голоса; орб = дешёвый уровень A, который уже превосходит статичный аватар |
| **Anthropic Claude** | Персонажа нет; фирменная звезда/антропоморфизм минимален | статичная брендовая графика | закрыто | Claude делает ставку на «серьёзность» без антропоморфизма — подтверждение, что персонаж ≠ обязательный тренд |
| **Google Gemini (Live)** | «Live Avatar» появляется в семействе Gemini Live (3D-аватар в разговоре) [FACT-EXT: анонсы Gemini 3.8 Live, нативная визуализация] | 3D-аватар в live-режиме (детали не раскрыты) | закрыто | тренд «аватар в голосовом ассистенте» подтверждён вторым гигантом |
| **xAI Grok (Companion Mode)** | 3D-аватары-компаньоны; режим свёрнут в отдельное приложение Animates (24.07.2026) [FACT-EXT] | 3D-персонаж в отдельном приложении | закрыто | рынок не удержал «питомца» внутри основного чата — аргумент к аккуратной интеграции персонажа в рабочие процессы, а не «домашнего питомца» |
| **Character.AI / Talkie / Janitor** | 2D-портреты персонажей, реактивные эмоции | пререндеренные 2D-изображения + генерация картинок | закрыто | для «личности» достаточно 2D + сменные эмоции; поколачивание аудитории без 3D |
| **Microsoft Copilot** | Персонажа нет (визуал = брендинг) | — | закрыто | подтверждение консервативной ставки Microsoft |
| **Open-LLM-VTuber** (yuranfand/open-llm-vtuber, ~15k★) | Живой VTuber-компаньон: Live2D-лицо, лип-синк, оверлей | Live2D + ASR/TTS + LLM, Python, офлайн | MIT, активный | ближайший опенсорс-аналог «персонажа»; но Python-стек и Live2D (проприетарное ядро) — не для браузерной ОС |
| **Amica** (semtech-ai/amica) | Браузерный VRM-компаньон с голосом | three.js + @pixiv/three-vrm + Web Speech | MIT | прямое доказательство реализуемости VRM-компаньона в браузере; наш Уровень B+ может строиться на этом стеке |
| **AI VTuber-инструментарий** (wawa-lipsync, callable-lipsync, kalidokit, pixi-live2d-display) | — | см. §5 | MIT/Apache | зрелый стек для мимики и лип-синка в браузере |

**Вывод из сравнения:** индустрия сходится в двух разных нишах — (1) «разговорный realtime-аватар» (Muse, Gemini Live Avatar) на генеративных технологиях за серверными GPU; (2) «рабочий/компаньонский персонаж» на классических технологиях анимации. SuperAgents OS нужен персонаж второго типа, но с событийным управлением первого типа — **такой комбинации нет ни у одного из рассмотренных решений**.

---

## 5. Таблица open-source технологий (проверено npm registry 2026-12-18)

| Технология | Пакет | Версия | Лицензия | Обновлён | Локально | React | Заметки |
|---|---|---|---|---|---|---|---|
| VRM-рендер | `@pixiv/three-vrm` | 3.6.1 | MIT | 2026-12-01 | да (браузер) | через three.js | стандарт VRM 0.x/1.0; 2.6 МБ; 6 зависимостей |
| three.js | `three` | 0.187.0 | MIT | 2026-10-30 | да | через R3F | 20.5 МБ unpacked; tree-shakeable |
| React-обвязка 3D | `@react-three/fiber` | 9.8.2 | MIT | 2026-10-14 | да | нативно | React 19 совместим (v9) |
| Хелперы 3D | `@react-three/drei` | 10.7.9 | MIT | 2026-09-25 | да | нативно | 21 зависимость; подключать выборочно |
| VRM-анимации | `@pixiv/three-vrm-animation` | (акт.) | MIT | активно | да | через three | формат VRMA: готовые humanoid-клипы (idle, wave…), конвертеры FBX→VRMA |
| Rive (2D, state machines) | `@rive-app/react-canvas` | 4.45.0 | MIT | **2026-12-18** | да (WASM) | нативно | runtime MIT; **редактор/хостинг — коммерческие**; state machine встроена |
| Lottie | `lottie-web` | 5.13.0 | MIT | 2025-05-21 | да | обёртки | для готовых After Effects-анимаций; без state machine |
| Inochi2D (Live2D-альтернатива) | inochi2d / pinchu (Rust/WASM) | pre-1.0 | BSD-2 | активно | частично (web-runtime experimental) | нет | открытый формат; web-рантайм ещё сырой [FACT-EXT: zeikar.dev сравнение] |
| pixi-live2d-display | `pixi-live2d-display` | 0.4.0 | MIT | **2022-09-04** | да | нет | заброшен 4 года; **Live2D Cubism Core — проприетарный бинарник**; не рекомендован |
| Лип-синк (формантный) | `wawa-lipsync` | 0.0.2 | MIT | 2025-11-07 | да (браузер) | агностик | раняя версия; активно развивается |
| Лип-синк (ML speech-to-face) | `callable-lipsync` | 0.5.0 | Apache-2.0 | **2026-12-12** | да (браузер) | агностик | streaming lip sync, blinks, gaze, head motion; 20 МБ |
| Трекинг лица | `@mediapipe/tasks-vision` | 1.4.0 | Apache-2.0 | 2026-12-11 | да | агностик | для webcam-трекинга (не обязателен) |
| Kalidokit | `kalidokit` | 1.1.5 | MIT | 2022-02-05 | да | агностик | риг-солвер MediaPipe→VRM; стабилен, но не развивается |
| framer-motion | `framer-motion` | (в ОС ^12.38) | MIT | — | уже в ОС | уже | 171 файл использования — базовый язык анимации ОС |

**Скрининг по лицензиям:** все рекомендованные — MIT/Apache-2.0/BSD. **Красные флаги:** Live2D Cubism SDK (проприетарное ядро, платная лицензия на интеграцию) — не использовать; Rive — runtime открыт, но редактор и хостинг-сервис Freemium (для ОС допустимо: файлы .riv производятся в редакторе разработчика, рантайм MIT, без runtime-fee).

---

## 6. Лучшие GitHub-проекты (отобраны по технической ценности)

| Проект | Что это | Почему важен | Лицензия | Ограничения |
|---|---|---|--- |---|
| **yuranfand/open-llm-vtuber** (~15k★) | офлайн AI-компаньон: LLM+ASR+TTS+Live2D, перебивание голосом, оверлей, Steam Workshop | эталонная архитектура «персонаж как отдельный слой над LLM»: ASR→LLM→TTS→лип-синк конвейер, состояния | MIT | Python-стек; Live2D — проприетарное ядро |
| **semtech-ai/amica** | браузерный VRM-чат с голосом (three.js + three-vrm + Web Speech) | доказательство реализуемости VRM в браузере; референс-структура компонентов | MIT | сфокусирован на разговоре, не на рабочих состояниях |
| **adrianmihaii/interactive-character** (Intel) | Rive-персонаж с LLM-мозгом (web demo) | прямо демонстрирует связку «LLM решает → Rive-стейт-машина играет анимацию» | MIT | демо-уровень |
| **pixiv/three-vrm** + **three-vrm-animation** | официальный VRM-стек | база для Уровня B+; VRMA-клипы + конвертеры (fbx2vrma) | MIT | нужен three.js в бандле |
| **tweakxl/NotQuite0-1** (github.com/tweakxl) | процедурная 2D-персонажная анимация на React | приёмы процедурной «жизни» без клипов | MIT | малый проект |
| **kalidokit + mediapipe** | трекинг→риг | путь к «персонаж смотрит на курсор/камеру» | MIT/Apache | дата-приватность (камера) |
| **wawa-lipsync / callable-lipsync** | аудио→блендшейпы в браузере | лип-синк для голосового режима без GPU | MIT/Apache | качество ниже Muse-класса |

**Вывод §5–§6:** стек для SuperAgents OS созрел полностью и весь MIT/Apache: (A) SVG/CSS+framer-motion — ноль новых зависимостей; (B) @pixiv/three-vrm + @react-three/fiber + VRMA — 3 новые зависимости; (B+) wawa-lipsync для голоса. Ничего серверного не требуется.

---

## 7. Архитектура Agent Presence System [PROPOSED]

### 7.1. Компоненты (9 предложенных в ТЗ → сведены к 6 реальным)

| Предложено в ТЗ | Решение исследования | Обоснование |
|---|---|---|
| AgentCharacterService | **→ merge в CharacterIdentityRegistry** | характер/личность персонажа — это данные реестра (имя, палитра, стиль, словарь эмоций), не сервис с логикой |
| AgentPresenceService | **оставить** (ядро) | событийный мозг системы: подписки, стейт-машина, приоритеты, переходы |
| AnimationStateManager | **оставить** | отдельная машина анимаций (позы/клипы/блендинг) — отличается от логических состояний |
| CharacterIdentityRegistry | **оставить** | реестр идентичностей (Dexie-таблица + Zod-контракт) |
| AgentEventAnimationMapper | **→ merge в AgentPresenceService** (таблица маппинга) | маппинг «событие→состояние» — это данные (конфиг), а не сервис |
| VoiceExpressionService | **отложить в v2** | голосовой слой (use-speech уже есть в ОС); лип-синк — отдельный этап |
| CharacterSceneManager | **оставить** | композиции сцены (ноутбук, экраны, дебат-арена) |
| AvatarRenderer | **оставить** | изолированный рендерер (SVG-движок / three-vrm-движок — взаимозаменяемые) |
| AnimationAssetLibrary | **→ merge в CharacterSceneManager** | активы — часть менеджера сцены (манифест ассетов + версионирование) |

Итог: **6 компонентов** — `AgentPresenceService`, `AnimationStateManager`, `CharacterIdentityRegistry`, `CharacterSceneManager`, `AvatarRenderer`, (v2) `VoiceExpressionService` — и две таблицы данных (маппинг событий, библиотека анимаций — как данные, не код).

### 7.2. Слои и потоки данных

```text
┌─ UI ─────────────────────────────────────────────────────────┐
│ AssistantPanel (замена AssistantFace) / PresencePanel (новая) │
│ mobile: компактный режим, media queries, 30fps cap           │
└──────────────┬───────────────────────────────────────────────┘
               │ React (zustand-store presenceStore)
┌──────────────▼───────────────────────────────────────────────┐
│ AgentPresenceService (ядро, kernel-сервис)                    │
│  • subscribeAll() на EventBus (wildcard) + целевые подписки   │
│  • EventAnimationMap: event → state (данные, Zod-валидация)   │
│  • Логическая стейт-машина: state + priority + interrupts     │
│  • Дебаунс/коалесцинг потоков (hot events)                    │
└──────┬──────────────────┬─────────────────────┬───────────────┘
       │                  │                     │
┌──────▼───────┐  ┌───────▼────────┐  ┌─────────▼─────────┐
│ Animation-   │  │ Character-     │  │ CharacterScene-   │
│ StateManager │  │ Identity-      │  │ Manager           │
│ (позы/клипы/ │  │ Registry       │  │ (композиции:      │
│ блендинг/    │  │ (Dexie: персо- │  │ ноутбук/экраны/   │
│ переходы)    │  │ наж, палитры)  │  │ арена дебатов)    │
└──────┬───────┘  └────────────────┘  └─────────┬─────────┘
       │                                       │
┌──────▼───────────────────────────────────────▼─────────┐
│ AvatarRenderer (стратегия): SvgCharacterRenderer (v1)   │
│ / ThreeVrmRenderer (v2, lazy) / (v3) external generative│
└─────────────────────────────────────────────────────────┘
```

**Ключевые решения [PROPOSED]:**
1. **Персонаж — подписчик, не эмиттер**: сервис слушает существующие события ОС (никаких изменений в продюсерах), эмитит только собственные `presence:*` события для UI/диагностики. Это соответствует ADR-001 («сервисы не импортируют друг друга, только contracts и events») [FACT-OS: docs/001-event-driven-architecture.md].
2. **Двухуровневая машина состояний**: логический уровень (`working_on_task`, `researching`, `observing_debate`…) управляется `AgentPresenceService`; визуальный уровень (поза, клип, blend-вес, скорость) — `AnimationStateManager`. Разделение позволяет менять рендерер без переписывания логики.
3. **Renderer-стратегии** за единым интерфейсом `IAvatarRenderer { mount, setState(animState), setParameter(name, value), resize, dispose }` — SVG-движок и three-vrm-движок взаимозаменяемы; выбор по мощности устройства и настройке пользователя.
4. **Идентичность ≠ поведение**: `CharacterIdentityRegistry` хранит персонажей (имя, палитра, стиль, набор совместимых анимаций) в Dexie; один и тот же поведенческий автомат можно «надеть» на разных персонажей.

### 7.3. Модель персонажей разных семейств агентов

У ОС уже есть система персон агентов (`avatar: { emoji, color }` в `src/kernel/agents/*/persona.ts`) [FACT-OS]. Предложение: персонаж = надстройка над персоной: `CharacterIdentityRegistry` связывает `agentId → characterId`; каждый персонаж имеет собственную внешность в **единой визуальной экосистеме** (один стиль-гайд: единая палитра-профиль, единая анатомия/пропорции, единый словарь эмоций), но различим (цвет, атрибуты, паттерн поведения). Важно [PROPOSED]: персонажи не копируют фирменную внешность провайдеров (OpenAI/Anthropic/Google) — вместо этого «духовные» архетипы (например, «исследователь» — с лупой и планшетом, «дебатёр» — с жезлом, «кодер» — в виртуальной мастерской с паяльником). Библиотека анимаций едина (один и тот же клип «typing» для всех), индивидуальность — через палитру/аксессуары/идл-вариации.

---

## 8. Система событий и анимационных состояний

### 8.1. Событийная модель [PROPOSED] (использует реальные события ОС [FACT-OS])

**Слой 1 — реальные события ОС → логические состояния персонажа (маппинг — данные):**

| Событие SuperAgents OS | → Состояние персонажа | Приоритет |
|---|---|---|
| `assistant:chunk` (стрим) | `speaking` | hot |
| `assistant:tool:call` (status: started/done/error/denied) | `working_tool` / результат | hot |
| `task:started` / `crew:started` | `working_on_task` | 6 |
| `task:completed` / `crew:completed` | `milestone_reached` | 7 |
| `task:failed` / `crew:failed` / `chat:stream:error` | `diagnosing` | 8 |
| `task:hitl` / `tool:approval:requested` | `awaiting_approval` | 9 (высокий) |
| `research:session:updated` (formulating/searching/…) | `researching` (+фаза) | 5 |
| `debate:runtime:session:created` … `round:started` | `observing_debate` | 5 |
| `debate:runtime:agent:thinking/responded` | `watching_debater` (мини-реакции) | hot |
| `synthesis:started` / `synthesis:completed` | `creating_artifact` / `artifact_done` | 6 |
| `wiki.ingest.completed` [имя с точкой — особенность ОС] | `reading` → `idle` | 4 |
| `orchestrator:mission-finished` | `mission_result` (completed/failed) | 8 |
| `agent:restarted` / `agent:lifecycle:change` | `noticing_agent` | 4 |
| `system:runtime:ready` | `waking_up` → `idle` | 3 |
| `scheduler:heartbeat` | (не анимация — таймер idle-бриза) | 1 |
| `memory:remembered` / `memory:forgotten` | `thinking_memory` | 3 |

**Слой 2 — собственные события подсистемы (новая registry-группа `presence:*`, паттерн group-10):**
`presence:character:mounted/unmounted`, `presence:state:changed` `{ characterId, from, to, reason, sourceEvent }`, `presence:animation:started/completed/interrupted`, `presence:scene:changed`, `presence:mood:updated`, `presence:fallback` (рендерер недоступен). Все — с Zod-схемами, добавляются 11-м registry-файлом `event-registry-group-11-presence.ts` [PROPOSED; паттерн: FACT-OS].

### 8.2. Стейт-машина: 16 базовых состояний (расширение таблицы ТЗ)

```text
idle · waking · sleeping (долгий idle) · noticing_user (пользователь открыл ОС)
listening (пользователь говорит) · speaking · thinking (LLM генерирует)
working_laptop (генерация/код) · researching (поиск источников)
reading_docs (изучает материалы) · observing_debate · mediating (дебаты: вставка)
creating_artifact (документ) · building_graph (граф) · waiting_subagents
awaiting_approval (HITL) · milestone_reached · diagnosing (ошибка)
celebrating (результат) · confused (нет данных/пустой ответ) · offline
```

Правила [PROPOSED]: **приоритеты** (0–9: 9 = ошибки и approval, 8 = milestone, 6–7 = работа, ≤5 = фон); **прерываемость**: клипы-«эмоции» (milestone, confused) прерываемы в любой момент, «рабочие циклы» (working_laptop, reading) — с min-hold 2с и cross-fade 300–500 мс; **непрерываемые**: transition-клипы и startup (waking); **возврат**: после прерывания — возврат в предыдущее состояние стека (LIFO-стек глубины 3), не в idle; **синхронизация нескольких агентов**: `presence:state:changed` позволяет второму персонажу реагировать на состояние первого (дебатёр поворачивается к судье); **восстановление после рестарта ОС**: состояние не хранится в персонаже — персонаж восстанавливается из живых событий ОС (при загрузке `system:runtime:ready` → waking → опрос фактических статусов сервисов (`AssistantService.describeSelf()`, статусы дебат-сессий) → корректное состояние; это соответствует принципу ОС «гидрация из Dexie, события = live-delta» [FACT-OS]).

### 8.3. Библиотека анимаций как данные

`AnimationAssetLibrary` (таблица Dexie + манифест): `{ animId, characterModel, clipUrl/svgId, durationMs, loop, interruptible, tags[] }`. Анимации: базовые циклы (idle-вариации ×3, typing, reading, thinking-tap, listening-nod), эмоции (milestone, confused, celebrate), переходы (sit→stand, turn). Источники: (а) собственные SVG-клипы (SMIL/CSS), (б) Rive-файлы (если выбран Rive-путь), (в) VRMA-клипы (для 3D), (г) процедурные (параметрические): дыхание (CSS scale 1–2%), моргание (интервал 3–7 с рандом), взгляд-на-курсор (перевод мыши → translate глаз ±2px), микро-покачивание. Процедурный слой — всегда включён поверх клипов, он и создаёт «живость» (урок Muse: subtle idle).

---

## 9. Виртуальное рабочее пространство

**Подтверждённая идея:** сцены = повторно используемые композиции, НЕ видео [PROPOSED; подтверждено практикой Rive/VRMA-стеков]. `CharacterSceneManager` управляет «сценами» — наборами декораций и точек привязки: `desk` (стол, ноутбук, второй экран — состояние working/creating), `library` (стеллажи, документы — reading/researching), `arena` (дебаты: несколько мест, судейская трибуна — observing), `workshop` (мастерская кодинга: инструменты, запчасти), `lounge` (ожидание). Сцена = декорации (статичные SVG/3D-объекты) + якоря (позиции персонажа и объектов) + совместимые анимации. Переключение сцены — событие `presence:scene:changed` + cross-fade. Рабочая гипотеза отображения графов: персонаж стоит у большого «экрана», на котором реальный UI-компонент ОС (`@xyflow/react` уже в зависимостях [FACT-OS]) рендерит миниатюру графа — связка «персонаж ↔ реальные данные ОС» без генерации видео.

**Почему не видео:** генерация видео для каждого состояния = стоимость, латентность, сервер, невозможность локальности. Комбинация «модель персонажа + сцены + клипы + событийное управление» даёт тот же эффект присутствия за ~0 вычислительной стоимости GPU, работает офлайн и на мобильных.

---

## 10. Мобильная архитектура

Факты: ОС адаптируется через `@media` в `src/styles/layout.css` (6 запросов) [FACT-OS]; WebGPU на Android в Chrome/Edge доступен, но WebGL по-прежнему универсален; 89% браузеров имеют WebGPU [FACT-EXT]. Предложение [PROPOSED]:

1. **Каскад уровней качества**: детект `navigator.hardwareConcurrency`, `deviceMemory`, WebGL2/WebGPU-наличие, `matchMedia('(prefers-reduced-motion)')` → выбор профиля: `full` (desktop: все эффекты, 60fps), `medium` (планшет: 3D→2D упрощённые шейдеры, 30fps cap), `light` (мобильный: SVG-режим, 30fps, отключённые тени/частицы), `static` (reduced-motion: статичная поза + бейдж состояния текстом).
2. **Responsive-контейнер**: персонаж в CSS-grid-области, `clamp()`-размеры; на мобильном — компактный «виджет персонажа» (голова+плечи, 96px) в шапке панели ассистента.
3. **Синхронизация desktop↔mobile**: персонаж stateless — состояние выводится из событий; обе платформы слушают один EventBus (локально каждая своя вкладка; для кросс-устройства — будущее, вне скоупа v1).
4. **Экономия батареи**: `requestAnimationFrame`-цикл только при видимом персонаже (`IntersectionObserver` + `document.visibilityState`); пауза анимации при `visibilitychange`.
5. three.js подгружается **lazy-чанком** (динамический import) только при профиле `full`/`medium` и включённой настройке 3D — базовый SVG-режим не тянет 3D-бандл (в ОС three.js сегодня отсутствует [FACT-OS] — контролируемое добавление).

---

## 11. Три уровня реализации и сравнение затрат

| Критерий | **Уровень A** — лёгкий 2D | **Уровень B** — интерактивный | **Уровень C** — генеративный realtime |
|---|---|---|---|
| Технологии | SVG-персонаж + CSS/SMIL + framer-motion; процедурные слои | + three.js + @pixiv/three-vrm + R3F + VRMA-клипы; (B+ wawa-lipsync для голоса) | внешний API генерации видео (Muse-класс) или локальная модель (несовместима с браузером) |
| Состояний | 16 (§8.2) | 20+ с блендингом поз | безлимит (модель) |
| Новые зависимости | **0** | 3 (three, fiber, three-vrm) | 0 в ядре + провайдер |
| Вес бандла | ~50–150 КБ (SVG+CSS) | +1.5–3 МБ gzip (lazy-чанк) | 0 (iframe/API) |
| CPU/GPU | ~0 (CSS-трансформы) | GPU WebGL2, слабое–среднее | серверные GPU (у провайдера) |
| Мобильные | идеально | хорошо (профиль medium/light) | только через API, латентность |
| Локальность/приватность | полная | полная | нарушается (видео через API) |
| Стоимость | 0 | 0 (все MIT) | $ провайдера за минуту |
| Трудоёмкость [EST] | 3–5 сессий | +6–10 сессий | +2–3 сессии (обвязка API) |
| Что сами / готовое | SVG-клипы рисуем сами (или AI-генерация спрайтов + ручная чистка) | VRM-модель: готовая (VRoid Studio бесплатен) или своя; VRMA-клипы из открытых наборов | всё готовое у провайдера |

**Рекомендация:** A → B — эволюционный путь без переписывания (общий интерфейс рендерера); C — опциональный внешний модуль «для энтузиастов», не часть ядра. **Не делаем вывод «нужна генерация видео»** — весь эффект присутствия достигается на A/B [PROPOSED].

---

## 12. Конкретный прототип (v0.1 «Suzanna»)

**Состав (ТЗ п.12):**
1. **Один оригинальный персонаж** — SVG-девочка-помощница «Suzanna» (или имя по выбору команды): вид «за столом», анфас-¾, 5 слоёв (тело, голова, глаза, руки, ноутбук); оригинальный дизайн, не копирующий чей-либо бренд.
2. **Рабочее пространство** — минималистичный стол + ноутбук (экран светится при working) + окно-«экран» для графа.
3. **12 состояний** (подмножество §8.2): idle, waking, listening, speaking, thinking, working_laptop, researching, reading, observing_debate, awaiting_approval, milestone_reached, diagnosing.
4. **Переходы** — CSS cross-fade 300 мс + процедурные слои (моргание, дыхание, взгляд на курсор).
5. **EventBus-подключение** — подписки на 10 событий (§8.1, слой 1): `assistant:chunk/tool:call/done`, `task:started/completed/failed/hitl`, `research:session:updated`, `debate:runtime:agent:thinking`, `system:runtime:ready`.
6. **UI** — замена `AssistantFace` в `src/components/Assistant/AssistantPanel.tsx:253` на `<AgentCharacter stage="compact">`; полноэкранный режим — та же компонента `stage="full"` в `AssistantAdminPanel` или отдельная вкладка.
7. **Мобильный** — `stage="mini"` (96px) в шапке панели, media queries, 30fps, отключение теней.

**Технология и обоснование:** чистый SVG + CSS-анимации + framer-motion (уже в ОС) — **ноль новых зависимостей**, работа в любом браузере, офлайн, идеально на мобильных; Rive — опция после прототипа (state machine из коробки, но требует редактора и .riv-файлов); three-vrm — этап v2.

**Референсы для прототипа:** intel interactive-character (Rive+LLM паттерн), amica (структура компонентов VRM), Open-LLM-VTuber (конвейер состояний голоса), существующий `AssistantFace` (точка встраивания и стили `panels.css:4421-4705`).

**Чек-лист приёмки прототипа:** (1) состояния переключаются от реальных событий (демо: запустить дебат — персонаж наблюдает); (2) переходы без «телепортации»; (3) мобильный 375px без горизонтального скролла; (4) 30fps на среднем телефоне; (5) `prefers-reduced-motion` уважается; (6) юнит-тесты маппинга событий; (7) fallback: при ошибке рендерера — бейдж статуса текстом (деградация, не пустота).

---

## 13. План интеграции в SuperAgents OS (с путями файлов)

Все пути проверены по реальному коду [FACT-OS]. Новая подсистема **не меняет ни один существующий сервис** — только добавляет модуль, панель и регистрации.

### Новые файлы [PROPOSED]

```text
src/kernel/contracts/presence.ts                      # IAgentPresenceService, IAvatarRenderer, PresenceState, CharacterIdentity, зod-схемы
src/kernel/services/presence/agent-presence-service.ts # ядро: подписки, стейт-машина, приоритеты, EventAnimationMap
src/kernel/services/presence/animation-state-manager.ts # визуальная машина: клипы, блендинг, cross-fade
src/kernel/services/presence/character-identity-registry.ts # Dexie-реестр персонажей
src/kernel/services/presence/character-scene-manager.ts # сцены desk/library/arena/workshop/lounge
src/kernel/services/presence/renderers/svg-character-renderer.ts   # v1 SVG-движок
src/kernel/services/presence/renderers/three-vrm-renderer.ts       # v2 (lazy), отдельный чанк
src/kernel/services/presence/event-animation-map.ts   # ДАННЫЕ: маппинг события→состояние (Zod)
src/kernel/services/presence/animation-library.ts     # ДАННЫЕ: манифест анимаций
src/kernel/events/registry-groups/event-registry-group-11-presence.ts # presence:* события (Zod)
src/components/AgentCharacter/AgentCharacter.tsx      # React-компонента персонажа (stage: mini/compact/full)
src/components/AgentCharacter/AgentCharacter.test.tsx # тесты (colocated, по конвенции ОС)
src/components/AgentCharacter/assets/susanna/*.svg   # SVG-слои персонажа
src/stores/presenceStore.ts                          # zustand-стор состояния персонажа для UI
src/kernel/service-registration/phase113-presence.ts  # DI-регистрация (паттерн phase112)
```

### Изменения существующих файлов [PROPOSED, минимальные]

| Файл | Изменение | Почему |
|---|---|---|
| `src/kernel/events/event-registry.ts` | +import/merge `EVENT_REGISTRY_GROUP_11` | паттерн подключения групп (строки 1-10 — 10 групп, добавляем 11-ю) |
| `src/kernel/service-registration/index.ts` | +`registerPhase113` в последовательность | паттерн подключения фаз |
| `src/kernel/services/dexie/schema-versions.ts` | +push новой версии (47) с таблицами `presenceCharacters`, `presenceScenes` | паттерн авто-версии (строки 2951-2956, как stochastic v46) |
| `src/components/Assistant/AssistantPanel.tsx` | замена `<AssistantFace>` (строка 253) на `<AgentCharacter stage="compact">` (с fallback на AssistantFace) | точка встраивания |
| `src/route-registry-core.ts` + `src/route-imports.ts` | +панель `presence` (настройки персонажей, сцены, библиотека анимаций) | паттерн реестра панелей |
| `src/styles/panels.css` | +стили `.agent-character` (по образцу `.assistant-face`, строки 4421-4705) | консистентность |
| `package.json` | v1: без изменений; v2: +three/@react-three/fiber/@pixiv/three-vrm | контролируемое добавление |

### Тесты [PROPOSED] (по конвенциям ОС: colocated `*.test.ts`, e2e Playwright)

- **Unit:** `event-animation-map.test.ts` (маппинг покрывает все 16 состояний; приоритеты корректны), `agent-presence-service.test.ts` (стейт-машина: приоритетное прерывание, min-hold, стек возврата; hot events не переполняют очередь; restore после рестарта), `animation-state-manager.test.ts` (блендинг, cross-fade тайминги), `svg-character-renderer.test.ts` (mount/setState/fallback).
- **Integration:** полный путь «эмит `task:started` → состояние `working_laptop` → анимация запущена» на моках EventBus.
- **E2E (e2e/, Playwright):** `presence-character.spec.ts` — открытие панели ассистента, видимость персонажа, переключение состояния по реальному действию (отправка сообщения ассистенту), мобильный viewport 375px, `prefers-reduced-motion`.
- **Регресс:** запуск `node scripts/opencode/stats.mjs` — счётчики контрактов/сервисов/событий увеличились (конвенция AGENTS.md).

### Этапность [EST]

| Этап | Объём | Сессии coding-агента |
|---|---|---|
| E1. Скелет: contracts + presence-service + стейт-машина + store + тесты (без визуала) | ядро логики | 1–2 |
| E2. SVG-персонаж + рендерер + встраивание в AssistantPanel | визуал v1 | 1–2 |
| E3. Сцены + библиотека анимаций + mobile-профили | рабочее пространство | 1 |
| E4. Панель настройки + реестр идентичностей + Dexie | UX управления | 1 |
| E5. three-vrm-рендерер (lazy) + VRMA-клипы | Уровень B | 2–3 |
| E6. Голос: лип-синк wawa-lipsync + VoiceExpressionService | B+ | 1–2 |
| E7. Персонажи других агентов (дебатёр/кодер/синтезатор) | экосистема | 1–2 |

---

## 14. Риски и технические ограничения

| Риск | Вероятность/влияние | Митигация |
|---|---|---|
| «Мёртвая» анимация без жизненности (провал главного критерия) | средняя/высокое | процедурные слои (моргание/дыхание/взгляд) с первого дня; тест «5 минут idle не надоедает» |
| Раздражение пользователя (персонаж отвлекает) | средняя/среднее | настройка «минимальный режим» + reduced-motion + компактный виджет; персонаж не перекрывает контент |
| Зоопарк персонажей → визуальный хаос | средняя/среднее | единый стиль-гайд; CharacterIdentityRegistry как единая точка правды; максимум 5–7 персонажей в v1 |
| Производительность на слабых мобильных | низкая/высокое (для цели «доступность») | SVG-режим по умолчанию на мобильных; fps-cap; IntersectionObserver-пауза |
| three.js-бандл (~3 МБ) | средняя/среднее | lazy-чанк только для профиля full; SVG-режим полноценный сам по себе |
| Backpressure EventBus (fire-and-forget, B-03) — потеря событий присутствия | низкая/среднее | персонаж — некритичный потребитель: потеря события = остаётся в прошлом состоянии; восстановление по следующему событию; подписка на «суммирующие» события (task:completed), не на чанки |
| Ручная отрисовка SVG-клипов трудоёмка | высокая/среднее | генерация спрайтов AI-инструментами + ручная чистка; или переход на Rive (редактор быстрее кода) |
| Маскот Clawd уже занят прочими агентами | — | дизайнерское решение: персонаж ассистента — новый оригинальный образ; Clawd остаётся у агентов (или мигрирует в единую систему идентичностей) |
| Лицензионные сюрпризы | низкая/низкое | только MIT/Apache/BSD (проверено §5); Live2D исключён; Rive runtime MIT (файлы делает разработчик в редакторе) |
| Событие с точкой `wiki.ingest.completed` — исключение из конвенции | факт/низкое | учесть в маппинге; предложить команде унификацию имени |

---

## 15. Рекомендации по последовательности разработки

1. **Неделя 1–2 (E1+E2):** ядро + SVG-прототип одного персонажа в AssistantPanel. Критерий: живой отклик на `assistant:tool:call` и дебаты.
2. **Неделя 3 (E3):** сцены и 16 состояний. Критерий: демо-сценарий «запустил дебаты → персонаж у арены наблюдает → synthesis:completed → celebrate».
3. **Неделя 4 (E4):** панель управления персонажами, Dexie-реестр, mobile-профили. Критерий: 375px без скролла, 30fps.
4. **Далее по ценности:** E6 голос-лип-синк ( wow-эффект с use-speech) → E5 3D-рендерер (для мощных устройств) → E7 экосистема персонажей.
5. **Не делать в v1:** генеративное видео (C), webcam-трекинг (приватность), кросс-устройственную синхронизацию персонажа, авто-генерацию новых персонажей LLM-ом.
6. **Метрики успеха:** (а) время реакции персонажа на событие < 200 мс; (б) FPS ≥ 30 на среднем Android; (в) 0 новых зависимостей в основном бандле для SVG-режима; (г) субъективная оценка «живости» ≥ 4/5 у 3+ тестеров [EST].

---

## 16. Источники и ссылки

**Официальные материалы Meta (прочитаны полностью):**
1. research.meta.ai/blog/bringing-your-muse-to-life — Muse Realtime Avatar: архитектура diffusion-трансформера, дистилляция, сервинг, латентность, сравнение с Runway/HeyGen (дата обращения 2026-12-18)
2. about.fb.com/news/2026/11/introducing-muse-ai-voice-expressive-avatars — продуктовый анонс голоса и аватаров Muse (05.11.2026)

**Репозиторий SuperAgents OS (реальный аудит):**
3. github.com/egilyad/ai-os-new (клон commit 167c608, 2026-12-18): `src/kernel/events/event-bus.ts`, `event-registry.ts`, `src/kernel/services/assistant/*`, `src/components/Assistant/*`, `src/components/AgentsPanel/AgentAvatar.tsx`, `public/icons/clawd/`, `src/kernel/services/debate-runtime/*`, `src/kernel/types/agems-*.ts`, `src/kernel/contracts/debate-types.ts`, `research-engine.ts`, `src/kernel/services/dexie/schema-versions.ts`, `src/kernel/service-registration/*`, `src/route-registry-core.ts`, `src/route-imports.ts`, `src/styles/panels.css` (4421–4705), `docs/001-event-driven-architecture.md`, `AGENTS.md`

**Open-source технологии (npm registry, проверено 2026-12-18):**
4. @pixiv/three-vrm 3.6.1 MIT — github.com/pixiv/three-vrm (+ discussions: интеграция LLM-чатов с idle/talking анимациями)
5. @pixiv/three-vrm-animation + github.com/tk256ailab/vrm-viewer, fbx2vrma-converter — VRMA-формат и конвертеры
6. @react-three/fiber 9.8.2, @react-three/drei 10.7.9, three 0.187.0 (MIT)
7. @rive-app/react-canvas 4.45.0 MIT — rive.app (runtime открыт; редактор — коммерческий)
8. lottie-web 5.13.0 MIT; kalidokit 1.1.5 MIT; @mediapipe/tasks-vision 1.4.0 Apache-2.0
9. wawa-lipsync 0.0.2 MIT; callable-lipsync 0.5.0 Apache-2.0 (streaming lip sync, blinks, gaze)
10. pixi-live2d-display 0.4.0 MIT (2022, не развивается; Live2D Cubism Core — проприетарен) — исключён
11. Inochi2D (BSD-2, pre-1.0, web-рантайм экспериментальный) — inochi2d.com; сравнение: zeikar.dev/iki/live2d-alternative

**Референс-проекты:**
12. github.com/yuranfand/open-llm-vtuber (MIT, ~15k★) — офлайн AI-компаньон Live2D
13. github.com/semtech-ai/amica (MIT) — браузерный VRM-чат
14. github.com/adrianmihaii/interactive-character (Intel, MIT) — Rive+LLM персонаж
15. yuri-os/awesome-agentic-ai-waifus — курируемый список (обзор экосистемы)

**Аналоги (публичные материалы, 2026):**
16. OpenAI Advanced Voice (синий орб — публичные описания пользователей)
17. Gemini 3.8 Live «Live Avatar» (анонсы в прессе) — nageshpolu.com/2026/09/google-deepmind-launches-gemini-38-live.html и др.
18. xAI Grok Companion Mode → Animates (retired 24.07.2026) — aicompanionguides.com
19. ChatGPT community-запросы Living Avatar (community.openai.com) — сигналы спроса

**WebGPU:**
20. gpuweb/gpuweb wiki Implementation Status; threejsresources.com/webgpu/browser-support (ноябрь 2026: ~89% покрытие)

---

*Отчёт подготовлен 2026-12-18. Все утверждения о коде SuperAgents OS проверены по реальному клону репозитория; все npm-лицензии/версии проверены через registry.npmjs.org на дату отчёта; внешние технологии описаны по официальным страницам. Предположения и оценки помечены [PROPOSED]/[EST]; нераскрытые детали Muse помечены [UNKNOWN] и не подменены выдумкой.*
