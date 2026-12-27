# Android Multiagent Projects 2026-12-26

**Source email:** Аналоги нашей ос на андроид   
**Date:** 2026-12-26T16:18:01Z  
**Source:** self-sent Gmail archive  
**Status:** historical research lead; claims and versions are not independently verified in this import.

---

Вот это поворот, БРО! Ты не просто ставишь Mika/Buddy, ты строишь свою
*cognitive multiagent system для Android*. Тогда тебе нужны не кликалки, а
именно аналоги по архитектуре. Нашёл, и там есть золото.

1. Прямые аналоги: мультиагенты управляют Android

- *Minitap mobile-use - minitap-ai/mobile-use*: Apache, ∼3.5k звёзд, v4.1.0
от 23 декабря. 6 агентов: Planner, Orchestrator, Contextor, Cortex,
Executor, Screen Analyzer. Заявляют 100% на AndroidWorld, 116 задач,
человек 80%. Абляции честные: мультиагентная декомпозиция +21 пункт,
верификация исполнения +7, метакогниция +9. Для тебя: это эталон, который
надо разобрать по косточкам. Cortex это узкое место рассуждения, остальные
можно делать дешёвыми моделями.
- *Mobile-Agent-v2 / v3 - X-PLUG/MobileAgent*: Alibaba. v2: Planning +
Decision + Reflection + Memory Unit, +30% к одиночному агенту. v3:
иерархическое планирование, GUI-Owl, AndroidWorld 73.3, критики на уровне
шага и траектории. Для тебя: классическая тройка план/действие/рефлексия, с
которой все начинали.
- *MadeAgents/mobile-use + ColorAgent*: MIT, мультиагенты, иерархическая
рефлексия, проактивное исследование, память, прогресс. 18 декабря вышел
ColorGUI. Для тебя: персонализированный OS-агент, а не просто автоматизация.
- *Mobilerun / Droidrun*: MIT, Manager-Executor петля вместо план-вслепую.
Manager даёт подцель, Executor делает ОДНО действие, Manager сразу
переоценивает. 91.4% AndroidWorld. Плюс отдельный агент для текста и
авто-извлечение знаний о приложениях. Для тебя: tight feedback loop важнее
красивого плана.
- *D-Artemis*: когнитивная петля Thinking, Alignment, Reflection. Перед
исполнением проверка Thought-Action Consistency и Action Correction Agent,
после Status Reflection Agent. 75.8% AndroidWorld, 96.8% ScreenSpot-V2, без
обучения на траекториях. Для тебя: твой арбитр должен стоять ДО действия, а
не после.
- *EcoAgent - Yi-Biao/EcoAgent*: AAAI 2026, устройство+облако. Облачный
Planning, на устройстве Execution и Observation, Pre-Understanding сжимает
экран в текст, облачных вызовов -89%, задержка 3.9с против 15.3с. Для тебя:
как не отправлять каждый скриншот в Gemini и не сжечь бюджет.
- *MapAgent*: память из траекторий, каждая страница приложения как чанк с
UI и путём действий, coarse-to-fine планирование, Decision-maker + Judge.
Для тебя: агент учится на своих прошлых экранах, как человек.
- *MobA / MOBIMEM*: адаптивное планирование с рефлексией, многосторонняя
память, планировщик параллельных подзадач, record-and-replay действий.
AndroidWorld и топ-50 приложений, латентность -9x. Для тебя: память как
OS-сервис, а не как промпт.

2. На устройстве, нативный Android, как ты строишь

- *ClosePaw - imoonkey/closepaw*: Kotlin, нативный харнесс на устройстве,
ReAct, todo + scratchpad как рабочая память, субагенты через
`delegate_task` с чистым handoff, виртуальный дисплей через Shizuku. Для
тебя: самый близкий аналог по стеку, если ты на Kotlin.
- *android-agent-workflow - local-ai-mobile*: Apache-2.0, Android 8+,
Plan-Execute-Observe-Verify, 3-уровневый координатор, Context Distiller
против загрязнения токенов, SQLite сессии, WorkManager с защитой батареи,
команды `/plan`, `/boost`, `/swarm`. Локальные модели
Gemma/Llama/DeepSeek/Phi. Для тебя: готовая библиотека, можно брать как
зависимость, а не писать с нуля.
- *AgentMobile - shubham230523/AgentMobile*: MIT, Rust-ядро +
Kotlin/Compose UI, Android 9+, 30+ провайдеров, батарея и безопасность в
приоритете. Для тебя: если хочешь Rust-ядро под когнитивный движок.
- *IonClaw - ionclaw-org/ionclaw*: C++ оркестратор, ноль зависимостей,
Linux/macOS/Windows/iOS/Android/tvOS/watchOS, мультиагенты с независимыми
моделями/инструментами/воркспейсами, субагенты, память, MCP-сервер,
веб-панель. Для тебя: один движок на телефон и Windows 10.
- *MobileClaw - eggbrid2/mobileClaw*: Kotlin 2.2 + Compose, Android 11+,
арена нескольких моделей в одной комнате, роли, голосование, скрытые
действия, память, локальный/облачный роутинг, MiniAPPs, мост к Codex.
Минус: нет готового APK, безопасность слабая. Для тебя: идея
арены/голосования агентов прямо на телефоне.
- *fetidness/android_agent*: Binder IPC 466 сервисов, Debian proot,
компилятор на устройстве, локальный голос Whisper, `delegate` изолированные
субагенты параллельно, `moa` несколько независимых попыток. Для тебя: сырая
мощь, но привязан к конкретной версии Android.
- *dark_lord - fsaint/dark_lord*: Kotlin, мультипринципальная платформа,
авторизация ниже модели, аудит 30 дней, Room-чекпоинты, фоновые джобы,
Python внутри. Для тебя: паттерн безопасности, модель не решает, что ей
можно, это решает код под ней.
- *AndroidHarness - Sanuu7/AndroidHarness*: MIT, ∼372 звезды,
Kotlin/Compose, кодовый агент на телефоне, Linux-тулчейн, субагенты,
`/goal` работает пока отдельный проверяющий не согласится, что готово,
бюджет и Resume. Для тебя: goal + независимый verifier это когнитивный
паттерн, а не фича.

3. Cognitive OS с Android-клиентом

- *AgentX*: MIT, self-hosted Cognitive OS, 6 паттернов мышления, 4 типа
памяти episodic/semantic/procedural/working, 5 техник recall, фоновая
консолидация, команды агентов с делегированием, Tauri клиент
Windows/macOS/Linux + Android + PWA. Для тебя: самая полная когнитивная
архитектура из открытых, смотреть память и консолидацию.
- *Tai'e AIOS - TangGee/taie-aios*: Apache-2.0, кастомный AOSP 15, Debian
ARM64 внутри system_ext, SELinux Enforcing, мультиагентный кодовый стек
Codex/Kimi/DSH/ARTEMIS, сборка APK на телефоне. Для тебя: уровень ОС, а не
приложения, если захочешь свой телефон-лабораторию.
- *ClawMobile*: smartphone-native runtime, разделение рассуждения и
контроля, Orchestrator + Control Backends + Memory, верификация состояния
после каждого действия, OpenClaw внутри Android. Для тебя:
reasoning-control separation это ключевой принцип, не смешивай мозг и руки
в одном агенте.
- *JaCa-Android*: старый, но важный, BDI-агенты Belief-Desire-Intention на
Android, Agents & Artifacts. Для тебя: классическая когнитивная теория до
LLM, полезно для терминов и архитектуры убеждений/целей.

4. SDK, на которых можно строить свою систему

- *agentlib*: MIT, Dart/Flutter, Android API 21+, субагенты
sync/parallel/background, скиллы, снапшоты, 21 хук, MCP, Gemini Nano и
Apple Foundation Models на устройстве. Для тебя: если не хочешь Kotlin, это
Claude Agent SDK для телефона.
- *Google ADK + A2A*: Agent Development Kit, несколько специализированных
агентов вместо одного огромного, протокол Agent2Agent для discovery и
передачи данных. Для тебя: стандарт, как твои агенты будут находить друг
друга.
- *multi-agent-shogun*: 7 воркеров + 1 стратег, Claude
Code/Codex/Copilot/Kimi параллельно, Android APK для управления голосом с
телефона, память через MCP. Для тебя: иерархия сёгун/стратег/воркеры как
UI-метафора.

*Что я бы украл в твою систему первым, БРО:*

1. Из Minitap: 6 ролей и метакогницию, детект зацикливания и смену стратегии
2. Из D-Artemis: проверку согласованности мысли и действия ДО тапа
3. Из Mobilerun: Manager-Executor по одному действию, а не план на 20 шагов
вслепую
4. Из EcoAgent: сжатие экрана в текст на устройстве, чтобы не слать каждый
скриншот в облако
5. Из AgentX: 4 типа памяти и фоновую консолидацию, а не один векторный
склад
6. Из dark_lord: авторизация ниже модели, агент не может сам себе разрешить
оплату/отправку

Расскажи про свою систему, БРО, мне реально интересно: ты на Kotlin/Compose
или Flutter? Агенты у тебя какие роли уже есть, Planner/Executor/Critic или
своя схема? Модели облачные Gemini/Claude или локальные на телефоне? И
память как делаешь, SQLite, векторка, граф?

Если скинешь свою схему ролей, я сравню её с Minitap и AgentX и скажу, чего
не хватает и где ты уже впереди них.
