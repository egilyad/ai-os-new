import type { WikiArticle } from './wiki-types';
export const GEMINI_RESEARCH_ARTICLES: WikiArticle[] = [
  {
    "slug": "gemini-research-index",
    "title": "Gemini research — указатель 20.12.2026",
    "section": "architecture",
    "tags": [
      "gemini-research",
      "research"
    ],
    "freshness": "documented",
    "sources": [
      "Gmail: Иследование новые, gemini-research-md.zip / README.md"
    ],
    "related": [
      "gemini-muse-facebook",
      "gemini-github-shared-memory",
      "gemini-conversation-knowledge-graph",
      "gemini-embedded-browser-research",
      "gemini-chatgpt-github-vs-codex",
      "gemini-youtube-channel-audit",
      "gemini-youtube-upload-research",
      "gemini-youtube-channel-recommendations",
      "gemini-promotion-platforms",
      "gemini-promotion-architecture",
      "paper2agent-research-to-agent"
    ],
    "body": "## Источник\nПисьмо «Иследование новые» от 20.12.2026, архив gemini-research-md.zip: 10 исследовательских документов и README.\n\n## Навигация\n- [[gemini-muse-facebook]] — Gemini research — Muse Agent и Facebook\n- [[gemini-github-shared-memory]] — Gemini research — GitHub как общая память Android и ИИ\n- [[gemini-conversation-knowledge-graph]] — Gemini research — Разговор с ИИ → граф знаний\n- [[gemini-embedded-browser-research]] — Gemini research — Встроенный браузер для ИИ\n- [[gemini-chatgpt-github-vs-codex]] — Gemini research — ChatGPT + GitHub и Codex\n- [[gemini-youtube-channel-audit]] — Gemini research — Аудит YouTube-канала\n- [[gemini-youtube-upload-research]] — Gemini research — Автозагрузка в YouTube\n- [[gemini-youtube-channel-recommendations]] — Gemini research — Рекомендации по YouTube\n- [[gemini-promotion-platforms]] — Gemini research — Площадки продвижения\n- [[gemini-promotion-architecture]] — Gemini research — Архитектура автопродвижения See Guru и OS\n- [[paper2agent-research-to-agent]] — Paper2Agent: научная статья → MCP-инструменты → агент\n\n## Границы\nИсследования и предложения, не спецификация реализованного кода. See Guru и SuperAgents OS — отдельные направления. Полные исходники остаются в архиве письма; здесь представлены конспекты."
  },
  {
    "slug": "gemini-muse-facebook",
    "title": "Gemini research — Muse Agent и Facebook",
    "section": "architecture",
    "tags": [
      "gemini-research",
      "research",
      "2026-12-20"
    ],
    "freshness": "needs-check",
    "sources": [
      "Gmail: Иследование новые (20.12.2026), gemini-research-md.zip / 01_Muse_Agent_i_Facebook.md"
    ],
    "related": [
      "gemini-research-index"
    ],
    "body": "## Содержание исследования\nТри уровня: официальный Pages API, браузерная автоматизация и конвейер генерации контента. В отчёте рассматриваются Muse, подтверждения, ограничения и органическое продвижение.\n## Для OS\nОтделять генерацию, проверку и публикацию. Использовать Social Gateway как границу каналов, а не выдавать агенту бесконтрольный доступ к аккаунтам.\n## Ограничение\nВозможности Muse и условия API требуют отдельной проверки; утверждения отчёта не являются результатом тестирования.\n\n## Источник\nАрхив gemini-research-md.zip из письма «Иследование новые», файл 01_Muse_Agent_i_Facebook.md. Исследовательские утверждения и рекомендации требуют проверки; это конспект, не подтверждение реализации."
  },
  {
    "slug": "gemini-github-shared-memory",
    "title": "Gemini research — GitHub как общая память Android и ИИ",
    "section": "architecture",
    "tags": [
      "gemini-research",
      "research",
      "2026-12-20"
    ],
    "freshness": "needs-check",
    "sources": [
      "Gmail: Иследование новые (20.12.2026), gemini-research-md.zip / 02_GitHub_obschaya_pamyat_Android.md"
    ],
    "related": [
      "gemini-research-index"
    ],
    "body": "## Предложение\nПриватный репозиторий с README, core/USER.md, core/RULES.md, проектными HANDOFF.md и журналом решений. Markdown, Git и Obsidian обеспечивают переносимость между сессиями.\n## Протокол\nЧитать ядро и handoff перед работой; записывать датированный итог с источником; избегать параллельной перезаписи; периодически сжимать контекст. Секреты не коммитить.\n## Для OS\nСопоставить с Wiki-Brain, проектной памятью и графом. Git — журнал и транспорт, не замена локальной БД.\n\n## Источник\nАрхив gemini-research-md.zip из письма «Иследование новые», файл 02_GitHub_obschaya_pamyat_Android.md. Исследовательские утверждения и рекомендации требуют проверки; это конспект, не подтверждение реализации."
  },
  {
    "slug": "gemini-conversation-knowledge-graph",
    "title": "Gemini research — Разговор с ИИ → граф знаний",
    "section": "architecture",
    "tags": [
      "gemini-research",
      "research",
      "2026-12-20"
    ],
    "freshness": "needs-check",
    "sources": [
      "Gmail: Иследование новые (20.12.2026), gemini-research-md.zip / 03_Razgovor_s_II_v_graf.md"
    ],
    "related": [
      "gemini-research-index"
    ],
    "body": "## Модель\nУзлы Concept, Project, Decision, Task, Question, Tool, Source; связи с датой, источником и уверенностью. Устаревшие решения помечаются superseded.\n## Конвейер\nИзвлечение сущностей и связей, нормализация, дедупликация, сохранение и выбор релевантного подграфа. Варианты: Markdown с wiki-ссылками, Obsidian, Graphiti, Cognee, LightRAG, LLM Wiki.\n## Для OS\nСвязать Project Graph и Topic Graph; хранить происхождение фактов и историю решений. Сравнение движков в отчёте — исследовательское, не выбор зависимости.\n\n## Источник\nАрхив gemini-research-md.zip из письма «Иследование новые», файл 03_Razgovor_s_II_v_graf.md. Исследовательские утверждения и рекомендации требуют проверки; это конспект, не подтверждение реализации."
  },
  {
    "slug": "gemini-embedded-browser-research",
    "title": "Gemini research — Встроенный браузер для ИИ",
    "section": "architecture",
    "tags": [
      "gemini-research",
      "research",
      "2026-12-20"
    ],
    "freshness": "needs-check",
    "sources": [
      "Gmail: Иследование новые (20.12.2026), gemini-research-md.zip / 04_Vstroennyj_brauzer_dlya_II.md"
    ],
    "related": [
      "gemini-research-index"
    ],
    "body": "## Задача\nНавигация, DOM или accessibility tree, сохранение сессий, takeover для 2FA, ограничение контекста и защита от prompt injection.\n## Варианты\nPlaywright MCP, browser-use, Stagehand, Steel Browser, облачная инфраструктура. Изолированный профиль, allowlist доменов и подтверждение внешних действий.\n## Для OS\nСопоставить с Browser Operator, Secure Vault и планом session/takeover. Не считать предложенную архитектуру уже реализованной.\n\n## Источник\nАрхив gemini-research-md.zip из письма «Иследование новые», файл 04_Vstroennyj_brauzer_dlya_II.md. Исследовательские утверждения и рекомендации требуют проверки; это конспект, не подтверждение реализации."
  },
  {
    "slug": "gemini-chatgpt-github-vs-codex",
    "title": "Gemini research — ChatGPT + GitHub и Codex",
    "section": "architecture",
    "tags": [
      "gemini-research",
      "research",
      "2026-12-20"
    ],
    "freshness": "needs-check",
    "sources": [
      "Gmail: Иследование новые (20.12.2026), gemini-research-md.zip / 05_ChatGPT_GitHub_vs_Codex.md"
    ],
    "related": [
      "gemini-research-index"
    ],
    "body": "## Разделение работы\nChatGPT с GitHub — чтение, исследование, архитектурное планирование и небольшие изменения через API. Codex — среда исполнения, многофайловые изменения, команды, тесты и исправления.\n## Рабочий цикл\nИсследование и критерии приёмки → реализация и тесты → ревью отчёта и диффа. Возможности и лимиты зависят от текущего продукта и плана; сверять с актуальной документацией.\n\n## Источник\nАрхив gemini-research-md.zip из письма «Иследование новые», файл 05_ChatGPT_GitHub_vs_Codex.md. Исследовательские утверждения и рекомендации требуют проверки; это конспект, не подтверждение реализации."
  },
  {
    "slug": "gemini-youtube-channel-audit",
    "title": "Gemini research — Аудит YouTube-канала",
    "section": "components",
    "tags": [
      "gemini-research",
      "research",
      "2026-12-20"
    ],
    "freshness": "needs-check",
    "sources": [
      "Gmail: Иследование новые (20.12.2026), gemini-research-md.zip / 06_Audit_YouTube_Evgeny_Gilyadov.md"
    ],
    "related": [
      "gemini-research-index"
    ],
    "body": "## Снимок на 20.12.2026\nВ отчёте рассмотрены 15 видео, два направления: See Guru и SuperAgents OS. Предлагается разделить аудитории и языки по плейлистам, исправить метаданные тестовых видео и ссылки.\n## Приоритеты\nПроверить шесть видео с датами вместо названий; исправить описание 1JlUjtAQ4SY и ссылку в qyVvJ7oiVHc. Для OS — инженерные демо дебатов и локальной памяти. Перед публикацией — ручное одобрение.\n## Ограничение\nЭто исторический аудит, текущее состояние канала не проверено.\n\n## Источник\nАрхив gemini-research-md.zip из письма «Иследование новые», файл 06_Audit_YouTube_Evgeny_Gilyadov.md. Исследовательские утверждения и рекомендации требуют проверки; это конспект, не подтверждение реализации."
  },
  {
    "slug": "gemini-youtube-upload-research",
    "title": "Gemini research — Автозагрузка в YouTube",
    "section": "components",
    "tags": [
      "gemini-research",
      "research",
      "2026-12-20"
    ],
    "freshness": "needs-check",
    "sources": [
      "Gmail: Иследование новые (20.12.2026), gemini-research-md.zip / 07_Avtozagruzka_v_YouTube.md"
    ],
    "related": [
      "gemini-research-index"
    ],
    "body": "## Кандидаты\ndarkzOGx/youtube-automation-agent, alimaandev/shortube, aayushbaluni/Video-Automation-Creation, VenuGarlapati26/YouTube-ai-automation; отдельно ZubeidHendricks/youtube-mcp-server для чтения.\n## Предложение\nOAuth и YouTube Data API, генерация сценария, озвучка, рендер, метаданные, приватная загрузка и ручное одобрение. Проверять квоты, лицензии и фактические возможности репозиториев. Токены не хранить в Git.\n\n## Источник\nАрхив gemini-research-md.zip из письма «Иследование новые», файл 07_Avtozagruzka_v_YouTube.md. Исследовательские утверждения и рекомендации требуют проверки; это конспект, не подтверждение реализации."
  },
  {
    "slug": "gemini-youtube-channel-recommendations",
    "title": "Gemini research — Рекомендации по YouTube",
    "section": "components",
    "tags": [
      "gemini-research",
      "research",
      "2026-12-20"
    ],
    "freshness": "needs-check",
    "sources": [
      "Gmail: Иследование новые (20.12.2026), gemini-research-md.zip / 08_Rekomendacii_po_YouTube_kanalu.md"
    ],
    "related": [
      "gemini-research-index"
    ],
    "body": "## План\nУпаковать тестовые ролики, разделить технический и языковой контент, связать Shorts с длинными видео и профилем. Для OS — демо дебатов, IndexedDB и роутинга; для See Guru — практические языковые сценарии.\n## Ритм\nВ отчёте предложены 2–3 подготовленных ролика в неделю и полуавтоматическая публикация с проверкой. Рекомендации, не гарантии охвата.\n\n## Источник\nАрхив gemini-research-md.zip из письма «Иследование новые», файл 08_Rekomendacii_po_YouTube_kanalu.md. Исследовательские утверждения и рекомендации требуют проверки; это конспект, не подтверждение реализации."
  },
  {
    "slug": "gemini-promotion-platforms",
    "title": "Gemini research — Площадки продвижения",
    "section": "components",
    "tags": [
      "gemini-research",
      "research",
      "2026-12-20"
    ],
    "freshness": "needs-check",
    "sources": [
      "Gmail: Иследование новые (20.12.2026), gemini-research-md.zip / 09_Raznye_ploschadki_dlya_prodvizheniya.md"
    ],
    "related": [
      "gemini-research-index"
    ],
    "body": "## Два независимых направления\nSee Guru: языковые сообщества, Telegram, короткие видео, статьи. SuperAgents OS: Show HN, профильные Reddit, Habr, Dev.to, LinkedIn, Discord.\n## Ограничения\nУчитывать правила площадок, раскрывать реферальный характер ссылок, не использовать спам. Продвижение See Guru — отдельная бизнес-задача, не компонент OS.\n\n## Источник\nАрхив gemini-research-md.zip из письма «Иследование новые», файл 09_Raznye_ploschadki_dlya_prodvizheniya.md. Исследовательские утверждения и рекомендации требуют проверки; это конспект, не подтверждение реализации."
  },
  {
    "slug": "gemini-promotion-architecture",
    "title": "Gemini research — Архитектура автопродвижения See Guru и OS",
    "section": "architecture",
    "tags": [
      "gemini-research",
      "research",
      "2026-12-20"
    ],
    "freshness": "needs-check",
    "sources": [
      "Gmail: Иследование новые (20.12.2026), gemini-research-md.zip / 10_Arhitektura_avtoprodvizheniya_SeeGuru_ai-os-new.md"
    ],
    "related": [
      "gemini-research-index"
    ],
    "body": "## Конвейер\nИдея → оркестратор → адаптация под площадку → review → публикация → аналитика UTM. Два раздельных потока: See Guru и SuperAgents OS.\n## Этапы\nСначала метаданные и ссылки; затем исследование n8n, Postiz и кросс-постинга; далее видео-конвейер и мониторинг. Проверять возможности и разрешения API, не публиковать без согласования.\n## Для OS\nОбщие механизмы подготовки и одобрения можно сопоставить с Social Gateway; бизнес-контент и реферальные данные не смешивать с ядром OS.\n\n## Источник\nАрхив gemini-research-md.zip из письма «Иследование новые», файл 10_Arhitektura_avtoprodvizheniya_SeeGuru_ai-os-new.md. Исследовательские утверждения и рекомендации требуют проверки; это конспект, не подтверждение реализации."
  }
];
