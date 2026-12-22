# Исследование: Open-Source Social Media & Communication Gateway для SuperAgents OS

**Проект:** SuperAgents OS — Social & Communication Gateway
**Аудит:** TryPost · Postiz · postiz-mcp · meta-graph-api-mcp-server
**Платформы:** Facebook Pages · Instagram Business · WhatsApp Business Cloud API · Telegram
**Дата исследования:** 21 декабря 2026 г.
**Цель:** подключить социальные платформы без обязательных платных посредников и подписок, где это технически и юридически возможно.

---

## Содержание

1. [Резюме исследования](#1-резюме-исследования)
2. [Цели, охват и методология](#2-цели-охват-и-методология)
3. [Аудит TryPost (trypostit/trypost)](#3-аудит-trypost-trypostittrypost)
4. [Аудит Postiz (gitroomhq/postiz-app)](#4-аудит-postiz-gitroomhqpostiz-app)
5. [Аудит MCP-серверов](#5-аудит-mcp-серверов)
6. [Официальные API Meta: доступ, лимиты, стоимость](#6-официальные-api-meta-доступ-лимиты-стоимость)
7. [Telegram, локальная инфраструктура и CORS](#7-telegram-локальная-инфраструктура-и-cors)
8. [Сравнительная таблица проектов](#8-сравнительная-таблица-проектов)
9. [Архитектурная схема](#9-архитектурная-схема)
10. [Расходы, риски безопасности и лицензирования](#10-расходы-риски-безопасности-и-лицензирования)
11. [Рекомендуемый вариант и альтернатива](#11-рекомендуемый-вариант-и-альтернатива)
12. [Последовательность интеграции в SuperAgents OS](#12-последовательность-интеграции-в-superagents-os)
13. [Компоненты для собственной реализации](#13-компоненты-для-собственной-реализации)
14. [Выводы](#14-выводы)
15. [Приложение A. Источники и уровни уверенности](#приложение-a-источники-и-уровни-уверенности)

---

## 1. Резюме исследования

Задача — найти способ подключить Facebook Pages, Instagram Business, WhatsApp Business Cloud API и Telegram к SuperAgents OS без обязательных платных посредников. Проверены четыре проекта: **TryPost** (trypostit/trypost), **Postiz** (актуальный репозиторий — gitroomhq/postiz-app), **postiz-mcp** (solomonneas) и **meta-graph-api-mcp-server** (jordanburke), а также официальные API Meta и Telegram, инфраструктура вебхуков и условия бесплатного тестирования.

**Главный вывод: ни один из четырёх проектов не является обязательным.** Все четыре распространяются по открытым лицензиям (AGPL-3.0 для TryPost и Postiz, MIT для обоих MCP-серверов), self-hosting бесплатен и не требует лицензионных ключей. Прямое подключение к официальным API на собственных аккаунтах также бесплатно: Facebook Pages API и Instagram Graph API работают в режиме Standard Access без App Review для ресурсов, которыми вы управляете; Telegram Bot API бесплатен; WhatsApp Cloud API даёт тестовый номер и 1000 бесплатных service-сообщений в месяц на номер (с 2026-10-01 Meta возобновила оплату service-сообщений сверх квоты). Платное в этой картине одно — исходящие бизнес-сообщения WhatsApp сверх бесплатных квот и, опционально, инфраструктура для постоянных вебхуков.

**Рекомендуемый вариант первого прототипа — нативный Adapter Layer внутри SuperAgents OS** поверх официальных API, с единым контрактом SocialContract (публикация, комментарии, модерация, аналитика, входящие сообщения) и хранилищем токенов Token Vault на Dexie/IndexedDB. Готовые проекты используются точечно: postiz-mcp (MIT) — как эталонная обвязка REST API Postiz для MCP-клиентов, включая OpenCode Desktop; TryPost или Postiz — как опциональный внешний шлюз, когда нужны 13–34 платформы сразу. **Альтернатива на случай прекращения поддержки выбранного пути — TryPost**: он легче Postiz по стеку (PHP/Laravel без Temporal) и закрывает Facebook/Instagram полнее.

**Критический факт по WhatsApp:** легального self-hosted WhatsApp Business API больше не существует — On-Premises API достиг конца жизни 2025-10-23, единственный официальный вариант — Cloud API с хостингом Meta. Неофициальные клиенты (whatsapp-web.js, Baileys, Evolution API, WAHA) нарушают ToS с реальным риском блокировки номера и в архитектуру не допускаются.

**Поправка к заданию:** репозиторий `gitroomhq/postiz` не существует (HTTP 404 проверен напрямую). Фактический репозиторий Postiz — `gitroomhq/postiz-app`; все выводы по Postiz относятся к нему.

---

## 2. Цели, охват и методология

**Охват:** лицензионные и коммерческие ограничения проектов; состояние разработки; требования к self-hosting; поддержка Facebook Pages и Instagram Business; публикация, комментарии, модерация, аналитика; OAuth и хранение токенов; ограничения Meta API, App Review, Standard/Advanced Access; MCP-инструменты, REST API, вебхуки; локальная работа и OpenCode Desktop; пригодность как внешнего адаптера. По WhatsApp — официальные варианты отправки/получения, вебхуки, сессии, тарифы, ограничения, возможность self-hosted без неофициальных клиентов.

**Методология.** Исследование выполнено 21 декабря 2026 года в четыре параллельных потока: аудит TryPost/Postiz по исходникам; аудит MCP-серверов и альтернатив; проверка правил Meta API по официальной документации; аудит Telegram, туннелей, CORS. Ключевые факты проверены из первых рук: лицензии прочитаны из файлов LICENSE/composer.json/package.json через raw.githubusercontent.com, существование репозиториев — прямыми HTTP-запросами, CORS graph.facebook.com и api.telegram.org — эмпирическими curl-запросами (Access-Control-Allow-Origin: * подтверждён). Уровни уверенности: **High** — файл/код просмотрены напрямую; **Medium** — официальная документация по косвенным страницам или согласованность вторичных источников; **Low** — единичные упоминания, в выводах не участвуют.

**Архитектурный контекст SuperAgents OS** принят как ограничение: React 19 + Vite + TypeScript, схема Kernel → Services → Panels, единственная шина EventBus, DI через lazy registerFactory, локальные данные в Dexie/IndexedDB, отказ от PostgreSQL, Redis и тяжёлых backend без доказанной необходимости. Агенты работают через единые контракты, а не через специфичные инструменты провайдеров.

---

## 3. Аудит TryPost (trypostit/trypost)

### 3.1. Лицензия и состояние разработки

- **Лицензия: GNU AGPL-3.0** (LICENSE.md и `"license": "AGPL-3.0-only"` в composer.json — проверено напрямую). Сетевой copyleft (§13): модификации нужно раскрывать при предоставлении модифицированной версии как сетевого сервиса. Коммерческое использование, форк, self-hosting разрешены.
- **Лицензионных ключей нет**: режим включается env `SELF_HOSTED=true` (отключает Stripe-биллинг и публичную регистрацию). Dual licensing не обнаружено.
- **Активность:** ~1.7k звёзд, 374 форка, ~1329 коммитов, 67 открытых issues. Последний коммит и релиз v2.1.1 — 21.12.2026; ежедневные коммиты в декабре; >10 релизов с июля 2026.
- **Тесты/CI:** workflow tests.yml (матрица PostgreSQL 16 × MySQL 8.4, 2 шарда), phpunit.xml, Playwright в devDependencies.
- **Bus-factor = 1:** основной автор Paulo Castellano; проект молодой (v1.0 — июль 2026) — главный риск при выборе внешним шлюзом.

### 3.2. Self-hosting и требования

| Параметр | Значение |
|---|---|
| Стек | PHP 8.4+ (Laravel 13, Inertia + Vue 3), Node 22.12+ для сборки |
| БД | PostgreSQL 16 **или** MySQL |
| Очереди | Redis 7 (Horizon — очереди, Reverb — WebSocket) |
| Docker | `compose.yaml` (dev: app + Postgres + Redis + Mailpit), `compose.prod.yaml` (образ ghcr.io/trypostit/trypost, Horizon, Reverb, scheduler, опц. Caddy) |
| Железо (мин. / реком.) | **1 vCPU / 1 ГБ RAM** / 10 ГБ диска; 2 vCPU / 2 ГБ |

Самый лёгкий из двух полноценных шлюзов: один контейнер приложения + БД + Redis, без Temporal и Elasticsearch. Платные обязательные компоненты отсутствуют; AI-функции — на собственных ключах (OpenAI, Anthropic, Gemini, OpenRouter, xAI, Groq, Mistral, DeepSeek, Ollama локально). Cloud-only исключения — интеграции Canva и Google Photos (им нужны одобренные сторонние приложения Google).

### 3.3. Платформы, возможности и API

Каталог `config/trypost.php` перечисляет **13 сетей**: LinkedIn, X, TikTok, Facebook, Instagram (два способа подключения), Threads, Bluesky, Mastodon, Pinterest, Telegram, Discord, YouTube, Google Business.

**Facebook Pages:** посты (текст + до 10 изображений/видео), **Reels (до 90 сек), Stories**, лимиты 35 постов и 30 Reels в день, insights (read_insights); Graph API v25.0.

**Instagram Business:** feed и карусели до 10 позиций, Reels, Stories, trial reels, первый комментарий под постом, collaborators, insights; оба пути входа — Instagram API with Instagram Login (graph.instagram.com) и через Facebook Login for Business.

**Пробелы:** нет DM/inbox, нет модерации чужих комментариев (только свой первый комментарий к IG-посту и thread-reply); Facebook ограничен Pages (профили/Groups не поддержаны).

**Внешние контракты:**
- REST API с Bearer-ключом, лимит 60 запросов/мин на workspace;
- **MCP-сервер с 87 инструментами** (OAuth 2.1 + PKCE, лимит 240 запросов/мин);
- исходящие вебхуки на 8 событий (created, scheduled, published, failed, deleted и др.), подпись HMAC-SHA256 `X-Webhook-Signature`, replay и ротация.

**OAuth и токены:** своё Meta-приложение пользователя (`FACEBOOK_CLIENT_ID/SECRET`, `INSTAGRAM_CLIENT_ID/SECRET`), redirect `{APP_URL}/accounts/{network}/callback`, токены в собственной БД, refresh фоновыми задачами Horizon. Локальный запуск на localhost документирован; для вебхуков рекомендован туннель.

---

## 4. Аудит Postiz (gitroomhq/postiz-app)

### 4.1. Лицензия и состояние разработки

- **Лицензия: GNU AGPL-3.0** (LICENSE проверен), без ключей и dual licensing. README: функции не гейтятся, self-hosted ведёт себя как топовый тариф облака. Сетевой copyleft как у TryPost.
- **Активность:** **44.3k звёзд**, 8.6k форков, ~3993 коммитов, релиз v2.30.0 от 18.12.2026 (в конце 2026 — серия security-релизов), два мейнтейнера в ядре. Jest-скрипт и workflow Test присутствуют, но реальное покрытие не подтверждено; CodeQL и Snyk подключены.
- Самый популярный open-source планировщик соцсетей, лидер по покрытию: **34 сети**, включая VK, Nostr, Lemmy, Dev.to, WordPress, Listmonk, Kick, Twitch.

### 4.2. Self-hosting и требования

| Параметр | Значение |
|---|---|
| Стек | pnpm-монорепо: Next.js (фронтенд) + NestJS (бэкенд) + Prisma |
| БД | PostgreSQL 14+ |
| Очереди | Redis 6+ |
| Оркестрация | **Temporal обязателен с v2.12.0** (отдельный контейнер + своя Postgres) |
| Прочее | Elasticsearch, temporal-ui; docker-compose в отдельном репо gitroomhq/postiz-docker-compose (8+ контейнеров) |
| Железо (мин. / реком.) | 2 vCPU / 2 ГБ (возможен OOM при сборке) / **4 vCPU / 8 ГБ**; в проде — HTTPS |

Практическая деталь из .env.example: при `STORAGE_PROVIDER=local` аватары соцсетей могут не сохраняться — фактически требуется Cloudflare R2. Для «лёгкого локального шлюза» это минус.

**Платное:** облако **$29–$99/мес** (Standard $29, Team $39, Pro $49, Ultimate $99; отличаются числом каналов, AI-квотами, лимитом вебхуков); в self-hosted лимитов нет. Cloud-only по существу: pre-approved приложения соцсетей (в self-host вы сами проходите App Review) и hosted MCP `mcp.postiz.com`. Обязательных внешних SaaS нет; опциональны Resend/SES (почта), RunPod (видео), Deepgram (транскрипция), Cloudflare R2.

### 4.3. Платформы, возможности и API

**Facebook Pages:** публикации (текст, фото, видео), Stories, threads через multi-part; **Reels не поддерживаются** (в отличие от TryPost). **Instagram:** полный набор — feed, карусели 2–20, Reels, Stories, trial reels, collaborators, аудио на Reels (через FB-подключение), alt text; два способа входа (через Facebook Business и instagram-standalone через Instagram Login).

**Уникальная особенность — Automations:** на вебхуках Meta строятся автоответы на комментарии и private replies (DM) для Facebook Pages и Instagram с opt-out по STOP-словам — единственная готовая реализация входящей модерации среди всех четырёх проектов. Скрытие/удаление чужих комментариев не документированы; полноценного inbox нет.

**Внешние контракты (самые богатые в классе):**
- публичный REST **`/public/v1`** (посты, загрузка медиа, интеграции, слоты расписания; OpenAPI на docs.postiz.com);
- Node-SDK `@postiz/node`, CLI, ноды n8n и Make;
- **MCP**: hosted `mcp.postiz.com` (~13 hosted-инструментов), self-hosted через `postiz-agent` (PyPI, AGPL);
- исходящие вебхуки на событие публикации.

**OAuth и токены:** своё Meta-приложение (`FACEBOOK_APP_ID/SECRET`, `INSTAGRAM_APP_ID/SECRET`), redirect `{domain}/integrations/social/{provider}`, localhost для dev документирован; токены в собственной PostgreSQL, с v2.26.0 — шифрование (`ENCRYPTION_PROVIDER=local | aws-kms`). Graph API v25.0.

**Для SuperAgents OS:** Postiz — строго внешний адаптер через REST/MCP; его стек в ядро не встраивается.

---

## 5. Аудит MCP-серверов

### 5.1. postiz-mcp (solomonneas/postiz-mcp)

- **Лицензия MIT** (проверена), npm `postiz-mcp` 0.2.0. Нишевый проект: 2 звезды, 28 коммитов, последний 2026-12-08, но инженерно самый зрелый из четырёх артефактов.
- **22 MCP-инструмента** поверх публичного REST Postiz:
  - *read (11, всегда):* list/check_integrations, find_next_slot, list_posts, get_missing_content, get_integration_settings, list_notifications, get_platform_analytics, get_post_analytics, list_voices, get_provider_settings_schema;
  - *write (8, `POSTIZ_ENABLE_WRITE=true`):* create_post (draft/schedule/now, мультиканальный `posts[]`, thread-режим), connect_integration (OAuth-URL), invoke_integration_tool, update_post_status, update_post_release_id, upload_file, upload_from_url, generate_video;
  - *delete (3, `POSTIZ_ENABLE_DELETE=true` + `confirm:true`):* delete_post, delete_post_group, delete_integration.
- **Транспорт:** stdio по умолчанию (идеален для десктоп-клиентов) или Streamable HTTP (`--http`, bearer, проверка host/origin, `/healthz`).
- **Безопасность/ошибки:** типизированные ошибки, локальный rate-limit-guard (30/час скользящее окно), учёт `X-RateLimit-*`, обработка 429 с `Retry-After`, zod-валидация, redaction секретов, 9 тестовых файлов.
- **Ограничения:** бесполезен без инстанса Postiz; прямая модерация комментариев платформ отсутствует (только generic `invoke_integration_tool`); DNS-редиректы при upload-from-url не фильтруются (README честно предупреждает).

### 5.2. meta-graph-api-mcp-server (jordanburke/meta-graph-api-mcp-server)

- **Лицензия MIT** (проверена), npm 1.0.0 опубликован 2025-12-16, с тех пор стагнация (последний push 2026-11-25, 5 открытых issues). 2 звезды.
- **19 инструментов в коде** (README заявляет 20): connection/get_my_pages/get_page; публикация и удаление постов Page; чтение/ответ/удаление комментариев; upload_photo по URL; insights страницы и поста; базовый Instagram (аккаунт, media, single-image публикация через container+media_publish, комментарии, insights).
- **Сильная сторона — OAuth 2.0 proxy** по MCP-спеку: dynamic client registration, `/.well-known/oauth-authorization-server`, сам проводит Facebook Login, обменивает short-lived токен на long-lived (~60 дней), page tokens через `/me/accounts`, выдаёт MCP-клиенту собственный JWT.
- **Слабые стороны:** Graph API **v21.0** (устарела; у TryPost/Postiz уже v25.0); токены — in-memory Map с очисткой старше часа (ре-авторизация ~каждый час и после рестарта); refresh_token grant заявлен, но не реализован; нет пагинации, retry, rate-limit-обработки; 1 тестовый файл.
- **Вердикт:** качественный каркас и референс OAuth-proxy; перед практическим использованием нужны доработки (persistence токенов, refresh, версия API, пагинация).

### 5.3. Официальные и альтернативные MCP-серверы

- **Meta выпустила официальный WhatsApp Business Tools MCP** — remote-сервер `mcp.facebook.com/whatsapp_business_tools` (Streamable HTTP, OAuth, scopes `business_management / whatsapp_business_management / whatsapp_business_messaging`; статус beta). Покрывает онбординг номеров, шаблоны, тестовую отправку, настройку вебхуков; хостится Meta, исходников сервера нет — в GitHub живёт companion-репозиторий **meta/agentic-tools** (MIT, существование проверено) с конфигурациями подключения.
- У Postiz официальный MCP — hosted `mcp.postiz.com` плюс `postiz-agent` (PyPI, AGPL); в основном репозитории postiz-app MCP-каталога нет.

**Таблица 1 — Альтернативные MCP-серверы по платформам (сторонние; данные GitHub на 2026-12-21)**

| Репозиторий | Лицензия | Звёзды | Ключевые возможности | Замечания |
|---|---|---|---|---|
| mcpware/instagram-mcp | MIT | 111 | 23 инструмента: публикация, карусели, Reels, комментарии (вкл. hide/delete), DM, hashtag search, insights; v19.0 | Лидер категории; DM требуют App Review (instagram_manage_messages) |
| qaassimq/instagram-mcp-server | MIT | 1 | 37–42 инструмента, два режима входа (instagram_login / facebook_login), stories, v26.0, GraphError с isAuthError | Свежая версия Graph API, но почти нет аудитории |
| FredShred7/whatsapp-mcp-server | MIT | 28 | 18 инструментов только на Cloud API: сообщения, реакции, шаблоны, диалоги через вебхуки; stdio | Осознанный отказ от неофициальных клиентов; Vitest, Docker |
| timoncool/telegram-api-mcp | MIT | 40 | Bot API 10.2: 185/185 методов; meta-режим из 2 инструментов, rate limiting, circuit breaker | Коммиты вплоть до 2026-12-21; npm @ekho/telegram-api-mcp |
| beautyfree/mcp-telegram | MIT | 36 | MTProto (личный аккаунт): 102 инструмента, модерация каналов, stories | Автоматизация личного аккаунта — риск блокировки по ToS |
| asrrin29/facebook-pages-mcp-server | MIT | 0 | ~28 инструментов, Graph v27.0, Messenger-диалоги, mint non-expiring Page token, tiered-права | Пирамида прав MCP_TOOL_PERMISSIONS; аудитория минимальна |

**Вывод по MCP-слою:** единого «сервера всех соцсетей» не существует. Мультиплатформенная публикация через MCP достижима только поверх Postiz; прямые Graph-обёртки закрывают FB/IG по отдельности. Для SuperAgents OS это не проблема: MCP-слой нужен для связи с OpenCode Desktop и внешними агентами, а собственные контракты SocialContract покрывают ту же функциональность нативно.

---

## 6. Официальные API Meta: доступ, лимиты, стоимость

### 6.1. Facebook Pages (Graph API)

- Graph API для Pages **бесплатен**. **App Review не нужен, пока приложение работает с собственными ресурсами**: в Development mode / Standard Access все permissions действуют для пользователей с ролью в приложении (admin/developer/tester); Business-приложения автоматически получают Standard Access. Advanced Access (чужие аккаунты/пользователи) требует App Review по каждому permission + Business Verification + ежегодную Data Use Checkup.
- **Актуальные permissions** (ни одно не deprecated): `pages_show_list`, `pages_manage_posts` (публикация), `pages_read_engagement` (чтение), `pages_manage_engagement` (создание/удаление комментариев, реакции), `pages_read_user_content` (чтение UGC). Правило 90 дней: неиспользуемое permission перезапрашивается.
- **Rate limits:** 200 вызовов/час на активного пользователя (app/user-токены); 4800 вызовов/24ч × число вовлечённых пользователей (Page-токены).
- **Вебхуки Pages:** подписка `feed` (посты/комментарии/реакции) требует `pages_manage_metadata` + `pages_show_list`; `messages` — `pages_messaging`. Эндпоинт — публичный HTTPS с валидным TLS (self-signed не поддерживается); подпись `X-Hub-Signature-256` (HMAC-SHA256 от app secret).
- **Токены:** short-lived user (1–2 ч) → long-lived (~60 дней, серверный обмен с app secret) → Page access token (из `/me/accounts`; на практике живёт неограниченно долго, пока активно приложение; официальная документация для Pages это прямо не заявляет — устойчивое поведение, уверенность Medium). Для Token Vault достаточно хранить Page token и раз в ~60 дней перегенерировать его через user-токен.

### 6.2. Instagram (Instagram Graph API)

- **Два пути:** Instagram API with Instagram Login (graph.instagram.com, permissions `instagram_business_*`, без Facebook Page) и классический через Facebook Login (graph.facebook.com, `instagram_*`). Для новых интеграций Meta рекомендует вариант с Unified Login. Аккаунт — Professional (Business/Creator). Instagram Basic Display API закрыт 04.12.2024.
- **App Review** нужен только для чужих аккаунтов; свой Professional-аккаунт работает в Standard Access.
- **Публикация:** лимит **100 API-постов за скользящие 24 часа** (расход проверяется через `GET /{ig-id}/content_publishing_limit`; в старых материалах фигурирует 50). Типы: images (JPEG), видео, REELS (включая trial reels), STORIES, CAROUSEL до 20 позиций.
- **Комментарии:** чтение, ответы, hide/unhide, удаление, отключение комментариев на media — полноценная модерация нативно; Meta рекомендует вебхуки вместо поллинга (rate limits).
- **Insights:** views, viewers, total_interactions, comments, likes; хранение пользовательских метрик ≤90 дней; часть account-метрик недоступна при <100 подписчиках. Hashtag search — только с Facebook Login, 30 уникальных хэштегов за 7 дней.

### 6.3. WhatsApp Business Cloud API

- **Единственный официальный вариант — Cloud API, хостинг Meta.** On-Premises API мёртв: заморозка функций с января 2024, закрытие регистрации с июля 2024, полная остановка **2025-10-23** (последняя версия v2.63); открытого наследника в официальной документации нет. Всё «self-hosted WhatsApp» (Evolution API, WAHA, Baileys, whatsapp-web.js) — неофициальные reverse-engineering клиенты, нарушающие ToS с риском блокировки номера.
- **Тарифы (per-message с 2025-07-01):** оплата только за доставленные сообщения; входящие от пользователей бесплатны всегда. Категории: Marketing, Utility, Authentication (template) и Service (ответы в 24-часовом окне).
- **Бесплатная квота:** **1000 service-сообщений в месяц на каждый номер**; с **2026-10-01** Meta возобновила оплату service-сообщений сверх квоты (статьи 2025 года, называющие их полностью бесплатными, устарели). Отдельно: ответы на Click-to-WhatsApp-объявления не тарифицируются до 7 дней внутри окна.
- **Тестовый номер:** до 5 получателей, отправка бесплатна. **Лимиты получателей:** 250 уникальных/24ч на старте; далее 2000 (после Business Verification либо 2000 доставленных за 30 дней), 10 000, 100 000, Unlimited — автоматически по качеству.
- **Ориентировочные ставки** (точные — rate card CSV на developers.facebook.com/docs/whatsapp/pricing): Marketing ~$0.025, Utility ~$0.0034, Authentication ~$0.0034 за сообщение (США/Европа); для других рынков отличается (Индия — существенно ниже).
- **Вебхуки:** `X-Hub-Signature-256`, публичный HTTPS, статусы sent/delivered/read. Официальный MCP-сервер (beta) — см. раздел 5.3.

---

## 7. Telegram, локальная инфраструктура и CORS

**Telegram Bot API:**

- **Бесплатен** (платны только массовые платные рассылки: до 1000 msg/s за Stars при 100k Stars на балансе). Лимиты: ~30 сообщений/сек общий, 20/мин в группу, ~1/сек в один чат; файлы до 50 МБ (скачивание через api.telegram.org).
- **Получение событий:** `getUpdates` (long polling; несовместим с активным вебхуком; необработанные updates хранятся ≤24 ч) или `setWebhook` (публичный HTTPS, порты 443/80/88/8443, заголовок `X-Telegram-Bot-Api-Secret-Token`).
- **Официальный self-hosted Bot API server** (tdlib/telegram-bot-api, **Boost Software License 1.0**) в режиме `--local` снимает главное ограничение: вебхук можно ставить на `http://localhost`, файлы — до 2000 МБ без выгрузки в облако.
- **Bot API 9.x — бизнес-чаты** (`business_connection`): бот, подключённый владельцем аккаунта, отвечает в его чатах; актуальная версия — Bot API 10.5. Telegram Business-функции доступны подписчикам Premium, но подключение бота бесплатно.

**CORS (проверено эмпирически 2026-12-21):**

- `graph.facebook.com` отвечает `Access-Control-Allow-Origin: *` на GET, POST, DELETE и OPTIONS-preflight; `api.telegram.org` — на simple-запросы. Значит, браузерное SPA технически может вызывать Graph API и Bot API напрямую, и для прототипа на собственных аккаунтах отдельный backend не обязателен.
- Но токены в браузере — зона доступа XSS и расширений; OWASP запрещает хранить токены в JS-доступных хранилищах. Решение: Token Vault с шифрованием AES-GCM, минимальные scopes, паттерны BFF.

**Вебхуки в dev:** Cloudflare Quick Tunnel (`cloudflared tunnel --url http://localhost:PORT`, без аккаунта и домена) или ngrok free (3 endpoints, 1 ГБ) + локальный приёмник ~30 строк Node (ответ на `hub.challenge` и проверка `X-Hub-Signature-256`). Для стабильного dev — Cloudflare named tunnel на своём домене; Cloudflare Workers (100k запросов/день бесплатно) — как безсерверный приёмник.

**OpenCode и MCP:** OpenCode (anomalyco/opencode, MIT) поддерживает MCP-серверы в `opencode.jsonc` (`mcp.servers`: local stdio / remote Streamable HTTP); OpenCode Desktop вышел в beta в декабре 2025. Связка SuperAgents OS ↔ OpenCode Desktop ↔ локальные MCP-серверы замыкается через mcp-proxy или supergateway (stdio → Streamable HTTP).

---

## 8. Сравнительная таблица проектов

**Таблица 2 — Сравнительная таблица: критерии × решения (данные на 2026-12-21)**

| Критерий | TryPost | Postiz (postiz-app) | postiz-mcp | meta-graph-api-mcp | Нативный путь |
|---|---|---|---|---|---|
| Лицензия | AGPL-3.0 | AGPL-3.0 | MIT | MIT | наш код |
| Активность | v2.1.1, коммиты ежедневно; bus-factor 1 | v2.30.0, 44.3k★, 2 мейнтейнера | 0.2.0, коммит 2026-12-08; ниша | npm застрял на 2025-12; стагнация | полный контроль |
| Self-hosting | Docker Compose; PHP 8.4 + PG/MySQL + Redis | Compose в отд. репо; Next.js + NestJS + PG + Redis + Temporal | npm-пакет; требует инстанс Postiz | npm-пакет; Node 18+, OAuth flow | не нужен |
| Железо (мин.) | 1 vCPU / 1 ГБ | 2 vCPU / 2 ГБ (реально 4/8) | минимально | минимально | нулевое |
| Платное / обязательное | нет; Stripe выключается SELF_HOSTED | нет; фактически нужен R2 для аватаров | нет | нет | нет (кроме тарифов WhatsApp) |
| Facebook Pages | посты, Reels, Stories, insights (v25.0) | посты, Stories, insights; Reels нет | через Postiz | посты, комментарии, insights (v21.0) | полный контроль (v25.0+) |
| Instagram Business | карусели, Reels, Stories, trial, 1-й комментарий; оба входа | полный набор + Automations | через Postiz | только single-image, комментарии | полный контроль |
| Комментарии / DM | только свой первый комментарий | автоответы + private replies; inbox нет | generic tool | чтение/ответ/удаление (FB) | всё через Graph API |
| OAuth и токены | своё Meta-приложение; БД; refresh фоном | своё приложение; шифрование с v2.26 | API-ключ Postiz | OAuth-proxy, токены в RAM ~1 ч | Token Vault (AES-GCM, Dexie) |
| MCP / REST / вебхуки | REST 60 rpm; 87 MCP tools; вебхуки HMAC ×8 | REST /public/v1 + OpenAPI; hosted MCP; вебхуки | 22 MCP tools, stdio+HTTP | 19 MCP tools, stdio+HTTP | свой REST/MCP по мере надобности |
| Локальный запуск | localhost документирован; туннель для вебхуков | localhost:4200 документирован | stdio из коробки | stdio требует HTTP-OAuth | родная среда |
| Роль в SuperAgents OS | альтернатива (fallback-шлюз) | мощный внешний шлюз, тяжёлый стек | MCP-мост к Postiz для OpenCode | референс OAuth-proxy, доработать | **основной путь прототипа** |

Подробная версия с колонкой «Наши действия» — в [xlsx-файле](SuperAgents_OS_Social_Gateway_comparison.xlsx).

---

## 9. Архитектурная схема

Рендер PNG: [superagents_social_gateway_architecture.png](superagents_social_gateway_architecture.png)

```mermaid
flowchart TD
    subgraph L1["Слой 1 · Ядро SuperAgents OS (React 19 + Vite + TS, локальная архитектура)"]
        direction LR
        K1["Kernel → Services → Panels"]
        K2["EventBus (единственная шина)"]
        K3["DI: lazy registerFactory"]
        K4["Dexie / IndexedDB"]
        K5["Агенты (единые контракты)"]
    end

    subgraph L2["Слой 2 · Social Gateway Service (нативная разработка)"]
        direction LR
        S1["SocialContract<br/>publish / comments / moderation / analytics / inbox"]
        S2["Channel Registry<br/>capabilities-флаги"]
        S3["Token Vault<br/>AES-GCM в Dexie, refresh-циклы"]
        S4["Scheduler<br/>локальная очередь"]
    end

    subgraph L3["Слой 3 · Adapter Layer — один интерфейс, две реализации"]
        direction LR
        subgraph A["A. Нативные адаптеры (прототип)"]
            direction TB
            N1["Facebook Pages Adapter — Graph API v25.0"]
            N2["Instagram Adapter — feed / Reels / Stories / комментарии"]
            N3["Telegram Adapter — Bot API, getUpdates / setWebhook"]
            N4["WhatsApp Cloud Adapter — Cloud API, шаблоны, вебхуки"]
        end
        subgraph B["Б. Внешние шлюзы (опционально, self-hosted)"]
            direction TB
            E1["Postiz — 34 платформы, REST /public/v1, MCP"]
            E2["TryPost — 13 платформ, REST + 87 MCP tools"]
            E3["postiz-mcp (MIT) — 22 инструмента, stdio/HTTP"]
            E4["meta-graph-api-mcp (MIT) — 19 инструментов FB/IG"]
        end
    end

    subgraph L4["Слой 4 · Транспорт и dev-инфраструктура (бесплатно)"]
        direction LR
        T1["fetch() из SPA<br/>CORS Graph API: ACAO *"]
        T2["mcp-proxy / supergateway<br/>stdio → Streamable HTTP"]
        T3["Webhook Receiver<br/>~30 строк Node + подпись"]
        T4["Cloudflare Tunnel / ngrok<br/>публичный HTTPS"]
        T5["telegram-bot-api --local<br/>вебхук на localhost"]
    end

    subgraph L5["Слой 5 · Внешние платформы (официальные API)"]
        direction LR
        P1["Facebook Pages<br/>Standard Access, $0"]
        P2["Instagram Business<br/>Graph API, $0"]
        P3["Telegram<br/>Bot API, $0"]
        P4["WhatsApp Cloud API<br/>1000 service/мес $0"]
    end

    L1 -->|"контракты · EventBus"| L2
    L2 -->|"Strategy: выбор адаптера"| L3
    L3 -->|"HTTPS/JSON · OAuth · X-Hub-Signature-256"| L4
    L4 -->|"исходящие вызовы / входящие события"| L5
```

Принципы схемы: агенты общаются только с SocialContract, никогда — с специфичными инструментами провайдеров; подмена адаптера (нативный ↔ внешний шлюз) не затрагивает ядро; входящие события нормализуются в EventBus; токены живут только в Token Vault.

---

## 10. Расходы, риски безопасности и лицензирования

### 10.1. Обязательные и необязательные расходы

**Таблица 3 — Структура расходов при интеграции**

| Статья расходов | Статус | Сумма / условие |
|---|---|---|
| FB Pages API / IG Graph API / Telegram Bot API | обязательно | **0 ₽** — бесплатно на своих аккаунтах (Standard Access) |
| Meta developer-аккаунт и приложения | обязательно | 0 ₽ |
| WhatsApp Cloud API: тестовый номер (5 получателей) | обязательно для MVP | 0 ₽ |
| WhatsApp service-сообщения | условно бесплатно | 1000 шт./мес на номер; далее ~$0.0034/шт (США/Европа) |
| WhatsApp шаблоны (marketing/utility/auth) | платно при использовании | per-message с 2025-07-01; marketing ~$0.025/шт (США/Европа) |
| Business Verification у Meta | необязательно | 0 ₽; нужна для Advanced Access и WhatsApp-лимитов >250 |
| App Review у Meta | необязательно | 0 ₽, недели процесса; только для чужих аккаунтов |
| Туннель для вебхуков (Cloudflare Quick Tunnel / ngrok free) | необязательно | 0 ₽; named tunnel — стоимость домена (~$10/год) |
| Self-host TryPost / Postiz | необязательно | 0 ₽ лицензии; VPS 1–2 ГБ ~$5–10/мес либо локальная машина |
| Postiz Cloud / TryPost Cloud | альтернатива self-host | $29–$99/мес; технически не требуется |
| OpenCode, mcp-proxy, supergateway, telegram-bot-api --local | необязательно | 0 ₽ (MIT / BSL-1.0) |

### 10.2. Риски безопасности и обязательные меры

1. **Токены в браузере** — хранить только в Token Vault с AES-GCM; ключ шифрования не в том же хранилище в открытом виде; минимальные scopes. OWASP приравнивает JS-доступные хранилища к утечке при первой XSS.
2. **Проверка подписи вебхуков** — `X-Hub-Signature-256` обязателен; без проверки эндпоинт принимает подделки.
3. **Расширения браузера** имеют доступ к IndexedDB — аргумент против долгоживущих токенов и за периодический refresh.
4. **postiz-mcp upload-from-url** — DNS-редиректы на приватные адреса не фильтруются; держать `POSTIZ_UPLOAD_ROOTS` в белых списках.
5. **meta-graph-api-mcp** хранит токены в RAM и генерирует client_secret = client_id — не использовать без доработки.
6. **Токен Telegram в URL** при прямых вызовах попадает в историю браузера — в продакшене маршрутизировать через локальный прокси или Bot API server `--local`.

### 10.3. Риски лицензирования

TryPost и Postiz — AGPL-3.0. Использовать их как отдельные сервисы через REST/MCP безопасно (лицензия не «заражает» клиентский код); обязательства возникают только при модификации исходников и предоставлении версии как сервиса (§13 — раскрытие изменений). **Правило для SuperAgents OS: не форкать и не патчить TryPost/Postiz, интегрироваться только через публичные контракты.** postiz-mcp и meta-graph-api-mcp — MIT (модификация разрешена с сохранением copyright-уведомления). telegram-bot-api — BSL-1.0. Неофициальные WhatsApp-клиенты исключены (ToS-риск).

---

## 11. Рекомендуемый вариант и альтернатива

**Рекомендация для первого прототипа — нативный Adapter Layer.** Обоснование:

1. Целевых платформ всего четыре, их официальные API бесплатны и полностью документированы — посредник не нужен.
2. Ценности SuperAgents OS (единые контракты агентов, EventBus, локальная Dexie-архитектура, отказ от тяжёлых backend) прямо конфликтуют со стеком TryPost (PHP + PostgreSQL + Redis) и тем более Postiz (NestJS + Temporal + Elasticsearch).
3. Объём работ мал: Graph API — REST/JSON, два десятка эндпоинтов покрывают публикацию, комментарии, модерацию и insights.
4. Нулевой bus-factor: ни одна внешняя зависимость не может «умереть» и остановить продукт.

Готовые проекты не отбрасываются: их API-модель (пост → каналы → расписание, HMAC-вебхуки, MCP-инструменты) берётся как референс контрактов; postiz-mcp изучается как эталон гейтинга прав (write/delete-флаги) и rate-limit-обработки.

**Альтернатива на случай проблем — TryPost как внешний шлюз.** Если собственной реализации FB/IG станет не хватать (нужны 13+ платформ сразу, или свои адаптеры отстают от изменений API), подключается self-hosted TryPost: он покрывает FB/IG полнее Postiz (Reels на Facebook, trial reels, первый комментарий), весит 1 ГБ RAM против 2–8 ГБ, даёт REST + 87 MCP tools + подписанные вебхуки и не тянет Temporal. Postiz — вариант №2 внешнего шлюза: когда критичны 34 платформы и Automations (автоответы на комментарии и private replies по вебхукам Meta). Оба сценария не меняют контрактный слой: внешний шлюз садится за тот же SocialContract.

**Что можно испытать полностью бесплатно уже сегодня** (без App Review, Business Verification, платёжных данных и домена):

- **Facebook Pages** — публикация, комментарии, insights на своей Page в Development mode;
- **Instagram** — публикация feed/Reels/Stories, комментарии, insights на своём Professional-аккаунте (оба пути входа);
- **Telegram** — бот через BotFather; getUpdates вообще без туннеля, или setWebhook через Cloudflare Quick Tunnel;
- **WhatsApp** — тестовый номер с 5 получателями, до 1000 бесплатных service-сообщений/мес на номер;
- **OpenCode Desktop + локальные MCP-серверы** через mcp-proxy — все компоненты MIT/BSL.

Единственная статья расходов при росте — исходящие WhatsApp-шаблоны и service-сообщения сверх квоты.

---

## 12. Последовательность интеграции в SuperAgents OS

План от дешёвого к дорогому: каждый этап даёт работающий результат и не требует отката. Оценки — для одного разработчика, при существующих контрактах и EventBus в ядре.

**Таблица 4 — Этапы интеграции Social Gateway**

| Этап | Содержание | Результат | Оценка |
|---|---|---|---|
| 0 | Подготовка: Meta developer-аккаунт, Business-приложение, роли tester на своих аккаунтах; бот через BotFather; тестовый номер WhatsApp | все 4 канала доступны, $0 | 1 день |
| 1 | SocialContract + Channel Registry + Token Vault: TS-интерфейс publish/comments/moderation/analytics/inbox, capabilities-флаги, AES-GCM-хранилище в Dexie, сервис в DI через registerFactory, события в EventBus | контрактный каркас | 2–3 дня |
| 2 | TelegramAdapter: getUpdates long polling из SPA (Web Worker при закрытой вкладке; опц. setWebhook + Quick Tunnel) | первый живой канал | 1–2 дня |
| 3 | FacebookAdapter + InstagramAdapter: OAuth на localhost, long-lived/Page token, публикация, комментарии, insights | публикация и модерация FB/IG | 3–4 дня |
| 4 | WhatsAppCloudAdapter: сообщения, шаблоны, вебхук-приёмник (~30 строк Node) за Quick Tunnel, проверка подписи | четвёртый канал | 2 дня |
| 5 | Scheduler + Panels: локальная очередь публикаций, UI, retry с backoff, учёт rate limits | продуктивный контур | 3–4 дня |
| 6 | MCP-мост: mcp-proxy/supergateway → opencode.jsonc; опц. postiz-mcp как внешний инструмент | агенты OpenCode Desktop работают с каналами | 1–2 дня |
| 7 | Опционально: TryPost/Postiz как внешний шлюз за тем же SocialContract (Strategy-подмена) | расширение до 13–34 платформ | 2–3 дня |

Этапы 0–4 дают полноценный прототип на четырёх платформах за 1–2 недели; этапы 5–6 доводят до продуктивного контура; этап 7 — опциональный рост охвата без единой строчки в агентах.

---

## 13. Компоненты для собственной реализации

Принцип: всё, что составляет ядро ценности SuperAgents OS или специфично для её архитектуры, пишется нативно; всё, что является самостоятельным тяжёлым продуктом с собственной инфраструктурой, подключается (не переписывается и не форкается) как внешний шлюз.

**Таблица 5 — Брать готовое vs писать нативно**

| Компонент | Решение | Обоснование |
|---|---|---|
| SocialContract, Channel Registry, Token Vault, Scheduler | **писать нативно** | ядро ценности ОС; тесная связка с EventBus/DI/Dexie; в готовых проектах этого контракта нет |
| Адаптеры FB / IG / Telegram / WhatsApp Cloud | **писать нативно** | 4 API, REST/JSON; ~1–2k строк на канал; внешние обёртки преимуществ не дают |
| Webhook Receiver (hub.challenge + подписи) | **писать нативно** | ~30 строк Node; любой готовый вариант тяжелее задачи |
| MCP-мост для OpenCode | **брать готовое** | mcp-proxy / supergateway (MIT) решают задачу целиком |
| Мультиплатформенный шлюз на 13–34 сети | **брать готовое** (при необходимости) | TryPost/Postiz — годы работы; форкать нельзя (AGPL), интегрировать через REST дёшево |
| telegram-bot-api --local | **брать готовое** | официальный tdlib/telegram-bot-api, BSL-1.0, без ToS-рисков |
| Rate limiting / OAuth-flow / Graph-клиент | **писать нативно, референс — MIT-серверы** | postiz-mcp показывает паттерны (guard, 429/Retry-After, redaction); свои ~200 строк проще чужих зависимостей |
| MCP-инструменты каналов для сторонних агентов | **по ситуации** | для своих каналов не нужны (есть SocialContract); для сторонних MCP-клиентов — обернуть контракт по образцу postiz-mcp |

**Явные «не делать»:** не форкать и не патчить TryPost/Postiz (AGPL + потеря апстрима); не строить свой оркестратор поверх чужого UI; не использовать неофициальные WhatsApp-клиенты; не поднимать PostgreSQL/Redis/Temporal в ядре SuperAgents OS — внешний шлюз, если понадобится, живёт рядом как отдельный сервис за контрактом.

---

## 14. Выводы

Исследование подтвердило достижимость цели: все четыре целевые платформы подключаются к SuperAgents OS без платных посредников. Facebook Pages, Instagram Business и Telegram полностью бесплатны на собственных аккаунтах уже в Development mode; WhatsApp Cloud API бесплатен в границах тестового номера и квоты service-сообщений, а его «нельзя self-host» — свойство категории: единственная легальная точка входа — облако Meta, архитектура должна честно ходить в Cloud API.

Из четырёх проектов ни один не является обязательным звеном. TryPost и Postiz полезны как опциональные внешние шлюзы массового охвата и эталоны API-дизайна; postiz-mcp — лучший MCP-мост к Postiz и образец инженерной дисциплины; meta-graph-api-mcp-server — референс OAuth-proxy для Graph API, требующий доработки. Рекомендованный прототип — нативный Adapter Layer за единым SocialContract с Token Vault на Dexie; альтернатива — TryPost как внешний шлюз; оба пути совместимы и подменяемы без изменения агентных контрактов.

Ключевые предостережения: закладывать проверку `X-Hub-Signature-256` и шифрование токенов с первого дня; не доверять устаревшим материалам о бесплатности WhatsApp-ответов (per-message тарифы с 2025-07-01, возврат оплаты service-сообщений с 2026-10-01, лестница лимитов 250/2000/10000); помнить, что `gitroomhq/postiz` не существует — актуален `gitroomhq/postiz-app`; учитывать bus-factor (у TryPost один автор, у meta-graph-api-mcp замороженный npm) — зависимость от них не должна быть критической.

---

## Приложение A. Источники и уровни уверенности

**[High]** — файл/код/документация просмотрены напрямую (raw.githubusercontent.com, официальная документация, эмпирические curl-проверки); **[Medium]** — официальная документация по косвенным страницам или согласованность вторичных источников; **[Low]** — единичные упоминания, на выводы не влияют. Все URL проверены 2026-12-21.

| Источник | Что подтверждает | Уровень |
|---|---|---|
| github.com/trypostit/trypost — LICENSE.md, composer.json, compose.prod.yaml, docs.trypost.it | AGPL-3.0; PHP 8.4/Laravel; PG/MySQL + Redis; 1 vCPU/1 ГБ; 13 платформ; FB Reels/Stories; IG оба входа; REST 60 rpm; 87 MCP tools; HMAC-вебхуки | High |
| github.com/gitroomhq/postiz-app — LICENSE, package.json, schema.prisma, .env.example; docs.postiz.com | AGPL-3.0; NestJS+Next.js+Temporal; 2/8 ГБ; 34 платформы; FB без Reels; IG полный; Automations; /public/v1; шифрование токенов v2.26+ | High |
| github.com/gitroomhq/postiz (проверка существования) | репозиторий не существует (HTTP 404); актуальный — postiz-app | High |
| github.com/solomonneas/postiz-mcp — LICENSE, package.json, src/, tests/ | MIT; 22 инструмента; stdio + Streamable HTTP; rate-limit guard; write/delete-гейтинг; 9 тестовых файлов | High |
| github.com/jordanburke/meta-graph-api-mcp-server — LICENSE, src/ | MIT; 19 инструментов; Graph v21.0; OAuth-proxy; токены в RAM ~1 час; refresh не реализован | High |
| developers.facebook.com/docs/graph-api/overview/access-levels; /docs/permissions; /docs/graph-api/overview/rate-limiting; /docs/facebook-login/guides/access-tokens; /docs/graph-api/webhooks/getting-started; /docs/pages/webhooks | Standard vs Advanced Access; permissions; 200/час и 4800/24ч; токены; X-Hub-Signature-256 | High (лимит Page-токенов — Medium) |
| developers.facebook.com/docs/instagram-platform (content-publishing, comment-moderation, insights, hashtag-search) | два пути входа; 100 постов/24ч; полная модерация комментариев; метрики; 30 хэштегов/7 дней | High |
| developers.facebook.com/docs/whatsapp/pricing; /docs/whatsapp/messaging-limits; /docs/whatsapp/on-premises; /documentation/mcp/whatsapp-business-tools-mcp; github.com/meta/agentic-tools | per-message тарифы; 1000 service/мес; лестница 250/2000/10k/100k; On-Prem EOL 2025-10-23; официальный WhatsApp MCP (beta) | High (ставки — Medium, из rate card) |
| help.twilio.com (Changes to WhatsApp's Pricing, Oct 2026); visitoai.com; blueticks.co; reflektlab.ai | подтверждение: с 2026-10-01 первые 1000 service-сообщений/мес бесплатны, далее платно; per-message с 2025-07-01 | Medium (согласованные вторичные источники) |
| core.telegram.org/bots/api, /bots/faq, /bots/webhooks; github.com/tdlib/telegram-bot-api | лимиты ботов; порты вебхуков; Bot API 9.x/10.5; --local (вебхук на localhost, файлы 2000 МБ); BSL-1.0 | High |
| Эмпирическая проверка CORS (curl, 2026-12-21) | graph.facebook.com и api.telegram.org отдают ACAO: *; прямые вызовы из SPA возможны | High |
| opencode.ai/docs/mcp-servers; github.com/anomalyco/opencode; github.com/sparfenyuk/mcp-proxy; npm supergateway | OpenCode mcp.servers (local/remote); Desktop beta (дек. 2025); stdio→HTTP мосты | High (связка — Medium) |
| cheatsheetseries.owasp.org (Session Management); fusionauth.io | запрет хранения токенов в JS-доступных хранилищах; паттерны минимизации | High/Medium |
| ngrok.com/pricing; developers.cloudflare.com (tunnels, workers pricing) | free tiers туннелей и Workers | High |
| postiz.com/pricing; postiz.com/openclaw; pypi.org/project/postiz-agent; spicapost.com/mcp-servers/postiz | Postiz Cloud $29–$99/мес; hosted MCP; postiz-agent | Medium |
| github.com/mcpware/instagram-mcp; /timoncool/telegram-api-mcp; /FredShred7/whatsapp-mcp-server; /beautyfree/mcp-telegram; /qaassimq/instagram-mcp-server; /asrrin29/facebook-pages-mcp-server | альтернативные MCP-серверы: возможности, лицензии, активность | Medium |
| Страницы GitHub проектов (звёзды, коммиты, даты) | активность TryPost, Postiz, postiz-mcp, meta-graph-api-mcp на 2026-12-21 | High (страницы), Medium (contributor-состав) |

---

*Сопутствующие материалы: [docx-версия брифа](SuperAgents_OS_Social_Gateway_Research_Brief.docx) · [PDF](SuperAgents_OS_Social_Gateway_Research_Brief.pdf) · [сравнительная таблица xlsx](SuperAgents_OS_Social_Gateway_comparison.xlsx) · [архитектурная схема PNG](superagents_social_gateway_architecture.png)*