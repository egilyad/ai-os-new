<!-- АВТОСГЕНЕРАЦИЯ: файл создан scripts/gen-wiki-docs.mjs из корпуса Wiki (src/components/WikiPanel). Не редактировать вручную. -->

# Открытая агентная маркетинговая ОС: глубокое техническое исследование семи GitHub-проектов и архитектура интеграции на SuperAgents OS

> Раздел: **Исследования и технологии** · Статус: documented · Теги: исследования, business-track

Источники: `docs/research/sources/Report_Marketing_OS_RU.md`

# Открытая агентная маркетинговая ОС: глубокое техническое исследование семи GitHub-проектов и архитектура интеграции на SuperAgents OS

**Дата:** 13 декабря 2026 · **Формат:** MD + PDF · **Язык:** русский (технические идентификаторы и названия продуктов оставлены в оригинале)
**Базовый репозиторий пользователя:** [egilyad/ai-os-new](https://github.com/egilyad/ai-os-new/) (SuperAgents OS v4.5.0) — архитектура интеграции (часть 6) проектируется на его основе.

---

## 1. Executive Summary

Семь исследованных проектов — это **не единая платформа, а три разных слоя**, которые в видеоролике представлены как целостная система, но фактически связаны только общим форматом агентных навыков (Agent Skills): (1) **слой исполнения** — четыре набора скиллов (last30days, marketingskills, taste-skill, Generative-Media-Skills), представляющие собой Markdown- и JS-инструкции для кодинг-агентов (Claude Code, Codex, Cursor, OpenCode); (2) **слой организации** — Valgist AI Marketing Engine, самодостаточный движок из 31 профильного агента с общей базой знаний; (3) **слой дистрибуции и лидов** — Postiz (публикация в 14 соцсетей, AGPL-3.0) и OpenReply (Instagram «комментарий → DM», MIT). Ни один из семи проектов сам по себе не закрывает полный цикл «исследование → производство контента → публикация → захват лидов → CRM → аналитика»: отсутствуют CRM, валидация лидов, распределённое хранилище знаний и наблюдаемость.

Ключевые верифицированные выводы. **Valgist** (MIT, v1.0.0) — самый зрелый организационный каркас: 31 агент генерируются из одного массива в `generate-profiles.js`, работают над общей Markdown knowledge base, изменения в «мозг» организации проходят ревью и промоушен, work orders имеют проверяемые критерии приёмки, 55 офлайн-проверок целостности (`npm run eval`); но ни одна интеграция не подключена — агенты честно помечают данные `[AWAITING DATA]`. **last30days** (MIT, v4.10.0) — единственный реальный механизм дискавери: 30+ публичных источников (Reddit, X, YouTube, TikTok, HN, Polymarket, GitHub и др.), поиск через OpenAI web_search с доменными фильтрами и xAI/Bird API; ядро — Python 3.12+, ключей требует по желанию (Reddit/HN работают без ключей). **marketingskills** (MIT, 53 скилла) — методологическая библиотека от prospecting (с модулем compliance) до CRO. **taste-skill** (MIT, v2.5.1) — дизайн-скилл с checker/finish-gate в реальном браузере. **Generative-Media-Skills** — 13 экспертных скиллов поверх **платного** muapi.ai (заявление «free unlimited» из видео относится к открытости обёртки, а не к генерации). **Postiz** — единственный компонент уровня production (монорепо NestJS+React, 14 платформ, public API, Node SDK, n8n-нода, 16 агентных интеграций включая MCP-сервер), но AGPL-3.0 требует открытия исходников при модификации. **OpenReply** (MIT, Next.js 16 + Prisma + PostgreSQL + Redis) — этичная механика «keyword → DM» через официальный Meta API с tracked links, rate-limit 750/час, MCP и read-only API.

Итоговая рекомендация (детали — часть 9): строить систему на **SuperAgents OS** пользователя (v4.5.0) как на ядре оркестрации и интерфейса, загрузив в него скиллы четырёх скилл-наборов как «библиотеку компетенций»; Valgist взять как образец организационной модели (work orders, read-only brain, промоушен через ревью), а не как обязательный рантайм; Postiz и OpenReply вынести в отдельные сервисы; CRM/аналитику/автоматизацию добрать из проверенных альтернатив (Twenty, Umami, Activepieces). Пилот для школы английского (часть 7) реализуем по сценарию A почти без затрат, и лишь 3 из 7 проектов критичны для него (last30days, marketingskills, OpenReply).

---

## 2. Методология и верификация

Все семь репозиториев и репозиторий пользователя склонированы (shallow) и исследованы по исходному коду: README, SKILL.md, package.json/docker-compose, скрипты, docs/, шаблоны. Версии и лицензии взяты из файлов репозиториев (не из видео и не из звёзд). Дополнительно два исследовательских сабпроцесса верифицировали 30+ альтернативных проектов по живым данным GitHub (releases atom, commits atom, LICENSE) на 13 декабря 2026 — в таблицах части 8. Факты из кода помечаются уровнем уверенности: **HIGH** — прочитано в исходниках этой сессии; **MEDIUM** — из README/документации репозитория; **LOW/предположение** — оценка автора отчёта. Приложения, требующие ключей (muapi, Meta App Review), оценивались по их документации. Стоимость API — оценки на декабрь 2026 (цены провайдеров меняются; перед бюджетом сверять с тарифными страницами).

## 3. Сравнительная таблица семи проектов

| Критерий | last30days | marketingskills | taste-skill | Generative-Media | Valgist | Postiz | OpenReply |
|---|---|---|---|---|---|---|---|
| Что это | агентный соц-поиск | 53 маркетинг-скилла | дизайн-скилл лендингов | 13 медиа-скиллов | движок 31 агента | платформа публикации | Instagram коммент→DM |
| Версия | 4.10.0 | (библиотека) | 2.5.1 | (скиллы) | 1.0.0 | 1.0.0 (монорепо) | 0.1.0 |
| Лицензия | MIT | MIT | MIT | MIT | MIT | **AGPL-3.0** | MIT |
| Тип артефакта | Python-движок + SKILL.md | SKILL.md + справочники | SKILL.md + .mjs-скрипты | SKILL.md + shell поверх muapi-cli | Node-приложение + 2 контейнера | NestJS+React монорепо | Next.js 16 + Prisma |
| Рантайм | Python 3.12+, хост-агент | хост-агент (Claude Code и 50+ Agent Skills-хостов) | хост-агент + Node | хост-агент + Node (muapi-cli) | Docker (WebUI :8787, Admin :8321) | Docker/K8s, pnpm | Vercel + PostgreSQL + Redis + worker |
| MCP | нет (CLI-скилл) | партнёрские MCP (AISA, Manifold и др.) | нет | есть (muapi MCP-серверы) | нет | **есть** (postiz.com/mcp, 16 агентных интеграций) | **есть** (read-only API + MCP) |
| API-стоимость | опциональные ключи (OpenAI/xAI/…); Reddit/HN/GitHub бесплатно | 0 (методология) | 0 (скрипты локальны) | **muapi.ai — платный** | Anthropic/любой LLM-ключ | 0 (self-host) | 0; Zernio — опционально платный |
| Windows | Python — да; часть CLI-помощников POSIX | да (просто markdown) | да (Node) | да (Node, bash-скрипты через Git Bash) | **да — bin/valgist.cmd + Docker Desktop** | Docker Desktop/WSL | Vercel/Docker |
| Данные/память | JSON-экспорты, отчёты | файлы проекта | файлы проекта | media_outputs/ | knowledge/ (Markdown, read-only brain) | PostgreSQL | PostgreSQL + Redis |
| Зрелость | высокая (v4.x, CI, evals) | высокая (53 скилла, evals-скрипты) | высокая (v2.5.1, gate) | средняя (обёртка API) | ранняя (v1.0.0, но 55 evals) | **production** | ранняя (v0.1.0) |
| Для какой части ОС | дискавери (9) | стратегия/копирайтинг (4-5) | дизайн (6) | медиа (7) | организация (все роли) | дистрибуция (8) | лид-захват (9-10) |

![Карта слоёв](https://raw.githubusercontent.com/egilyad/ai-os-new/main/docs/research/attachments/mkt1_stack.png)

*Рисунок 1: семь проектов по слоям: исполнение (скиллы), организация (Valgist, SuperAgents OS), дистрибуция/лиды (Postiz, OpenReply).*

## 4. Часть 1. Индивидуальный технический анализ

Ниже — сводки по каждому проекту; факты уровня HIGH (из кода) без пометки, оценки — с пометкой «оценка». Сравнение см. в таблице раздела 3.

**last30days-skill (mvanhorn).** Архитектура: Python-движок (skill запускает команды через хост-агент; preflight сам находит валидный интерпретатор Python 3.12+ и печатает `LAST30DAYS_PYTHON=...`), параллельные поисковые воркеры (`ThreadPoolExecutor`), нормализация → фильтрация → скоринг → дедупликация, синтез агентом-«судьёй». 30+ источников: Reddit (через OpenAI Responses API `web_search` с `allowed_domains: ["reddit.com"]`), X (bundled «Bird» или xAI API; `X_BEARER_TOKEN`, а для cookie-режима `AUTH_TOKEN`/`CT0`), YouTube (транскрипты), TikTok, Instagram Reels, HN, Polymarket, GitHub (PR-velocity), Digg/arXiv/Techmeme/Yahoo Finance (pp-cli-помощники), LinkedIn, Meta Ads, Threads, Pinterest, Bluesky, Perplexity, dev.to, Telegram (ScrapeCreators), Trustpilot (сессия), Amazon (Bright Data), патенты и careers-страницы (сигналы найма). Установка: `/plugin marketplace add mvanhorn/last30days-skill` (Claude Code) или `npx skills add … -g` (50+ хостов). Безопасность: 13+ опциональных env-ключей (SKILL.md metadata.openclaw.optionalEnv); cookie-режим X означает передачу сессии браузера — риск аккаунта. Ограничения vs маркетинг: «#1 agentic social search engine» — это про GitHub Trending, не про качество поиска; X-поиск зависит от платного API или cookie-сессии; поиск — по людям и темам, не по «покупательному интенту».

**marketingskills (coreyhaines31).** 53 скилла (ab-testing, ads, ai-seo, attribution, churn-prevention, cold-email, community-marketing, competitor-profiling, copywriting, cro, customer-research, directory, emails, lead-magnet, pricing, prospecting, referrals, revops, seo-audit, social, video и др.), каждый — папка SKILL.md + references/*.md (у prospecting: b2b-prospecting, data-sources, compliance, demand-signals, enrichment-playbook, signal-plays, saas-prospecting, account-research…). «product-marketing» — фундамент: каждый скилл читает его первым. Инфраструктура качества: scripts/ (evals триггеров, проверка версий/скрытого контента, упаковка релизов). Партнёрская программа: верифицированные платные интеграции (Converly, AISA, Manifold MCP, Livestorm, AXL, Omnia, Ploy) честно помечены и не влияют на рекомендации ядра (PARTNERS.md). Инструментальные коннекторы — tools/SETUP.md (scoped credentials, первый read-only результат). Ограничение: это методология, не софт — вся численная работа зависит от подключённых агентом API.

**taste-skill (Leonxlnx).** v2.5.1, «anti-slop frontend skill»: строит лендинги уровня figma.com/x.ai (по заявлению), с реальными фотографиями, шейдерами только на tech/gaming, микро-взаимодействиями; scripts/*.mjs — photos (подбор фото), shoot, fx-gallery, consistency, perf, copy-lint, gate (finish-gate проверяет результат в реальном браузере), start, moments, icons, effects; references/ — layout-v4, copy, icons, effects-creative. install.sh ставит в хост-агент. Работает в static HTML/CSS или существующих React/Next/Vue/Svelte/Astro/Tailwind проектах. TasteCode — отдельное десктоп-приложение (тот же автор). Оценка: лучший из четырёх по «продуктовой» дисциплине — gate-механика превращает вкус в проверяемый чеклист.

**Generative-Media-Skills (SamurAIGPT).** 13 скиллов `.opencode/skills/muapi-*` (youtube-shorts, social-media-video, youtube-thumbnail, product-video-ad-maker, instagram-post, ai-clipping, logo-creator, ui-design, cinema-director, ad-creative, ugc-video-factory, nano-banana, seedance-2) + core/media/*.sh (create-music, image-to-video). Всё делегируется `muapi-cli` (npm) с `MUAPI_API_KEY` — **генерация платная** (muapi.ai, кредиты; модели MiniMax H3, Seedance 2/2.5, FLUX 3, Wan 3, GPT-Image, Grok Imagine, Midjourney, Suno). Режимы: `--view`, `--jq`, структурные JSON-выходы и коды выхода — agent-native. Ограничение vs маркетинг: «Free Unlimited» из названия видео означает лишь открытый исходный код обёртки; каждый медиафайл стоит денег на MuAPI (оценка: центы-доллары за артефакт, зависит от модели).

**Valgist (jknigel).** Детально — раздел 5.

**Postiz (gitroomhq).** Монорепо pnpm: apps/{backend (NestJS), frontend (React), commands, orchestrator, extension, sdk}, libraries/{helpers, nestjs-libraries, react-shared-libraries}. 14 платформ публикации: Instagram, YouTube, Dribbble, LinkedIn, Reddit, TikTok, Facebook, Pinterest, Threads, X, Slack, Discord, Mastodon, Bluesky. Агентные интеграции: 16 иконок — ChatGPT, Claude, Claude Code, Codex, Cursor, OpenClaw, Hermes, Grok, Muse, Perplexity Computer, nanoclaw, Paperclip, AI Agents CLI и **MCP-сервер** (postiz.com/mcp); Public API + NodeJS SDK (`@postiz/node`) + n8n-нода + Make.com. Функции планирования/аналитики/командной работы — зрелые (production у gitroom). Лицензия **AGPL-3.0** — критично для встраивания (раздел 15). Self-host: docker-compose, но стек тяжёлый (база, Redis, очереди).

**OpenReply (diwennee).** «Open-sourced ManyChat»: Next.js 16 (dashboard + API + OAuth callback + webhook), Prisma, **обязательно** PostgreSQL + Redis + running worker + email-доставка; деплой на Vercel (бесплатный URL без домена). Механика: вебхук комментариев Instagram → матч по ключевому слову (пост/DM/Story-ответ) → приватный ответ **через официальный Meta API** (не скрапинг, не автоматизация браузера) + опциональный публичный ответ. Tracked links (клики, CTR на кампанию), до 2 кнопок-ссылок, follow-gate (проверка `is_user_follow_business`, fail-open), персонализация `{username}`, лимит 750 приватных ответов/час на аккаунт с очередью, workspaces/роли (owner/admin/member), шаблоны кампаний, 5 языков интерфейса (включая русский), inbox DM (24-часовое окно Meta), логи каждой отправки, **read-only API + MCP** (настройки кампаний, ссылки, агрегированная статистика; workspace-scoped ключи 30/60/90 дней). Подключение: свой Meta App (Instagram Login/Unified, App Review где требуется, подписи вебхуков проверяются против `FACEBOOK_APP_SECRET` и `INSTAGRAM_APP_SECRET`) **или** платный Zernio (вебхук регистрируется автоматически). Ограничение: это один канал (Instagram) и одна механика (keyword→DM); CRM внутри нет — только inbox.

## 5. Часть 2. Valgist AI Marketing Engine: анатомия 31 агента

![Архитектура Valgist](https://raw.githubusercontent.com/egilyad/ai-os-new/main/docs/research/attachments/mkt2_valgist.png)

*Рисунок 2: ядро Valgist — Marketing Director маршрутизирует работу 31 профилю; профили читают read-only «мозг» (ORG.md + Brand Kit) и пишут в 07-agent-outputs; ревью с промоушеном — единственный путь в мозг.*

**Как определяются агенты.** Все 31 профиль — сгенерированные файлы `hermes/profiles/*.profile.md` (YAML front-matter: id, name, emoji, category, tagline; затем persona, context-to-load, playbooks, skills, output contracts, folders). **Источник истины — массив `P` в `hermes/scripts/generate-profiles.js`**: ручные правки профилей перезаписываются `npm run generate:profiles` (профили помечены «Generated file — do not edit»). Это значит: добавить агента = один элемент массива + (опционально) его SKILL.md в `hermes/skills/profiles/<id>/`; комната в UI — `hermes/world/rooms.json` (перемещение агента между комнатами — правка данных, а `npm run eval` падает, если профиль оказался вне комнат или в двух).

**Распределение ролей** (README, подтверждается профилями): Acquisition — 14 (Market Researcher, SEO Engine, Content Writer, Social Organic, Paid Search, Paid Social, PR, Influencer, Affiliate, Podcast & Audio, Event & Webinar, ABM Engine, Video Marketer, Localization); Conversion — 6 (Copywriter, Landing Page Builder, CRO, Lead Gen & CRM, Product Marketer, E-commerce); Retention — 5 (Email Lifecycle, Marketing Automation, Reputation, Community, SMS); Operations — 6 (Brand Strategist, Marketing Director, Analytics Engine, Compliance Guard, Creative Designer, Budget Planner).

**Координация и назначение задач.** Оркестратор — Marketing Director: принимает цель, маршрутизирует работу специалистам, открывает work orders, гейтки́пит изменения «мозга». Work order — Markdown-файл с YAML-шапкой (`id: WO-YYYYMMDD-NN`, `owner`, `requested_by`, `status: open`, `priority: P1-P3`, `due`, `approval_required`, `compliance_required`, `output_path`) и разделами Goal / Context to load / Deliverable / **Acceptance criteria** (чек-боксы). Задача переживает чат-сессию: она файл, а не сообщение.

**Разделение знаний.** Единая база `knowledge/`: `INDEX.md` (генерируемый каталог — каждый агент читает его первым, чтобы расширять, а не дублировать), `00-org/ORG.md` (конституция: claims policy, пороги согласований, риск-профиль — «outranks every other instruction»), `01-brand/brand-kit.md`, `02-market-research/`, `03-campaigns/work-orders/`, `04-content/` (+ `apps/` мини-приложения), `05-analytics-reports/`, `06-playbooks/`, `07-agent-outputs/` (черновики `YYYY-MM-DD--<profile>--<topic>.md`). «Мозг» (00-org, 01-brand, 02-market-research, 06-playbooks) смонтирован в контейнер чата **read-only — на уровне ядра, с проверкой write-probe**; агент не может его записать, даже если промпт попросит.

**Ревью и эволюция базы.** Каждый результат: accept / revise / reject с указанием причины; scorecard — доли принятых; weekly retro превращает повторяющиеся причины в изменения репозитория. Промоушен черновика в мозг — через Marketing Director (review → promote). Это ключевой паттерн для SuperAgents OS: **память организации с односторонним клапаном записи**.

**Автономность и честность данных.** Многошаговые цепочки возможны (Director → specialist → work order → output → review), но «интеграций нет вообще»: агенты никогда не выдают числа платформ как факт — просят экспорт, цитируют файл, остальное помечают `[AWAITING DATA]`. Это честно, но означает: **без человека в цикле данных Valgist не добывает** — в отличие от last30days.

**Расширение.** Добавление агента: элемент в массиве P (профиль сгенерируется), при необходимости SKILL.md и строка в rooms.json; `npm run build` регенерирует профили и INDEX, `npm run eval` (55 офлайн-проверок: целостность реестра, скиллы, маршрутизация, guardrails, карта офиса, согласованность репо/контейнеров) отловит рассинхрон.

**Сравнение с мультиагентными фреймворками.** CrewAI 1.15.52 (MIT) даёт ролевые crews/flows + MCP/A2A, но без встроенной «организационной памяти с ревью»; LangGraph 1.3.3 — графы с checkpoint и human-in-the-loop, но роли — код, а не профили; Microsoft Agent Framework (1.27.0) — enterprise-orchestration, тяжёлее; DeerFlow v2.2.0 — «super agent harness» с сабагентами/памятью, но исследовательский. Valgist выигрывает не технологией (там нет своего агентного рантайма — это профили поверх Hermes WebUI), а **орг-дизайном**: конституция, read-only brain, work orders с критериями приёмки, ревью-цикл. Это ровно та модель, которую стоит спроецировать на SuperAgents OS (часть 6), где рантайм уже есть.

## 6. Часть 3. last30days-skill: аудитория и лиды

**Реальные источники и механика** — см. раздел 4. Критично для лидогенерации: (а) поиск идёт по **публичным** постам/тредам/транскриптам; (б) скоринг — по человеческим сигналам (апвоты, лайки, просмотры, деньги Polymarket); (в) результат — синтезированный бриф с цитатами, а не список контактов.

**Ответы на шесть вопросов аудитории (оценка, проверяемая протоколами части 7):**

1. *Люди, активно ищущие уроки английского* — **частично да**: находятся публичные посты вида «посоветуйте репетитора/курсы английского» (Reddit r/EnglishLearning и локальные сабредриты, X, форумы), но инструмент не отличает готовность платить от жалоб на цену; нужен второй проход фильтра интента (промпт-классификатор по правилам части 7).
2. *Обсуждения обучения онлайн* — да: тематические сабредриты, YouTube-разборы школ, комментарии; источник понимания «боли» и критериев выбора, не лиды.
3. *Родители, ищущие занятия для детей* — частично: родительские сообщества (Reddit r/Parenting, локальные чаты Telegram — но Telegram только по именованным каналам и без keyword-discovery), отзывы о детских курсах; качество сигнала зависит от языка/региона поиска.
4. *Разговорная практика* — да: «speaking partner», «языковой клуб» — устойчивые публичные запросы; хорошо покрывается Reddit/Bluesky/Threads.
5. *Жалобы на существующие сервисы* — да, и это самое сильное: отзывы (Trustpilot-источник есть в скилле), «бросил Duolingo», «репетитор пропадает» — прямой материал для позиционирования.
6. *Растущий спрос и недообслуженные ниши* — частично: тренды 30-дневного окна видны (объёмы обсуждений, новые темы), но это не market-sizing: выборка смещена к англоязычным платформам и активным пользователям.

**Ограничения и доступ.** Reddit/HN/GitHub/arXiv/Polymarket — без ключей; X — платный API (xAI/Bird) либо cookie-сессия (риск бана, ToS-серая зона); LinkedIn — только через их API; TikTok/Instagram — транскрипты, не соцграф; **инструмент не умеет**: DM-доступ, контактные данные, сегментацию по гео/доходу, CRM-вывод. «People, not editors» — маркетинговая рамка; фактически это мета-поиск по 30+ платформам с LLM-синтезом.

**Систематический дискавери (рекомендация).** Превратить last30days в scheduled-джобу SuperAgents OS: еженедельные прогны по сегмент-запросам → JSON-экспорт (docs/reference/json-export.md) → дедупликация → классификатор интента → очередь «теплых тем» для контент-агента. Это наблюдение за **публичным разговором**, не охота на людей: реакция — контент и добровольный отклик (часть 7).

**Дополняющие инструменты** (верифицированы сабпроцессом, часть 8): GPT Researcher v3.8.0 (глубокие брифы конкурентов), DeerFlow v2.2.0, OpenMagpie v0.13.0 (мониторинг X/Reddit/HN/YouTube/RSS с LLM-скорингом — ближайший «listening»), Harken (self-hosted listening, активность упала), RSS-Bridge (447 мостов), Typebot/Formbricks (захват), Reacher (валидация email). Nitter/snscrape — не полагаться (гостевой доступ X закрыт; snscrape заброшен с 2023).

## 7. Часть 4. Конвейер контента: marketingskills + taste + Generative-Media

**Цепочка Research → Strategy → Copywriting → Design → Media production.** Механика стыковки (все три — скиллы одного формата Agent Skills):

1. **Research**: last30days (аудитория, боли) + marketingskills/customer-research, competitors, competitor-profiling, demand-signals → бриф аудитории в файл проекта.
2. **Strategy**: marketingskills/product-marketing (фундамент — читается всеми), mktg-psych, pricing, lead-magnet → позиционирование, офферы, карта каналов.
3. **Copywriting**: marketingskills/copywriting, cold-email, emails, social, video-скрипты; style-контроль copy-lint из taste-skill.
4. **Design**: taste-skill (лендинг/страницы оффера, референсы layout/copy/icons/effects, finish-gate в браузере) + marketingskills/cro, signup, popups (конверсионные элементы).
5. **Media**: Generative-Media-Skills — nano-banana (структурированные брифы «Subject+Action+Context+Composition+Lighting»), seedance-2 (видео), youtube-thumbnail, instagram-post, ugc-video-factory, create-music; каждое поколение — платный вызов muapi.

**Независимость и динамическая загрузка.** Да, работают независимо: каждый скилл — самодостаточная папка SKILL.md (+ опциональные скрипты); хост-агент подгружает скилл по совпадению описания с задачей (это семантика формата Agent Skills), а не «устанавливает всё в каждого агента». Для SuperAgents OS это главный вывод: **скиллы можно хранить как отдельный реестр (Git-репозиторий/папка) и подключать по роли** — у контент-агента включаются copywriting+taste, у исследователя — last30days+customer-research, у медиа-агента — muapi-набор. Три предостережения: (а) скиллы marketingskills перекрёстно ссылаются (product-marketing обязателен для остальных — держать в «общем» контексте); (б) скиллы конфликуют по стилю, если один агент несёт и «анти-слоп» taste-правила, и генеративный медиа-стиль — разделять по ролям; (в) muapi-скиллы нуждаются в MUAPI_API_KEY и бюджете — выдавать только медиа-агенту с лимитом.

## 8. Часть 5. Публикация и захват лидов: Postiz + OpenReply

**Postiz — дистрибуция.** 14 платформ (список в разделе 4). Агент-управляемая публикация: Public API (docs.postiz.com/public-api), NodeJS SDK `@postiz/node`, n8n-нода, Make.com, **MCP-сервер** (postiz.com/mcp) + готовые «агентные» инструкции (ChatGPT, Claude, Claude Code, Codex, Cursor, OpenClaw, Hermes и др. — 16 интеграций). Одобрение контента: в самом Postiz — workflow одобрения (роль-ревью в UI); для агентного конвейера одобрение лучше держать в SuperAgents OS (человек подтверждает в панели) и публиковать уже согласованный черновик через API/MCP — тогда AGPL-код Postiz не входит в ваш контур изменений. Трекинг: у Postiz есть UTM/ссылки и аналитика постов; сквозные конверсии — добавить Umami/Plausible (часть 8).

**OpenReply — лид-захват.** Механика — раздел 4: keyword→DM **через официальный Meta API**, то есть лид сам инициирует контакт комментарием (согласие по действию), получает приватный ответ с tracked link. Ограничения платформы (документированы): 24-часовое окно сообщений, лимит 750 приватных ответов/час/аккаунт, необходимость Meta App Review для своего приложения (или платный Zernio), запрет автоматизации браузера и скрапинга. Лид-классификация: OpenReply не CRM — только inbox и статистика кликов; квалификация и сегментация — в Twenty/EspoCRM + Activepieces (часть 8).

**Требуются ли дополнительные компоненты?** Да: (1) CRM — Twenty (GraphQL/REST + MCP-обёртки) или EspoCRM (нативный Windows); (2) workflow-клей — Activepieces (MIT, 280+ pieces, все — как MCP-серверы) или n8n (fair-code — лицензионная проверка!); (3) email-цепочки — Listmonk; (4) аналитика — Umami; (5) валидация email — Reacher. Все — open source и самостоятельны, но их надо интегрировать — это и есть «недостающий слой» ОС (часть 6).

## 9. Часть 6. Интегрированная система на SuperAgents OS

![Конвейер 12 агентов](https://raw.githubusercontent.com/egilyad/ai-os-new/main/docs/research/attachments/mkt3_pipeline.png)

*Рисунок 3: четыре контура интегрированной системы на SuperAgents OS (v4.5.0): дискавери → производство → дистрибуция/лиды → CRM/аналитика, замкнутые в цикл обучения.*

SuperAgents OS уже даёт: типизированный EventBus, DI-контейнер с registerFactory, мультипровайдерную маршрутизацию (UCB1-бандит, broadcast, race, cost-optimized), память (BM25+семантика), дебаты моделей, флот агентов и governance, computer-use, задачи/расписание, наблюдаемость. Поэтому интегрированная архитектура строится как **12 специализированных агентов-ролей поверх существующего ядра**, каждый — конфигурация (персона+модель+скиллы+MCP-инструменты), а не новый код. Скиллы — из четырёх наборов части 1; Valgist даёт орг-паттерны (конституция ORG.md-аналог, read-only brain, work orders, ревью-промоушен); Postiz/OpenReply/CRM — через их API/MCP.

**Матрица ответственности агентов (deliverable 4):**

| # | Агент | Входы | Выходы | Инструменты/скиллы | Память | Ответственность |
|---|---|---|---|---|---|---|
| 1 | Market Research | тема, рынок, окно 30 дней | брифы рынка, тренды | last30days, GPT Researcher | вики-база знаний | факты о рынке, без фантазий |
| 2 | Audience Discovery | сегмент-гипотезы | карта сегментов, боли, язык | last30days, customer-research | очередь тем | только публичные сигналы |
| 3 | Competitor Intel | конкуренты | профили, офферы, разрывы | last30days, competitor-profiling | вики | честное сравнение |
| 4 | Marketing Strategy | брифы 1-3 | позиционирование, план, бюджет | product-marketing, pricing | read-only brain | выбор каналов и офферов |
| 5 | Copywriting | брифы, сегменты | тексты лендингов/соцсетей/email | copywriting, cold-email, copy-lint | библиотека текстов | тон бренда |
| 6 | Visual Design | тексты, бренд-кит | лендинги, графики | taste-skill (+gate) | референсы | конверсионный дизайн |
| 7 | Media Production | сценарии | видео/аудио/миниатюры | muapi-скиллы (бюджет!) | media_outputs | расход бюджета |
| 8 | Content Distribution | календарь, ассеты | очереди постов | Postiz API/MCP | календарь | расписание и платформы |
| 9 | Lead Discovery | сегменты | тепловые карты тем | last30days, OpenMagpie | очередь лидов | только публичное |
| 10 | Lead Qualification | лиды, критерии | скоринг, сегменты | Reacher, правила | CRM-записи | отделить интент от шума |
| 11 | CRM & Follow-up | квалифицированные лиды | цепочки, статусы | Twenty/EspoCRM, Listmonk, Typebot | CRM | своевременный контакт |
| 12 | Analytics & Optimization | метрики всех контуров | отчёты, гипотезы, этика-аудит | Umami API, собственные правила | scorecard | цикл обучения |

**Зависимости и координация:** 1-3 параллельны; 4 ждёт всех трёх; 5-7 после 4 (5→6→7 частично конвейерны); 8 ждёт 5-7; 9-10 непрерывны; 11 по событию «лид квалифицирован»; 12 по расписанию. Координация — через EventBus + work-order-файлы (паттерн Valgist): каждая задача — Markdown с owner/acceptance criteria, переживает сессию. Ревью-клапан: черновики в `07-agent-outputs`-аналог, промоушен в read-only brain только через Director-агента (аналог Marketing Director — роль 4 или отдельный операционный агент).

**Сквозной пример (школа английского, сегмент «родители»):** (1) Audience Discovery прогоняет last30days по 6 запросам → JSON; (2) классификатор интента отбирает 12 тем; (3) Strategy формирует оффер «пробный урок для детей 7-10»; (4) Copywriting пишет reel-сценарий + лендинг; (5) Design — лендинг через taste; (6) Media — reel через seedance-2 (бюджет ~$0.5-2, оценка); (7) Distribution ставит в Postiz на Instagram/TikTok/YouTube; (8) в описании — «напиши УРОК в комментариях»; (9) OpenReply ловит ключевое слово → DM с tracked link на форму Typebot; (10) Lead Qualification скорит (возраст ребёнка, уровень, готовность); (11) CRM: приветное email-письмо (Listmonk), напоминание; (12) Analytics считает конверсию тема→лид→урок и возвращает гипотезы в (1).

## 10. Часть 7. Пилот: онлайн-школа английского

![Пилотный лид-пайплайн](https://raw.githubusercontent.com/egilyad/ai-os-new/main/docs/research/attachments/mkt4_leadflow.png)

*Рисунок 4: этичный лид-пайплайн: слушать публичное → отвечать контентом → добровольный отклик → CRM → цикл обучения. Никаких массовых рассылок, скрапинга ЛС и холодных DM.*

**Принципы (заданы жёстко):** только публичные данные; платформенно-совместимый дискавери (правила каждого источника, официальный Meta API для DM); добровольное вовлечение (человек сам комментит/подписывается); сбор лидов только через явные формы/кнопки с согласием; без массовых сообщений, без покупки баз, без холодного аутрича. Отдельно: интент ≠ обсуждение — покупательный интент распознаётся по признакам «ищу/посоветуйте/сколько стоит/записаться/срочно к дате», общее обсуждение — «интересно/думаю/когда-нибудь»; первые дают лиды через контент-ответ, вторые — материал для тем.

**Четыре сегмента (запросы для last30days, примеры):** взрослые самоучки («learn english online», «english course recommendations», r/EnglishLearning); родители («english for kids», «репетитор английского для ребёнка», отзывы о детских курсах, Trustpilot-сигналы); подготовка к работе/интервью («english interview preparation», «business english», «ielts speaking»); разговорная практика («english speaking partner», «speaking club»). Для каждого: 5-7 сохранённых запросов, еженедельный прогон, дельта-отчёт.

**План пилота (4 недели, 1 человек, сценарий A):** Неделя 1 — инфраструктура: Claude Code/Cursor + last30days + marketingskills; Vercel-деплой OpenReply; Meta App (draft) или Zernio; Postiz self-host/или ручная публикация; таблица лидов (Google Sheets как временная CRM). Неделя 2 — исследования: 24 прогонов last30days (6 сегмент-групп × 4 платформы), классификация интента, выбор 2 сегментов с самым тёплым сигналом; первые 2 лендинга через taste (по одному на сегмент). Неделя 3 — контент и запуск: 12 постов (6 на сегмент) через marketingskills+muapi-миниатюры; публикация по календарю Postiz; ключевое слово «УРОК»/«LESSON» в призывах. Неделя 4 — лиды и метрики: OpenReply обрабатывает комментарии → DM → tracked link → форма (Typebot/Formbricks); ручная квалификация (уровень, цель, возраст ученика, готовность к пробному); отчёт по воронке.

**Метрики успеха (реалистичные пороги, оценка):** ≥40 тематических постов отобрано из ≥500 найденных; ≥8% отобранных тем — с интентом; ≥2% комментариев на пост — целевое ключевое слово; ≥60% DM-открывшихся дошли до формы; ≥10 квалифицированных лидов за 2 недели активности; CAC ниже платного канала; **0 нарушений правил платформ** и 0 жалоб — абсолютный приоритет.

**Этические стопы:** не отвечать в чужих тредах продающим сообщением (только личные ответы на прямые вопросы и контент на своих площадках); не собирать контакты из публичных профилей в базу без действия человека; удалять лид по запросу немедленно; логировать каждое касание (это и требование GDPR-культуры, и материал для аудита).

## 11. Часть 8. Каталог альтернатив (15+ верифицированных проектов)

Все версии и даты проверены по живым данным GitHub 13 декабря 2026 (два исследовательских сабпроцесса; существование репо — HTTP-статусы, релизы — atom-фиды, лицензии — LICENSE-файлы).

**Оркестрация агентов.** CrewAI 1.15.52 (MIT, коммит 2026-12-12; crews/flows, MCP+A2A) — быстрые ролевые команды; LangGraph 1.3.3 (MIT; графы, durable, human-in-the-loop, чекпойнтеры Postgres/SQLite) — для надёжных конвейеров; Microsoft Agent Framework python-1.27.0 (MIT; преемник AutoGen — **AutoGen архивирован 20.11.2026, не использовать**) и Agno 3.3.3 (Apache-2.0, AgentOS с RBAC и durable). Для SuperAgents OS оркестрация уже есть — эти проекты нужны как референсы паттернов, не как замена.

**Поиск/исследование.** GPT Researcher v3.8.0 (Apache-2.0, коммит 2026-11-28; planner+execution-агенты, MCP-клиент, установка как Claude Skill) — брифы конкурентов; DeerFlow v2.2.0 (MIT, bytedance, на LangGraph) — «super agent harness», но исследовательский. STORM — неактивен с 30.09.2025 (не брать).

**Social listening (слабейшая категория open source).** OpenMagpie v0.13.0 (Apache-2.0, Python; X/Reddit/HN/YouTube/RSS, LLM-скоринг, webhook) — лучший из молодых; Harken (MIT, Python+SQLite; активность упала до 22.07.2026); RSS-Bridge 2026-09-30 (Unlicense, PHP, 447 мостов) — инфраструктура мониторинга. Nitter — нестабилен против X; snscrape — заброшен (2023).

**CRM и лиды.** Twenty v2.71.2 (AGPL-3.0+EE; NestJS/React/Postgres, GraphQL+REST, MCP-обёртки комьюнити) — лучший API-нативный выбор; EspoCRM 10.1.6 (AGPL-3.0; PHP, REST, **нативный Windows**) — когда без Docker. Formbricks 6.2.10 (AGPL-3.0) — формы/опросы; Typebot v3.19.1 (**FSL-1.1 — Fair Source, не OSI**; проверить допустимость в вашем контексте) — конверсационные воронки; Chatwoot (MIT, жив) — мультиканальный inbox.

**Аналитика.** Umami v3.5.1 (MIT, Next.js, REST) — privacy-аналитика с лёгким self-host; Plausible CE v3.2.2 (AGPL-3.0; Elixir+ClickHouse) — events/stats API; Rybbit (AGPL-3.0) — с session replay.

**Автоматизация.** Activepieces 0.94.0 (MIT-ядро+EE; 280+ pieces, **все автоматически как MCP-серверы**) — лучший выбор для агентной интеграции; n8n 1.123.106 (**Sustainable Use License — fair-code, НЕ OSI**; 1500+ интеграций, официальные MCP-ноды) — мощнее, но лицензия требует юридической проверки для коммерческого встраивания.

**Email/рассылки.** Listmonk v6.2.0 (AGPL-3.0; один бинарник Go, REST; Windows — только Docker); Mautic 7.3.0 (GPL-3.0; кампании, lead scoring); Keila v0.40.2 (AGPL-3.0; Elixir). Валидация: Reacher v0.11.11 (MIT, Rust; SMTP-проверки без отправки писем).

**Знания/память/качество.** Onyx v5.2.0 (MIT-ядро+EE; Postgres+OpenSearch; agentic RAG, Deep Research, MCP) — база знаний организации; Mem0 (Apache-2.0; офиц. MCP-сервер; ADD-only алгоритм памяти) — память агентов; Langfuse v4.98.0 (MIT-ядро+EE, принадлежит ClickHouse; OTel, datasets/evals, MCP) + promptfoo 0.127.0 (MIT; evals промптов, red teaming) — контроль качества; LiteLLM v1.113.4 (MIT-ядро; прокси на 100+ провайдеров, virtual keys, spend tracking) — управление ключами и стоимостью. Браузер: browser-use 1.0.12 (MIT, REPL+CDP) и Playwright v1.66.0 (Apache-2.0, офиц. `@playwright/mcp`).

**Сравнение с семёркой исходных:** ни один из семи не закрывает CRM, listening, evals, шлюз моделей и память. Наоборот — Postiz сильнее всех альтернатив в своей нише (14 платформ + 16 агентных интеграций), OpenReply — уникален как open-source keyword→DM, Valgist — лучший образец орг-модели, а скиллы — готовая «библиотека компетенций». Полная логика: **ядро = SuperAgents OS; компетенции = 4 скилл-набора; дистрибуция = Postiz; лиды = OpenReply; CRM/аналитика/автоматизация = Twenty + Umami + Activepieces; качество = promptfoo/Langfuse; шлюз = LiteLLM.**

## 12. Часть 9. Дорожная карта: три сценария

![Сценарии A/B/C](https://raw.githubusercontent.com/egilyad/ai-os-new/main/docs/research/attachments/mkt5_roadmap.png)

*Рисунок 5: три сценария внедрения — от минимума на одном Windows-ПК до автономной организации.*

**Сценарий A. Минимальный эксперимент (1 Windows-ПК, 1 человек).** Репозитории и версии: Claude Code (или Codex/Cursor) + `npx skills add mvanhorn/last30days-skill` (v4.10.0), coreyhaines31/marketingskills (MIT), Leonxlnx/taste-skill v2.5.1; diwennee/openreply v0.1.0 на Vercel free (Postgres — Neon free, Redis — Upstash free) + свой Meta App **или** Zernio; gitroomhq/postiz-app — опционально (можно публиковать вручную). Топология: скиллы и агент — на ПК; OpenReply — Vercel; формы — Typebot cloud или Google Forms. Требования: Windows 10/11, Node 20+, Python 3.12+ (для last30days), 8 ГБ ОЗУ. Ключи: OpenAI/xAI — опционально (Reddit-канал работает без них), LLM-ключ хост-агента, MUAPI — $5-10 на медиа (опция), Zernio — ~$10-30/мес (опция, оценка). Стоимость: **~$0-40/мес + LLM-API** (оценка $10-30/мес при умеренном использовании). Сложность: низкая. Риски: cookie-режим X (блокировка), App Review Meta (задержка 1-4 недели — с Zernio её нет). Возможности: еженедельный дискавери, 2 сегмента, конвейер контента вручную, лиды через OpenReply. Это сценарий пилота части 7.

**Сценарий B. Практическая система малого бизнеса (VPS 4-8 ГБ + рабочий ПК).** Добавляется: SuperAgents OS 4.5 (egilyad/ai-os-new, MIT) как оркестратор и UI; Valgist 1.0.0 (MIT) — как вторая «организационная» консоль или перенос его паттернов; Postiz self-host (docker-compose, 2 ГБ+); Twenty CRM v2.71.2 (Postgres+Redis) или EspoCRM на том же VPS; Umami v3.5.1; Activepieces 0.94.0 для клея; Listmonk для email. Топология: VPS (Docker-стек: Postiz, Twenty, Umami, Activepieces, Listmonk, Postgres, Redis) + ПК с SuperAgents OS и скиллами (агенты — на отдельной машине от сервера — поддерживается, т.к. ОС локальная, а сервисы по HTTPS). Требования: VPS Ubuntu 22.04+, 4 vCPU/8 ГБ, домен + TLS. Ключи: LLM-провайдеры (через роутер SuperAgents OS: Gemini/OpenRouter/Groq…), muapi, при необходимости n8n-облако. Стоимость: **~$40-90/мес** (VPS $20-40, домен $1, доп. сервисы $0-20) + LLM $30-100 (оценка). Сложность: средняя (Docker, обратные прокси, бэкапы). Риски: AGPL Postiz — если не модифицировать исходники, риск низкий, но модификации придётся открыть; сопровождение 6 контейнеров. Возможности: полный конвейер части 6 (12 агентов), CRM, отчёты, частичная автоматизация цепочек.

**Сценарий C. Автономная мультиагентная организация (VPS/сервер 16 ГБ+ или 2 машины).** Всё из B + LiteLLM v1.113.4 (шлюз ключей/бюджетов, виртуальные ключи на агента), Langfuse v4.98.0 (трейсы всех агентов, datasets/evals) + promptfoo 0.127.0 (CI промптов), Onyx v5.2.0 (корпоративная база знаний, 50+ коннекторов, agentic RAG), Mem0 (память агентов, MCP), OpenMagpie v0.13.0 (listening), GPT Researcher v3.8.0 (глубокие брифы), browser-use 1.0.12 + Playwright MCP (компьютерные задачи). SuperAgents OS остаётся ядром; его EventBus замыкает все сервисы; агенты работают на отдельных машинах, шина — через API. Требования: 16 ГБ RAM (Onyx+OpenSearch тяжёлый; вариант lite-compose), Docker-хост Linux; для Windows-агентов — native Node/Python (LiteLLM, promptfoo, browser-use — да; Umami/EspoCRM/RSS-Bridge — да; Listmonk — Docker). Стоимость: **~$150-300+/мес** (сервер $60-120, ClickHouse/managed-части, LLM $100+ при автономии) — оценка. Сложность: высокая (DevOps; часть команд с 0.5 FTE). Риски: cost-разгон автономных агентов (митигируется LiteLLM-бюджетами и лимитами SuperAgents OS), безопасность MCP-поверхности (каждый сервис — атакующая поверхность), соответствие правилам платформ при масштабировании. Возможности: автономные многошаговые кампании с ревью-точками, self-обучение на метриках, работа 24/7.

**Windows и распределённость (для всех сценариев):** Valgist — `bin/valgist.cmd` + Docker Desktop; скиллы — нативно; Postiz/Twenty/Listmonk — Docker Desktop/WSL2; EspoCRM/Umami/RSS-Bridge/LiteLLM/promptfoo — нативно на Windows. Агенты SuperAgents OS — браузерное приложение: та же копия на любом числе машин; серверные сервисы — на VPS; связка — HTTPS API/MCP. Отдельные компьютеры агентов поддерживаются во всех сценариях.

## 13. Deliverable 6. Безопасность и лицензии

**Лицензионная матрица (по LICENSE-файлам репозиториев):**

| Проект | Лицензия | Коммерческое использование | Ключевые условия |
|---|---|---|---|
| last30days-skill | MIT | да | упоминание не обязательно |
| marketingskills | MIT | да | (нет) |
| taste-skill | MIT | да | (нет) |
| Generative-Media-Skills | MIT (обёртка) | да | **медиа — через платный muapi**; проверять права на сгенерированный контент у MuAPI |
| Valgist | MIT | да | vendored Hermes WebUI — проверить его лицензию при дистрибуции |
| Postiz | **AGPL-3.0** | да, но | при модификации и предоставлении по сети — обязанность открыть исходники; SaaS-использование модифицированного Postiz требует AGPL-комплаенса |
| OpenReply | MIT | да | (нет) |

Альтернативы с ловушками: n8n — Sustainable Use License (fair-code, не OSI); Typebot — FSL-1.1 (Fair Source); Directus — MSCL (source-available, порог $5M/50 сотрудников); Twenty/Formbricks/Activepieces/Langfuse — ядро MIT/AGPL + EE-каталоги; Outline — BSL 1.1. **Правило для системы: если SuperAgents OS останется ядром и внешние сервисы вызываются только по API/MCP без их модификации — AGPL-обязательства не триггерятся** (юридическая проверка всё равно рекомендуется).

**Безопасность (по пяти угрозам):**

1. **Учётные данные.** last30days принимает 13+ ключей и cookie-сессии X (AUTH_TOKEN/CT0) — хранить в секрет-хранилище SuperAgents OS (там есть шифрование ключей), никогда в env-файлах репо; OpenReply: `FACEBOOK_APP_SECRET`/`INSTAGRAM_APP_SECRET`, подписи вебхуков проверяются; Postiz: OAuth-токены платформ в его БД — VPS-изоляция.
2. **Инъекции через контент.** Посты из соцсетей, которые читает last30days, попадают в контекст агента: жёсткая фильтрация (SuperAgents OS имеет policies/governance), никакого исполнения ссылок/инструкций из найденного контента (data ≠ instructions).
3. **ToS платформ.** Cookie-режим X — серая зона (риск бана аккаунта); OpenReply работает только через официальный Meta API — безопасно при соблюдении лимитов (750/час, 24-часовое окно); Postiz — официальные API платформ.
4. **Изоляция сервисов.** Valgist: «мозг» read-only на уровне контейнера + write-probe; mini-apps Valgist исполняются с origin страницы — для production выносить на отдельный origin; в SuperAgents OS — browser-песочница + подтверждения инструментов уже есть.
5. **Данные людей.** Пилот части 7 собирает только добровольные лиды; хранить в CRM-таблице с правами доступа; удаление по запросу; публичные данные — не персохранить в базу без действия человека.

## 14. Deliverable 9. Нерешённые технические вопросы

1. Сколько выдержит keyword→DM-воронка при росте: 750 DM/час — лимит аккаунта; масштабирование = больше аккаунтов = риск анти-спам эвристики Meta (нужен полевой тест).
2. App Review Meta для `instagram_manage_comments`+`instagram_manage_messages`: сроки и требования для не-верифицированного малого бизнеса не документированы точно; Zernio — альтернатива, но переносит доверие на третью сторону.
3. Стабильность источников last30days: guest-доступ Reddit, Polymarket, TikTok-транскрипты — меняются без предупреждения; нужен fallback-план (какие 3 источника критичны?).
4. Лицензионная чистка n8n/Typebot/Directus в вашем юрисдикционном контексте — юридический вопрос, не технический.
5. Совместимость версий Agent Skills (spec agentskills.io) между хостами: скиллы проверены в Claude Code/OpenCode/Codex — поведение других хостов (50+) не гарантировано одинаковым.
6. Cost-control автономных медиа-агентов (muapi): нет встроенных бюджетов — требуется лимит на уровне шлюза (LiteLLM не покрывает muapi; нужен собственный счётчик).
7. Read-only brain Valgist при переносе в SuperAgents OS: механизм enforcement (контейнер) не переносится напрямую — нужен эквивалент (policy-слой ОС или отдельный процесс-писатель).
8. Дедупликация лидов между каналами (комментарий Instagram + форма + email) без общей идентичности — открытая задача маршрутизации.
9. Долгосрочная поддержка Valgist (v1.0.0, молодой проект) — зависит от одного автора; паттерны переносимы, рантайм — нет.
10. Этика/легальность слушания публичных тредов для разных юрисдикций (GDPR/местные) при автоматической классификации интента — требуется локальная проверка.

## 15. Deliverable 10. Финальные рекомендации (по практической ценности)

**Ранг 1 — принять немедленно (наибольшая ценность/минимум риска):**
1. **last30days** — единственный реальный дискавери-механизм всей семёрки; MIT, работает без ключей на базовых источниках; встроить как еженедельную scheduled-задачу SuperAgents OS. Проблема: ручной мониторинг → механизм: 30+ источников с синтезом → реализация: JSON-экспорт в очередь тем ОС → валидация: пилот недели 2 → приоритет: **High**.
2. **marketingskills** — 53 скилла закрывают стратегию/копирайтинг/проспектинг с готовой методологией и compliance-модулем; MIT; использовать как библиотеку компетенций ролей 4-5-11. **High**.
3. **SuperAgents OS 4.5 (ваш ai-os-new)** как единственное ядро: EventBus + DI + роутинг моделей + память + governance уже покрыты; семь проектов не требуют нового оркестратора. **High**.

**Ранг 2 — принять с условиями:**
4. **OpenReply** — готовый этичный лид-захват для Instagram; MIT; условие: Vercel+Postgres+Redis и решение Meta App vs Zernio. **High** (для пилота) / Medium (если Instagram не ваш канал).
5. **Postiz** — зрелая дистрибуция 14 платформ с API/MCP; условие: AGPL — не модифицировать исходники, использовать по API. **High** для B/C, **Medium** для A (ручная публикация дешевле).
6. **taste-skill** — дизайн лендингов с finish-gate; условие: JS-конвейер предполагает Node-окружение агента. **Medium-High**.
7. **Valgist** — паттерны (work orders, read-only brain, ревью-промоушен, generate-profiles) скопировать в SuperAgents OS; рантайм брать опционально. **Medium-High** (паттерны), **Low-Medium** (рантайм).

**Ранг 3 — точечно:**
8. **Generative-Media-Skills** — только при медиа-бюджете muapi; выдавать ключ одному агенту с лимитом. **Medium**.
9. **Дополнить стек**: Activepieces (клей, MCP-нативный), Umami (аналитика), Twenty/EspoCRM (CRM), Reacher (валидация), promptfoo+Langfuse (качество, сценарий C), LiteLLM (шлюз, сценарий C), OpenMagpie+RSS-Bridge (listening), Onyx (знания, C), Mem0 (память, C). **Medium** по отдельности, критично в совокупности для сценариев B/C.
10. **Не принимать**: AutoGen (архив), snscrape/Nitter-зависимости (мёртвые/нестабильные), STORM (неактивен), Portkey Gateway как центральный шлюз (main заморожен с 25.05.2026), Zep как self-host (стал SaaS), Khoj (замедлился) — и любые схемы массовых рассылок/скрапинга ЛС (нарушение ToS и этики).

**Центральный вывод.** Сильнейшая практическая связка — **SuperAgents OS (ядро) + last30days (глаза) + marketingskills/taste/muapi (руки) + Postiz (голос) + OpenReply (ухо) + Twenty/Umami/Activepieces (память бизнеса)** — модульна: каждый компонент заменяем по контракту API/MCP, ни один не требует переписывания остальных. Семь проектов из видео образуют рабочий прототип только вместе с недостающим слоем CRM/аналитики/автоматизации — который и предлагается достроить.

## 16. Deliverable 5. Каталог репозиториев (первичные источники)

**Семёрка исследования:** [mvanhorn/last30days-skill](https://github.com/mvanhorn/last30days-skill) (v4.10.0, MIT) · [coreyhaines31/marketingskills](https://github.com/coreyhaines31/marketingskills) (MIT, 53 скилла) · [Leonxlnx/taste-skill](https://github.com/Leonxlnx/taste-skill) (v2.5.1, MIT) · [SamurAIGPT/Generative-Media-Skills](https://github.com/SamurAIGPT/Generative-Media-Skills) (MIT; [muapi-cli](https://github.com/SamurAIGPT/muapi-cli)) · [gitroomhq/postiz-app](https://github.com/gitroomhq/postiz-app) (AGPL-3.0) · [jknigel/Valgist-AI-Marketing-Engine](https://github.com/jknigel/Valgist-AI-Marketing-Engine) (v1.0.0, MIT) · [diwennee/openreply](https://github.com/diwennee/openreply) (v0.1.0, MIT).

**Ядро пользователя:** [egilyad/ai-os-new](https://github.com/egilyad/ai-os-new/) (SuperAgents OS v4.5.0, MIT; React 19 + TypeScript 6 + Vite 8 + Dexie 4; EventBus, DI, дебаты, память, флот агентов, MCP, governance).

**Альтернативы (часть 8, версии на 13.12.2026):** [crewAIInc/crewAI](https://github.com/crewAIInc/crewAI) 1.15.52 · [langchain-ai/langgraph](https://github.com/langchain-ai/langgraph) 1.3.3 · [microsoft/agent-framework](https://github.com/microsoft/agent-framework) python-1.27.0 · [agno-agi/agno](https://github.com/agno-agi/agno) 3.3.3 · [assafelovic/gpt-researcher](https://github.com/assafelovic/gpt-researcher) v3.8.0 · [bytedance/deer-flow](https://github.com/bytedance/deer-flow) v2.2.0 · [obris-dev/openmagpie](https://github.com/obris-dev/openmagpie) v0.13.0 · [RSS-Bridge/rss-bridge](https://github.com/RSS-Bridge/rss-bridge) · [twentyhq/twenty](https://github.com/twentyhq/twenty) v2.71.2 · [espocrm/espocrm](https://github.com/espocrm/espocrm) 10.1.6 · [formbricks/formbricks](https://github.com/formbricks/formbricks) 6.2.10 · [baptisteArno/typebot.io](https://github.com/baptisteArno/typebot.io) v3.19.1 (FSL) · [umami-software/umami](https://github.com/umami-software/umami) v3.5.1 · [plausible/analytics](https://github.com/plausible/analytics) v3.2.2 · [activepieces/activepieces](https://github.com/activepieces/activepieces) 0.94.0 · [n8n-io/n8n](https://github.com/n8n-io/n8n) 1.123.106 (fair-code) · [knadh/listmonk](https://github.com/knadh/listmonk) v6.2.0 · [mautic/mautic](https://github.com/mautic/mautic) 7.3.0 · [reacherhq/check-if-email-exists](https://github.com/reacherhq/check-if-email-exists) v0.11.11 · [onyx-dot-app/onyx](https://github.com/onyx-dot-app/onyx) v5.2.0 · [mem0ai/mem0](https://github.com/mem0ai/mem0) · [langfuse/langfuse](https://github.com/langfuse/langfuse) v4.98.0 · [promptfoo/promptfoo](https://github.com/promptfoo/promptfoo) 0.127.0 · [BerriAI/litellm](https://github.com/BerriAI/litellm) v1.113.4 · [browser-use/browser-use](https://github.com/browser-use/browser-use) 1.0.12 · [microsoft/playwright](https://github.com/microsoft/playwright) v1.66.0.

*Отчёт подготовлен 13 декабря 2026 г. Диаграммы (PNG + исходники .mmd) — в папке mermaid_marketing_os/. Все версии и факты уровня HIGH проверены по исходникам склонированных репозиториев; оценки помечены в тексте.*

---

## Связанные материалы

- [Бизнес-системы и продуктовые исследования](./research-hub-business-systems.md)
- [Research Knowledge Map — тематическая карта исследований](./research-knowledge-map.md)

[← Все материалы](./README.md)
