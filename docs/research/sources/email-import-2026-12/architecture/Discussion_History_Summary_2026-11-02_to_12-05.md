# Discussion history summary — 2 November to 5 December 2026

**Source email:** «Сводка наших обсуждений и проектов — 2 ноября–5 декабря 2026»  
**Gmail thread:** `1a247a942552d526`  
**Source date:** 5 December 2026  
**Handling:** historical context; not a current implementation/status report.

## Сводка обсуждений: 2 ноября — 5 декабря 2026


 Собрал восстановленные темы, проекты и ссылки из наших разговоров. Где адрес не сохранился полностью, я это отметил, а не стал угадывать.



## 1. SuperAgents OS — развитие и коммиты


 [Репозиторий SuperAgents OS](https://www.google.com/url?q=https://github.com/egilyad/ai-os-new&source=gmail&ust=1796585004528000&sa=E) · [История коммитов](https://www.google.com/url?q=https://github.com/egilyad/ai-os-new/commits/main&source=gmail&ust=1796585004528000&sa=E)


 

- 2 ноября: последовательность Plugins → Research Cockpit → Debates → Agents. Research Cockpit объединяет Research Engine, Debates, Knowledge Generator, Wiki/Wiki-Brain и CoverageLens. Обсуждался цикл внутренний анализ → внешние аналоги → сопоставление → roadmap → SPEC/PREP/REF → разработка; создано около 72 документов, реализация продвинулась примерно до середины.


- 1–2 ноября: Cognitive Intelligence, OrchestrationService, AgentRuntime, Council/Forum Runtime, LLM Bridge, Role Library, Topology и тесты безопасности/lifecycle. Коммиты: [94ba8fc](https://www.google.com/url?q=https://github.com/egilyad/ai-os-new/commit/94ba8fc&source=gmail&ust=1796585004528000&sa=E), [90ebb19](https://www.google.com/url?q=https://github.com/egilyad/ai-os-new/commit/90ebb19&source=gmail&ust=1796585004528000&sa=E), [8b4463d](https://www.google.com/url?q=https://github.com/egilyad/ai-os-new/commit/8b4463d&source=gmail&ust=1796585004528000&sa=E), [3cd7d18](https://www.google.com/url?q=https://github.com/egilyad/ai-os-new/commit/3cd7d18&source=gmail&ust=1796585004528000&sa=E), [6a78d43](https://www.google.com/url?q=https://github.com/egilyad/ai-os-new/commit/6a78d43&source=gmail&ust=1796585004528000&sa=E), [0d0a8d2](https://www.google.com/url?q=https://github.com/egilyad/ai-os-new/commit/0d0a8d2&source=gmail&ust=1796585004528000&sa=E), [bede629](https://www.google.com/url?q=https://github.com/egilyad/ai-os-new/commit/bede629&source=gmail&ust=1796585004528000&sa=E).


- Повторная проверка истории GitHub: в доступной выборке последние коммиты доходили до 26 ноября. [1e96f3d](https://www.google.com/url?q=https://github.com/egilyad/ai-os-new/commit/1e96f3dbb53d24b70b2649e7046e38e1c22fffae&source=gmail&ust=1796585004528000&sa=E) — Replay/checkpoints; [f7ad379](https://www.google.com/url?q=https://github.com/egilyad/ai-os-new/commit/f7ad379eede1e33a7cb6b2f1d88ee9431b855501&source=gmail&ust=1796585004528000&sa=E) — подтверждения опасных массовых/admin-действий; [82f30cd](https://www.google.com/url?q=https://github.com/egilyad/ai-os-new/commit/82f30cd15fc94bf36e20a431de658db061fe71ea&source=gmail&ust=1796585004528000&sa=E) — UX и Computer Use gate; [e1dc93a](https://www.google.com/url?q=https://github.com/egilyad/ai-os-new/commit/e1dc93aede58aee41584ebd100b1b0628e3e6ca3&source=gmail&ust=1796585004528000&sa=E) — исправление бесконечного fallback при 429; [d34a48c](https://www.google.com/url?q=https://github.com/egilyad/ai-os-new/commit/d34a48c915d0f5b86bd79a1be3511a51da642ecd&source=gmail&ust=1796585004528000&sa=E) и [c78f16f](https://www.google.com/url?q=https://github.com/egilyad/ai-os-new/commit/c78f16ff9bed44c6cfa951215113591c86e8f01d&source=gmail&ust=1796585004528000&sa=E) — Veto и проверка ответов Assistant; [0a83481](https://www.google.com/url?q=https://github.com/egilyad/ai-os-new/commit/0a8348133fb79b9781b15f3561a62da3835a0da0&source=gmail&ust=1796585004528000&sa=E) — авторизация мутаций Crew; [94efaab](https://www.google.com/url?q=https://github.com/egilyad/ai-os-new/commit/94efaab37ac0d07c0ead58a84431e12d32145b9f&source=gmail&ust=1796585004528000&sa=E) — защита от внутренних сетей/DNS rebinding; [f89235d](https://www.google.com/url?q=https://github.com/egilyad/ai-os-new/commit/f89235d160d9364d5093067a489f9640f83b9581&source=gmail&ust=1796585004528000&sa=E) — SSE replay и tenant filtering.


- Другие темы коммитов: секреты и session storage, цепочки памяти, Dexie/data integrity, общий HTTP stack, persistent LLM budget hard-stop, rate limits между вкладками, CAS/fencing locks, изоляция процессов и окружения, Zod validation, backup/restore, mock provider onboarding.

 

## 2. Архитектура автономного развития


 

- 26 ноября: GitHub — внешний каталог отрасли, который не нужно дублировать. Наблюдать repositories, commits, releases, issues, pull requests, discussions и dependencies; связка GitHub API + MCP + Skills + Technology Graph.


- Пятизвенная схема: Technology Scout → Technology Analyst → Solution Architect → Human + AI Review → Coding Agent. Четыре специализированных агента плюс совместный этап пользователя и ChatGPT.


- Два графа: Technology Graph — внешняя экосистема агентных технологий; OS Architecture Graph — фактическое состояние SuperAgents OS. Coding Agent обновляет второй граф после проверенных изменений и тестов.


- Второе исследовательское направление — Windows/Desktop Ecosystem Integration: выход за рамки браузера и TypeScript; подключение программ и нативных компонентов на Python, Rust, C++, C# и других языках. Obsidian уже используется агентами как инфраструктура знаний.

 

## 3. OpenCode, Obsidian, память и агентные инструменты


 

- [OpenCode Wiki / Agent Wiki](https://www.google.com/url?q=https://github.com/donikgilyadov-a11y/opencode-wiki&source=gmail&ust=1796585004528000&sa=E) (24 ноября): обсуждались 41 skill и 14 plugins.


- [Kompl](https://www.google.com/url?q=https://github.com/tuirk/Kompl&source=gmail&ust=1796585004528000&sa=E) (4 декабря): open-source самообновляющаяся LLM Wiki, knowledge graph, MCP и CLI.


- [MegaMemory](https://www.google.com/url?q=https://github.com/0xK3vin/MegaMemory&source=gmail&ust=1796585004528000&sa=E) (4 декабря): долговременная память AI-агента, граф знаний, MCP, SQLite, embeddings и слияние конфликтующих веток.


- [Second Brain Starter](https://www.google.com/url?q=https://github.com/coleam00/second-brain-starter&source=gmail&ust=1796585004528000&sa=E) (5 декабря): starter/generator для персонального AI second brain.


- [Second Brain Research Dashboard](https://www.google.com/url?q=https://github.com/coleam00/second-brain-research-dashboard&source=gmail&ust=1796585004528000&sa=E) (5 декабря): dashboard для визуализации Markdown-исследований.


- [Ergo AI Model docs](https://www.google.com/url?q=https://ergoaimodel.com/docs&source=gmail&ust=1796585004528000&sa=E) (5 декабря): обсуждались заявленные скорость и API.


- [APK Installer](https://www.google.com/url?q=https://github.com/Paving-Base/APK-Installer&source=gmail&ust=1796585004528000&sa=E) (4 декабря): Windows-программа для установки APK через ADB по USB/Wi-Fi, ARM64/x86/x64.


- [Free AI API](https://www.google.com/url?q=https://freeaiapi.org/&source=gmail&ust=1796585004528000&sa=E) (4 декабря): каталог бесплатных AI API и моделей.


- [GitHub-профиль tonbistudio](https://www.google.com/url?q=https://github.com/tonbistudio&source=gmail&ust=1796585004528000&sa=E) (4 декабря): обзор профиля и проектов.


- Kiteline (4 декабря): дистанционное управление Claude Code/Codex/OpenCode-агентами с телефона, мониторинг сессий и подтверждения; точный URL не сохранился.


- Mind2Flow / GraphOS — AI Thinking OS (4 декабря): обсуждались система мышления и графовое представление; точный URL сайта и публичного репозитория не восстановился.

 

## 4. YouTube и материалы


 

- [Nate Herk — Building a Personal AI Operating System with Claude Code](https://www.google.com/url?q=https://youtu.be/bCljOfCH8Ms?si%3D9sX9fhLBHnKG8wYO&source=gmail&ust=1796585004529000&sa=E) (4 декабря): личная AI OS, память, проекты и рабочий контекст.


- [Видео о доверенной LLM Wiki в Obsidian](https://www.google.com/url?q=https://youtu.be/ymi-B5eT2gQ?si%3DTvdBcHakYGoJhAe_&source=gmail&ust=1796585004529000&sa=E) (4 декабря): Hermes, Review Companion, Agentic Librarian, Bronze → Silver → Gold, human-in-the-loop и проверка происхождения знаний.


- Также обсуждалась связка Claude Code + Obsidian + Telegram: Telegram Exporter, GitHub Desktop, Obsidian Git, cloud.md, граф знаний и LLM OS. Дополнительные адреса из описания: Telegram invite [https://t.me/+NmiOwLnt.](https://www.google.com/url?q=https://t.me/%2BNmiOwLnt.&source=gmail&ust=1796585004529000&sa=E).. (ссылка обрезана) и [taplink.cc/rixai](https://www.google.com/url?q=https://taplink.cc/rixai&source=gmail&ust=1796585004529000&sa=E).

 

## 5. Другие темы


 

- [Habr — компании](https://www.google.com/url?q=https://habr.com/ru/companies&source=gmail&ust=1796585004529000&sa=E) (4 декабря): просмотр компаний и разработческих материалов.


- MiniMax-M4 (3 декабря): обсуждалась новая модель; в разговоре упоминались MoE, 2.74T параметров, 66B активных, контекст 1M, мультимодальность и агентное программирование. Точный официальный URL не сохранился.


- MEXC/Bitcoin (4 декабря): требование верификации для торговли; средства оставались в USDT, покупка BTC не прошла.


- Повседневные темы: доступная еда, фрукты, йогурт, кофе с молоком, орехи и варёные яйца.

 

## 6. Orca и Herdr — новый класс Windows-программ для агентов


 

- [Orca](https://www.google.com/url?q=https://orca.dev/&source=gmail&ust=1796585004529000&sa=E): среда для параллельных coding-агентов, рабочих пространств и отдельных worktrees.


- [Herdr](https://www.google.com/url?q=https://herdr.dev/&source=gmail&ust=1796585004529000&sa=E): координация coding-агентов и терминальных сессий. Особенно заинтересовал Herdr Core как отдельный runtime/CLI/API для возможной интеграции в SuperAgents OS.


- [Herdr Core](https://www.google.com/url?q=https://github.com/herdrdev/herdr-core&source=gmail&ust=1796585004529000&sa=E) · [Herdr Desktop](https://www.google.com/url?q=https://github.com/herdrdev/herdr-app&source=gmail&ust=1796585004529000&sa=E) · [Herdr agent automation docs](https://www.google.com/url?q=https://herdr.dev/tui/docs/agent-automation/&source=gmail&ust=1796585004529000&sa=E).

 
  Общий вывод:  SuperAgents OS развивается в сторону общей интеллектуальной среды компьютера, объединяющей собственных агентов и графы, внешние AI-системы, Windows-приложения и специально создаваемые нативные программы. Браузерный TypeScript-проект остаётся одним из центров, но больше не задаёт границы всей системы.


  Примечание:  Сводка восстановлена по доступной истории чатов и результатам проверки GitHub. Упоминание проекта не означает, что он уже интегрирован. Недостающие URL не угадывались.
