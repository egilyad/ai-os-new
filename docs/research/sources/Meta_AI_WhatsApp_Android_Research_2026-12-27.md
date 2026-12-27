# Meta AI WhatsApp — Android cognitive agents and UI research map

**Период источника:** 2026-07-03 — 2026-12-27  
**Статус:** карта направлений и публичных ссылок; первичная проверка проектов не выполнена в рамках этого импорта.

## 1. Два самостоятельных направления Android

В переписке сформировались две разные задачи:
1. Cognitive multi-agent system непосредственно на Android — локальные агенты, phone-use, on-device inference, память, MCP/инструменты и Kotlin/Compose.
2. Android-компаньон и пульт для PC Cognitive OS — удалённые сессии, уведомления, approval inbox, мониторинг и takeover.

Они не должны смешиваться в одну архитектуру: локальный Android-агент и удалённый контроллер ПК имеют разные модели разрешений, сети, хранения и угроз.

## 2. Android agents / phone-use

- [wangzan101/Mika](https://github.com/wangzan101/Mika) — Android phone-use и скрытый второй экран; уже есть отдельная карточка Inbox.
- [ghorbelhamdi/buddy-android](https://github.com/ghorbelhamdi/buddy-android) — floating companion и управление приложениями; уже есть карточка.
- [joungminsung/OpenPhoneUse](https://github.com/joungminsung/OpenPhoneUse) — phone-use проект; уже есть карточка.
- [huecoder/MD3-Agent](https://github.com/huecoder/MD3-Agent)
- [KYRIE66nb/mobile-agent](https://github.com/KYRIE66nb/mobile-agent)
- [yuga-hashimoto/and-code](https://github.com/yuga-hashimoto/and-code)
- [Taku-OS/taku-os](https://github.com/Taku-OS/taku-os)
- [qybaihe/skyphone](https://github.com/qybaihe/skyphone)
- [notef-neighbor/musedive-android](https://github.com/notef-neighbor/musedive-android)
- [alexeyw/knotwork](https://github.com/alexeyw/knotwork) — уже есть карточка.
- [ManojDevarajulu/PocketAgent](https://github.com/ManojDevarajulu/PocketAgent)
- [shubham230523/AgentMobile](https://github.com/shubham230523/AgentMobile)
- [MadeAgents/mobile-use](https://github.com/MadeAgents/mobile-use)
- [X-PLUG/MobileAgent](https://github.com/X-PLUG/MobileAgent)
- [local-ai-mobile/android-agent-workflow](https://github.com/local-ai-mobile/android-agent-workflow)
- [fetidness/android_agent](https://github.com/fetidness/android_agent)
- [hedanbaomi/mobile-agent-runtime](https://github.com/hedanbaomi/mobile-agent-runtime)
- [pslabunibo/jaca-android](https://github.com/pslabunibo/jaca-android)
- [Ayush0Chaudhary/blurr](https://github.com/Ayush0Chaudhary/blurr)
- [minitap-ai/mobile-use](https://github.com/minitap-ai/mobile-use)
- [stedfast-cognition/ampere](https://github.com/stedfast-cognition/ampere) — уже есть карточка.
- [NoHarry/kmp-agent-runtime](https://github.com/NoHarry/kmp-agent-runtime) — уже есть карточка.

## 3. Android UI, Compose и Generative UI

- [NiladriHazra/LiquidDroid](https://github.com/NiladriHazra/LiquidDroid)
- [feice11/mochi-compose](https://github.com/feice11/mochi-compose)
- [NEORUAA/Glasmio](https://github.com/NEORUAA/Glasmio)
- [21ar/open-ui](https://github.com/21ar/open-ui)
- [a2ui-project/a2ui](https://github.com/a2ui-project/a2ui)
- [thesysdev/openui](https://github.com/thesysdev/openui)
- [material-components/material-components-android](https://github.com/material-components/material-components-android)
- [android/nowinandroid](https://github.com/android/nowinandroid)
- [wasabeef/awesome-android-ui](https://github.com/wasabeef/awesome-android-ui)
- [composablehorizons/compose-unstyled](https://github.com/composablehorizons/compose-unstyled)
- [miuix-kotlin-multiplatform/miuix](https://github.com/miuix-kotlin-multiplatform/miuix)
- [compose-fluent/compose-fluent-ui](https://github.com/compose-fluent/compose-fluent-ui)
- [mahozad/awesome-compose-multiplatform](https://github.com/mahozad/awesome-compose-multiplatform)
- [NicosNicolaou16/Material_3_Expressive_List](https://github.com/NicosNicolaou16/Material_3_Expressive_List)
- [dinoy-raj/material-3-expressive-skill](https://github.com/dinoy-raj/material-3-expressive-skill)
- [mfskys/M3E-Skills](https://github.com/mfskys/M3E-Skills)
- [Google Material 3 / Compose docs](https://developer.android.com/develop/ui/compose/designsystems/material3)

## 4. Технологические направления, которые стоит различать

- UI automation: Accessibility, visual coordinates, virtual display, screen capture.
- On-device inference: LiteRT-LM, Gemini Nano, ONNX Runtime и небольшие локальные модели.
- Agent runtime: локальные планировщики, tool execution, memory, workflow, MCP.
- Native UX: Jetpack Compose, Material 3 Expressive, плавающие UI, permission prompts.
- PC ↔ Android bridge: отдельный сетевой контур, авторизация устройства и approval gate.

Упоминание технологии в чате не означает, что конкретный проект действительно её поддерживает. Это нужно проверять в репозитории и документации.

## 5. Официальные ссылки

- [Gemini Nano on Android](https://developer.android.com/ai/gemini-nano)
- [Google ML Kit GenAI](https://developers.google.com/ml-kit/genai)
- [Android Studio](https://developer.android.com/studio)

## 6. Связанные материалы

- [Полный каталог GitHub-ссылок](./Meta_AI_WhatsApp_Complete_Source_Index_2026-12-27.md)
- [PC Cognitive OS и Windows agents](./Meta_AI_WhatsApp_PC_Cognitive_OS_2026-12-27.md)
- [Remote control и approval plane](./Meta_AI_WhatsApp_Remote_Control_2026-12-27.md)
