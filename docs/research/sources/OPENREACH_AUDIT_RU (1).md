# OpenReach: Deep Technical Audit — адаптация для этичного education lead generation

**Дата:** 11 декабря 2026 г.
**Объект:** [duckduckdeploy/openreach](https://github.com/duckduckdeploy/openreach) @ `dcc7143` (2026-10-26), v0.1.0, MIT
**Метод:** полный форензик 321 файла (≈30 154 строк TS/TSX, монорепозиторий pnpm); каждое утверждение о коде — с путём `файл:строка`; внешние цены сверены с сайтом YepAPI; Reddit API terms — по официальному Data API Wiki и обзорам 2026 г.
**Целевой сценарий:** solo-оператор ищет людей, **явно** выражающих интерес к онлайн-урокам английского (LearnEnglish.life / See Guru), заработок — referral-комиссия за приведённого платящего ученика. Без automated outreach.

**Маркировка фактов:** **[Код]** — проверено в исходнике; **[Док]** — заявление README/сайта, не подтверждённое кодом; **[Реком]** — моя рекомендация. Цены YepAPI — **[Код+Сайт]** (совпадают).

---

## Deliverable 1. Repository Architecture Diagram

### 1.1 Монорепозиторий (pnpm workspace, `package.json:1-8`; `engines: node >= 26` **[Код]**)

```
openreach/
├── apps/
│   ├── api/        Fastify API + MCP server + pg-boss worker (порт 4300)
│   ├── app/        Dashboard: Next.js 16.4.3 + React 19.3 (порт 3300)
│   └── web/        Публичный сайт openreach.gg + docs (порт 3301)
├── packages/
│   ├── shared/     Реестр источников, intent-эвристики, rules, модели AI (models.json)
│   └── yepapi/     Типизированный клиент YepAPI + таблица цен (pricing.ts)
├── plugins/openreach/   Claude Code plugin: 5 skills (find-influencers, find-leads,
│                        brand-monitor, find-customers, community-plan)
├── docker-compose.yml  postgres:17 + api + app + web (один образ) + caddy (profile https)
└── Dockerfile          node:26-bookworm-slim, corepack pnpm 10.30.3
```

### 1.2 Runtime-топология **[Код: docker-compose.yml, Dockerfile, apps/api/src/server.ts]**

```
┌──────────────────────────── Windows 10 (Docker Desktop ≥ 4 GB) ────────────────────────────┐
│                                                                                             │
│  postgres:17 (порт 5436, только 127.0.0.1)                                                 │
│     ├── БД openreach  — accounts/sessions/api_keys/oauth/usage_log (core-schema.ts)        │
│     └── БД openreach_data — projects/creators/leads/monitors/mentions/api_cache (data-schema.ts)
│                                                                                             │
│  api (Fastify :4300)  ── один контейнер, три роли:                                           │
│     ├── REST /api/*          (routes/: account, projects, creators, leads, monitors,        │
│     │                         lookups, oauth, public-tools)                                 │
│     ├── MCP  /mcp            (Streamable HTTP, stateless; server.ts:371-403)                │
│     └── worker pg-boss       (jobs/queue.ts: startWorker; очередь в БД, retryLimit: 0)      │
│           ├── scheduler.tick      каждые 5 мин  → claim due-мониторов                       │
│           ├── maintenance.cleanup каждые 15 мин → чистка кэша, зомби-ранов                   │
│           ├── monitor.run        (concurrency 3)                                            │
│           └── leads.run          (grid-поиск по городу)                                     │
│                                                                                             │
│  app (:3300) и web (:3301) — тот же образ, `next start`                                     │
│                                                                                             │
└─────────────────────────────────────────────────────────────────────────────────────────────┘
                          │ HTTPS (профиль `https`: Caddy + Let's Encrypt)
                          ▼
              внешний мир (только по явному включению профиля)

Исходящие вызовы API (apps/api/src):
  yepapi.com      — Google SERP $0.01/10, Maps $0.07, scrape, AI chat (ключ юзера, AES-256-GCM)
  hn.algolia.com   — бесплатно, User-Agent "OpenReach/0.1" (community.ts:33,86)
  api.github.com   — бесплатно (+GITHUB_TOKEN опц.)
  api.stackexchange.com — бесплатно (+key опц.)
  oauth.reddit.com — только при REDDIT_CLIENT_ID/SECRET (application-only OAuth)
```

### 1.3 Data flow ключевого сценария (customer finding) **[Код: mention-search.ts]**

```
find_conversations {problems, competitors, sources, phrasings, depth, days, aiScoring}
   │
   ├─ planSearches()            ← ЦЕНА ЗАРАНЕЕ: serpUsd/serpUsdMax (mention-search.ts:63-93)
   │    для каждого SERP-источника × problem × формулировка:
   │      "site:reddit.com {query} -excl after:2026-11-01"
   │      retries: [ "{query} … site:…", "{query} reddit …" ]   ← 3 попытки, если Google
   │                                                              «теряет» site: (honoured():68-72)
   ├─ runSearches()             ← mapLimit 4 параллельно; ошибки → warnings, фатальные → abort
   │    SERP: yep.serp.google() → fromSerp() фильтр belongsTo(хост источника)
   │    API: searchApi() → fromApi() (у HN/GH/SO есть author/score, у SERP — нет)
   ├─ scoreMentions()           ← дедуп canonicalUrl() (срезает utm_*, www/old.reddit → reddit.com);
   │    фильтр onTopic (≥50% значимых слов); intentOf() эвристика 0-100; sentimentOf()
   ├─ aiScore() [опц.]          ← батчи по 25, gemini-2.5-flash, JSON-вердикт relevant/intent/
   │    sentiment/note; неудачный батч → остаются эвристики (mention-search.ts:256-300)
   └─ ранжирование по intent → mentions[] + communities (rankCommunities)
        ↓ save/save_creators нет — люди не «сохраняются», треды сохраняет monitor/mentions
```

---

## Deliverable 2. File-by-File Implementation Map

### 2.1 Ядро поиска и бизнес-логика

| Файл (строк)                                 | Назначение                                                                                                                                                                                                                                                                                                                                                                                                                                             | Ключевые строки                                                                                                                                                     |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/shared/src/sources.ts` (191)       | **Реестр 69 источников** в 10 группах (reddit/qa/dev/startup/reviews/social/video/blogs/forums/apps); `Source` = {id, domains[], site?, word?, api?, mentions, conversations}; `belongsTo()` — проверка хоста; `sourceOfUrl()` — самый специфичный site-матч                                                                                                                                                                                           | `SOURCES` :71-139; api-источники: reddit/stackoverflow(api:stackexchange)/hackernews(api:hn)/github; docstring-доктрина «never scrapes a site that refuses it» :5-9 |
| `apps/api/src/lib/mention-search.ts` (334)   | Движок всех conversation/mention-поисков: `planSearches` (план+цена), `runSearches` (исполнение, mapLimit 4, SERP_ATTEMPTS=3, honoured()-детект dropped `site:`), `canonicalUrl` (дедуп), `scoreMentions` (onTopic-фильтр + intent + sentiment + бот-фильтр `[bot]$\|dependabot\|renovate…`), `aiScore` (батчи AI_BATCH=25), `rankCommunities`                                                                                                         | :17-30 SearchRequest; :44 SERP_ATTEMPTS; :63-93 план; :100-116 canonicalUrl; :159-216 runSearches; :224-247 scoreMentions; :252-301 aiScore; STOPWORDS :222         |
| `packages/shared/src/conversations.ts` (136) | **Intent-скоринг**: INTENT_TEMPLATES («{q}», «best {q}», «{q} recommendations», «looking for {q}», «alternative to {q}», «how do you {q}», «any tool for {q}»); ASKING/FRUSTRATED/POSITIVE/NEGATIVE regex (англ.); `intentOf`: база 10, asking +35/20, вопрос +15, фрустрация +15, конкурент +15, ≥10 комм. +5, ≤30 дней +10, >365 дней −20; `parseResultMeta` — парсинг Google-сниппета «50+ comments · 6 months ago»; `subredditOf`; `afterOperator` | :25-32 шаблоны; :34-41 intentQueries; :43-46 regex; :63-92 intentOf; :95-121 parseResultMeta                                                                        |
| `apps/api/src/lib/community.ts` (245)        | 4 официальных API: HN Algolia (`search_by_date`, typoTolerance:false), GitHub `/search/issues` (in:title,body + created:>=), Stack Exchange `/2.3/search/excerpts`, Reddit application-only OAuth (`grant_type=client_credentials`, sort=new/relevance, t=day/week/month/year/all, фильтр over_18); таймаут 15 с; 429/403 → CommunityApiError, **без ретраев вокруг блокировок**                                                                       | :33 UA; :86-107 HN; :119-140 GH; :146-165 SE; :185-216 Reddit; :228-233 searchApi                                                                                   |
| `apps/api/src/services/lookups.ts` (301)     | **Реестр 9 платных lookups** (name/feature/ttl/estimate/run): find_creators, analyse_creator, analyse_creators, similar_creators, find_leads, lead_emails, brand_mentions, find_conversations, find_subreddits; `searchEstimate` — формула цены; `communitySearch` — связка SERP+AI; TTL: конверсации 12ч, упоминания 6ч, leads 7д, subreddits 7д, emails 30д                                                                                          | :91-297 определения; input-схемы zod у каждого                                                                                                                      |
| `apps/api/src/lib/yep.ts` (345)              | Обёртка YepAPI c **бюджет-инфорсментом**: перед каждым платным вызовом — `SELECT … FOR UPDATE` по usage_log месяца (in-flight учёт: конкурентные вызовы видят траты друг друга); `budget_reached` AppError; `freeOnly`-методы (balance) работают всегда; «row that could not be written stays counted»                                                                                                                                                 | :126-131 budgetReached; :160-183 spend-check; :211 комментарий                                                                                                      |
| `apps/api/src/lib/creators.ts` (380)         | Дискавери инфлюенсеров YouTube/TikTok/Instagram (поиск + пагинация Google-индекса), анализ профиля (followers, avgViews, engagementRate, postsPerWeek, emails/phones из bio)                                                                                                                                                                                                                                                                           | ANALYSE_USD :? — $0.02-0.03/криэйтор                                                                                                                                |
| `apps/api/src/lib/leads.ts` (84)             | Maps: `searchPlaces` ($0.07/стр. 20 мест), `dedupeLeads` по placeId, emails: website-метод = **scrape homepage** ($0.01, `/v1/scrape` markdown), directory-метод = email-справочник ($0.03)                                                                                                                                                                                                                                                            | MAPS_PAGE_USD :10; EMAIL_USD :61-65                                                                                                                                 |
| `apps/api/src/services/lead-search.ts` (230) | Фоновый lead search: режимы text/grid (сетка по городу: size × spacingKm, radius = spacing×0.75, ≤50 км), `LEAD_SEARCH_MAX_CALLS=500` ceiling, heartbeat, статус queued/running/done/failed/cancelled                                                                                                                                                                                                                                                  | grid :44-48; env-лимиты .env.example                                                                                                                                |
| `apps/api/src/services/monitors.ts` (247)    | Мониторы brand/topic: schedule manual/daily/weekly/monthly (`RUNS_PER_MONTH: {manual:0, daily:30, weekly:4.35, monthly:1}` — shared/index.ts), `estimateMonitor` (цена запуска и месяца), lookback-окно по lastRunAt, `startMonitorRun`/`processMonitorRun` с heartbeat                                                                                                                                                                                | :22 MonitorInput; :49-62 estimate                                                                                                                                   |
| `apps/api/src/jobs/scheduler.ts` (70)        | Тик каждые 5 мин: claim due-мониторов **атомарным UPDATE … WHERE next_run_at <= now RETURNING** (два воркера не запустят один ран); next_run_at двигается от собственного прошлого значения целыми периодами; retry через 15 мин при гонке                                                                                                                                                                                                             | :21-50                                                                                                                                                              |
| `apps/api/src/jobs/queue.ts` (81)            | pg-boss в Postgres; 4 очереди; `retryLimit: 0` (упавший ран не перезапускается вслепую), expireInSeconds 6 ч; scheduler.tick */5, cleanup */15                                                                                                                                                                                                                                                                                                         | :57-60                                                                                                                                                              |
| `apps/api/src/lib/pool.ts` (61)              | `mapLimit(items, concurrency, fn)` — примитив параллелизма (SERP: 4, AI: 3, analyse: 4)                                                                                                                                                                                                                                                                                                                                                                | —                                                                                                                                                                   |

### 2.2 API / MCP / безопасность

| Файл                                                   | Назначение                                                                                                                                                                                                                                                                                                                                                                                | Ключевое                                                                                                |
| ------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `apps/api/src/mcp/server.ts` (403)                     | **38 MCP-инструментов** = 29 статичных + 9 динамических (цикл `for (const lookup of lookups)` :177); все — тонкие обёртки над REST через `app.inject()` с ключом самого юзера (одна валидация/цена/лимиты); `MAX_RESULT_CHARS=120_000`; AGENT_VIEWS-«похудение» ответов; `readOnlyHint` только у бесплатных чтений; инструкции сервера: «Never contact anyone on the user's behalf» :86   | :100-118 rest(); :124-176 статичные; :177-199 lookups; :371-403 stateless /mcp, 401 → RFC 9728 metadata |
| `apps/api/src/lib/crypto.ts` (30)                      | AES-256-GCM (iv.tag.ciphertext, base64); `sha256`; ключи `oreach_<43 симв.>`, хранится только SHA-256-хэш, префикс для отображения                                                                                                                                                                                                                                                        | :8-14 encrypt; :26-33 newApiKey                                                                         |
| `apps/api/src/lib/auth.ts` + `services/oauth.ts` (339) | better-auth (sessions); OAuth для MCP-клиентов: RFC 7591 dynamic client registration (public clients, PKCE S256), одноразовые codes, access 1 ч, ротация refresh                                                                                                                                                                                                                          | oauth.ts                                                                                                |
| `apps/api/src/db/core-schema.ts` (182)                 | user, session, account, verification, **user_settings (yepapiKeyEnc — AES-GCM шифрованный ключ YepAPI; monthlyBudgetUsd)**, api_keys (hash), usage_log (costUsd, ms), oauth_clients/codes/tokens                                                                                                                                                                                          | :84-95 userSettings; :113-133 usageLog                                                                  |
| `apps/api/src/db/data-schema.ts` (290)                 | api_cache (expiresAt), projects, creators, leads, lead_searches(+places), monitors, monitor_runs, **mentions** (uniqueIndex (monitorId,url); intent/sentiment/signals[]/aiNote/relevant/status new-read-replied-ignored)                                                                                                                                                                  | :257-284 mentions                                                                                       |
| `apps/api/src/services/public-tools.ts` (160)          | Бесплатные тулы на сайте под служебным аккаунтом `public-tools` (свой ключ сайта): PUBLIC_TOOLS_MONTHLY_USD=30, DAILY_USD=2, PER_DAY=5/посетителя; выключены без PUBLIC_TOOLS_YEPAPI_KEY                                                                                                                                                                                                  | :19-24                                                                                                  |
| `packages/yepapi/src/pricing.ts` (~200)                | **Полная таблица цен** всех endpoint'ов YepAPI: `/v1/serp/google` perPage $0.01/10 (maxDepth 100); `/v1/maps/search` $0.07; `/v1/maps/reviews` volume $0.015/100 (min $0.01) с пометкой о неясности прайса; `/v1/scrape` $0.01, `/v1/scrape/js` $0.02; `/v1/email/domain-search` $0.30/100 писем (min $0.03); `/v1/ai/chat` tokens (min $0.01); расчёт CostEstimate min/max/exact/formula | :38-44 SERP; :88-96 maps/email; типы правил :5-29                                                       |
| `packages/shared/src/models.json`                      | Каталог ~120 AI-моделей с ценами за 1M токенов; **SCORING_MODEL = "google/gemini-2.5-flash"** ($0.22 input / $0.89 output за 1M — минимальная цена батча $0.01)                                                                                                                                                                                                                           | index.ts:29                                                                                             |
| `packages/shared/src/rules.ts` (151)                   | Универсальный filter-движок: RuleGroup {match: all/any, rules[]}, 13 операторов, вложенность ≤3, ≤30 правил; одинаковая логика в UI и API                                                                                                                                                                                                                                                 | :30-44                                                                                                  |
| `plugins/openreach/skills/*/SKILL.md`                  | 5 Claude-skills; каждый начинается «Money rules»: `dry_run` перед платным вызовом, `max_cost_usd` по согласованию с юзером, «**Never post for the user. Draft replies; the user posts them, disclosing who they are**»                                                                                                                                                                    | find-customers/SKILL.md :10-18                                                                          |

### 2.3 Тесты **[Код: apps/api/test/, vitest, PGlite]**

79 тест-кейсов в 8 файлах: auth-and-account (14), projects-and-lookups (19), communities (16), oauth (10), mcp (8), crypto (5), budget (4), public-tools (3). Реальные миграции на in-memory Postgres (PGlite), fake-yepapi как stand-in провайдера, без сети и ключей. budget.test.ts: отказ при исчерпании лимита; in-flight-подсчёт (одновременные вызовы не проходят все вместе); «платит один раз» при дубликате; остановка фонового lead search на лимите.

---

## Deliverable 3. Verified Feature Matrix

**Легенда:** ✅ проверено в коде · 📝 только заявлено в доках · ❌ отсутствует

| Возможность                                                                 | Статус                               | Доказательство                                                                       |
| --------------------------------------------------------------------------- | ------------------------------------ | ------------------------------------------------------------------------------------ |
| Conversation discovery (треды/вопросы по problem-запросам)                  | ✅                                   | find_conversations, lookups.ts:254-277                                               |
| Google Search integration (через YepAPI SERP)                               | ✅                                   | mention-search.ts:189-204; pricing.ts serpPages                                      |
| Google `site:` + `after:` + ретраи при dropped operator                     | ✅                                   | planSearches :77-91; honoured :68-72; SERP_ATTEMPTS=3                                |
| Reddit API integration (application-only OAuth)                             | ✅ код / ⚠️ legal                    | community.ts:185-216; см. Deliverable 4                                              |
| Source registry (69 источников, 10 групп)                                   | ✅                                   | sources.ts:71-139 (подсчитано: ровно 69)                                             |
| Intent scoring 0-100 (эвристика)                                            | ✅                                   | conversations.ts:63-92                                                               |
| AI relevance classification (relevant/intent/sentiment/note)                | ✅                                   | aiScore, mention-search.ts:252-301; gemini-2.5-flash                                 |
| Dedup (canonicalUrl: utm-срез, reddit-домены, twitter→x)                    | ✅                                   | canonicalUrl :100-116                                                                |
| Bots-фильтр (dependabot и т.п.)                                             | ✅                                   | BOTS regex :219                                                                      |
| Мониторы (brand/topic) + расписания                                         | ✅                                   | services/monitors.ts; scheduler.ts                                                   |
| Фоновые lead searches (grid по городу)                                      | ✅                                   | services/lead-search.ts:44-48                                                        |
| Saved leads/creators + pipeline (new→to_contact→contacted→replied→won/lost) | ✅                                   | shared/index.ts PIPELINE; data-schema leads/creators                                 |
| CSV export                                                                  | 📝                                   | заявлен в README, фронтенд-фича (apps/app)                                           |
| 38 MCP-инструментов                                                         | ✅                                   | 29 статичных + 9 lookups (подсчитано)                                                |
| `dry_run` + `max_cost_usd` на каждом платном инструменте                    | ✅                                   | server.ts:21-25, 177-199                                                             |
| Monthly budget (enforced, in-flight-safe)                                   | ✅                                   | yep.ts:126-223; budget.test.ts                                                       |
| Кэш lookups (повтор бесплатно до TTL)                                       | ✅                                   | api_cache; TTL в lookups.ts                                                          |
| Timeline/аудит трат                                                         | ✅                                   | usage_log (costUsd, ms, endpoint)                                                    |
| Шифрование ключа YepAPI AES-256-GCM                                         | ✅                                   | crypto.ts:8-14; core-schema.ts:88                                                    |
| API-ключи SHA-256, показ один раз                                           | ✅                                   | crypto.ts:26-33                                                                      |
| OAuth 2.1 для MCP (PKCE, DCR)                                               | ✅                                   | services/oauth.ts:339 стр.                                                           |
| **Не пишет/не постит/не DMит от имени юзера**                               | ✅                                   | нет ни одного эндпоинта отправки сообщений во всём API; MCP instructions :86; skills |
| «69 communities» в README                                                   | ✅                                   | ровно 69 в SOURCES                                                                   |
| Веб-эксплорер/таймлайн                                                      | ❌ (нет — это MegaMemory, не путать) | —                                                                                    |
| Автоматический outreach / авто-реплаи                                       | ❌                                   | отсутствует по дизайну                                                               |
| Скрейпинг соцсетей в обход блокировок                                       | ❌                                   | доктрина sources.ts:5-9; X/LinkedIn/Facebook — только через Google SERP              |
| Семантический векторный поиск                                               | ❌                                   | только keyword+regex+AI-батчи                                                        |
| Multi-язычные intent-эвристики                                              | ❌                                   | ASKING/FRUSTRATED — только англ. regex                                               |

**Реестр 9 lookups (цены [Код: pricing.ts + lookups.ts]):**

| Lookup                                            | Цена                                     | TTL кэша |
| ------------------------------------------------- | ---------------------------------------- | -------- |
| find_creators (YT/TikTok/IG)                      | $0.02-0.03/стр.                          | 1 день   |
| analyse_creator / analyse_creators (≤25)          | $0.02-0.03 каждый                        | 1 день   |
| similar_creators (IG lookalikes)                  | $0.01                                    | 7 дней   |
| find_leads (Google Maps)                          | $0.07/стр. ≤20 мест                      | 7 дней   |
| lead_emails (website homepage scrape / directory) | $0.01 / $0.03                            | 30 дней  |
| brand_mentions                                    | serpUsd по источникам                    | 6 ч      |
| **find_conversations**                            | serpUsd + AI от $0.01/25                 | 12 ч     |
| find_subreddits                                   | ~$0.06/topic (3 формулировки × depth 20) | 7 дней   |

---

## Deliverable 4. Security & Platform-Compliance Assessment

### 4.1 Лицензия и использование

- **MIT** [Код: LICENSE] — коммерческое использование, модификация, self-hosting разрешены без ограничений. Hosted openreach.gg сегодня бесплатен и «unlimited», но проект честно предупреждает: лимиты могут появиться (pricing.ts FAQ) [Док].

### 4.2 Compliance источников данных — центральный вопрос для affiliate lead gen

| Канал                                       | Юридический статус                                                                                                                                                                                                                                                                  | Следствие для сценария                                                                                                                                                                                              |
| ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Google SERP через YepAPI**                | YepAPI — лицензированный SERP-провайдер; оплата за вызов; условия YepAPI покрывают выдачу Google-результатов третьей стороной (проверено: yepapi.com — «real-time SERPs», pay-per-call)                                                                                             | **Legal-safe основной канал.** Рекомендуется единственным для Reddit-контента                                                                                                                                       |
| **Reddit Data API (free tier)**             | Free tier: 100 QPM (OAuth), но **коммерческое использование запрещено**; «brand monitoring, lead generation, competitor tracking — всё это триггеры commercial-тира» ($0.24/1K calls, контракт с ручным одобрением 2-4 недели) [Внешн.: Reddit Data API Wiki; socialcrawl.dev 2026] | **НЕ подключать REDDIT_CLIENT_ID/SECRET** для коммерческого сценария. OpenReach корректно работает без них: Reddit идёт через Google SERP [Код: sources.ts — api: reddit опционален; community.ts:228 apiAvailable] |
| HN Algolia / GitHub Search / Stack Exchange | Официальные публичные API; UA-идентификация, 429 не обходится [Код: community.ts:5-9]                                                                                                                                                                                               | Safe; для GitHub ToS поиск issues — публичная фича                                                                                                                                                                  |
| X, LinkedIn, Facebook, Quora (через SERP)   | Данные из индекса Google (публичные страницы), не со стен платформ; доктрина «never scrapes a site that refuses it» [Код: sources.ts:5-9]                                                                                                                                           | Серая зона при массовой выборке, приемлемая при точечном поиске публичных тредов; публичность контента = пользователь сам опубликовал                                                                               |
| `/v1/scrape` ( homepage для email)          | YepAPI scrape: $0.01; чтение публичной homepage бизнеса                                                                                                                                                                                                                             | Safe для B2B; **не используется в нашем сценарии** (см. 4.4)                                                                                                                                                        |

**GDPR/privacy для education lead gen:** OpenReach оперирует **публичным контентом** (треды, посты) и не строит профилей: в `mentions` хранятся url/title/snippet/author-ник — не персональные атрибуты [Код: data-schema.ts:257-284]. Для российского/израильского оператора (148-ФЗ / израильский закон 5774) поиск публичных высказываний о желании учиться — законен; **риск создают лишь дальнейшие действия оператора** (контакт по email/DM), которые вне OpenReach. Рекомендация: в своём процессе вести контакт только через публичный ответ в треде или платформенную механику (соцсети/форумы), не собирать телефоны/адреса.

### 4.3 Безопасность реализации (сильные стороны)

- Ключи: AES-256-GCM at rest, никогда не возвращаются API [Код: crypto.ts, core-schema]; API-ключи — только SHA-256.
- Budget: серверный enforcement с in-flight-учётом — агент физически не может потратить больше лимита даже параллельными вызовами [Код: yep.ts:160-183 + тесты].
- Платные вызовы не ретраятся после серверных ошибок (могли уже списаться) [Док: README security; подтверждается retryLimit: 0 в queue и логикой runSearches — SERP-ретраи идут на новые формулировки, не на тот же запрос].
- В Docker всё слушает только 127.0.0.1 (API_BIND/APP_BIND default) [Код: compose]; наружу — только Caddy-профиль.
- MCP stateless: один server/transport на запрос, ресурсы закрываются [Код: server.ts:383-397].
- Rate-limits sign-in [Док].

**Замечания:** (а) apps/web содержит маркетинговые лендинги/SEO-глоссарий — для solo-оператора это лишний контейнер; (б) URL-инъекции в `rest()` нет — все пути внутренние с zod-валидацией; (в) `MAX_RESULT_CHARS 120_000` защищает контекст агента.

### 4.4 Automated outreach: полное отсутствие write-операций наружу

**Write-capable операции всего стека** (полный аудит маршрутов [Код]): create/update project, save/update creators/leads, start/cancel lead search, create/update/run monitor, set_mention_status (read/replied/ignored — это лишь внутренние статусы!), resolve OAuth. **Ни один эндпоинт не отправляет email, пост, DM или комментарий на внешнюю платформу.** Фраза README «Finds, never spams» подтверждена кодом. Отключать нечего — наружных write-операций нет; внутренние записи (статусы, заметки) безвредны. Для максимальной стерильности можно не выдавать агенту `create_monitor` (единственный «активный» инструмент с расписанием) — но монитор лишь читает.

**Чувствительные атрибуты:** классификатор не должен (и не будет — см. Deliverable 7-9) выводить возраст/доход/здоровье; ищем только эксплицитные высказывания «хочу учить английский» — это высказывание о намерении, не атрибут личности.

---

## Deliverable 5. Cost Model: 100 / 500 / 1 000 результатов в месяц

**Исходные данные [Код]:** conversation-набор по умолчанию = **14 источников** (conversations:true в sources.ts): из них 3 с бесплатными API (hackernews, github, stackoverflow), 11 через Google SERP ($0.01/10 результатов): reddit, quora, x, linkedin, facebook, devto, indiehackers, lemmy, spiceworks, producthunt, stackexchange. Формулировок на problem: 3 (по умолчанию). depth=10. AI-батч = 25 результатов ≥ $0.01 (gemini-2.5-flash: $0.22/1M input — типичный батч ~10k токенов ≈ $0.01 minimum).

**Формула одного запуска find_conversations:** `SERP_поиски = 11 источников × 3 формулировки × problems`; `$0.01 × SERP_поиски` (worst case ×3 при dropped `site:` — все ретраи).

| Параметр                                  | 1 problem      | 2 problems     | 3 problems (max) |
| ----------------------------------------- | -------------- | -------------- | ---------------- |
| SERP-поисков                              | 33             | 66             | 99               |
| Цена SERP (мин.)                          | $0.33          | $0.66          | $0.99            |
| Worst case (все ретраи)                   | $0.99          | $1.98          | $2.97            |
| AI scoring (~30 рез./problem → 1-2 батча) | от $0.01-0.02  | от $0.03       | от $0.04         |
| **Итого за запуск**                       | **$0.34-1.01** | **$0.69-2.01** | **$1.03-3.01**   |

**Выход на запуск (оценка, не бенчмарк):** ≤330 сырых URL → после фильтра belongsTo + onTopic + дедупа реалистично ~30-80 уникальных тредов (yield ~25% от сырой выдачи — зависит от ниши; в education-нише треды «ищу репетитора» хорошо индексируются). Принимаем **~50 валидных результатов/запуск** при 1-2 problems → для целей ниже нужно 2/10/20 запусков; берём консервативно 2/6/12 запусков с 3 problems.

### Сводная месячная модель

| Цель                  | Запусков/мес     | Google SERP | AI scoring | **Итого данные/мес** | Worst case | Рекоменд. monthlyBudgetUsd |
| --------------------- | ---------------- | ----------- | ---------- | -------------------- | ---------- | -------------------------- |
| **100 результатов**   | 2 (×3 problems)  | $1.98       | от $0.08   | **от $2.06**         | $6.02      | **$5**                     |
| **500 результатов**   | 6 (×3 problems)  | $5.94       | от $0.24   | **от $6.18**         | $17.82     | **$15**                    |
| **1 000 результатов** | 12 (×3 problems) | $11.88      | от $0.48   | **от $12.36**        | $35.64     | **$30**                    |

Попутные траты: `find_subreddits` для карты сообществ — $0.06/topic (5-10 topics разово = $0.30-0.60). Монитор topic weekly (4.35 запуска/мес): от $0.33×4.35 ≈ **$1.44/мес** (без AI) за 1 problem — это самый дешёвый режим постоянного присутствия.

**Экономия:** кэш (TTL 12 ч на find_conversations) — повторные идентичные запросы бесплатны; $5 стартовых кредитов YepAPI покрывают ~4 запуска × 3 problems. Бюджет enforced сервером (yep.ts:181) + `dry_run` перед каждым платным вызовом + `max_cost_usd` — тройная защита. Все цифры — расчёт по формулам кода; реальный yield подтверждается первыми 2-3 запусками за $1.

---

## Deliverable 6-8. Техническая совместимость (Windows 10, Node 24.20.0, AMD E-350, 11.6 GB RAM)

### 6.1 Node 26 — абсолютное ли требование? **Нет, но с оговоркой [Код+Анализ]**

- `package.json` root: `"engines": {"node": ">=26"}` [Код]; Docker-образ — node:26 [Код: Dockerfile].
- **Анализ реальных фич:** единственная Node-специфичная конструкция — `import … with { type: "json" }` (packages/shared/src/index.ts:1) — import attributes доступны с Node 20.10/22+. `AbortSignal.timeout` — Node 17.3+. Код API (Fastify, pg, drizzle, zod) не использует Node 26-only API. `@types/node ^26` — лишь типы.
- TypeScript `^7.0.2` в api-пакете и Next.js 16.4.3 — работают на Node 24 (Next 16 требует Node ≥ 20.9 [проверить на практике]; tsx не зависит от версии Node в этом диапазоне).
- **Вывод:** `engines` — это заявленная среда автора, а не жёсткий барьер: pnpm по умолчанию не блокирует install по engines (только предупреждение; strict freeze не включён в скриптах). **Самый безопасный путь — не проверять совместимость вручную, а использовать Docker** (образ node:26 внутри), где engines гарантируются. Для нативного запуска без Docker: заменить `">=26"` на `">=24"` и прогнать `pnpm typecheck && pnpm test` (тесты на PGlite не требуют Postgres). Вероятность прохождения высокая, но **не гарантирована** — это моя оценка, не проверенный факт [Реком].

### 6.2 Docker Desktop необходим? Сколько памяти ест стек?

**Необходим** [Код: README «You need Docker… On Windows that's Docker Desktop with at least 4 GB of memory»]:
compose-стек = 4 контейнера: postgres:17 + api (worker внутри) + app (Next) + web (Next). Опционально 5-й (Caddy) — не нужен локально.

**Память (оценка по компонентам [Реком], не замер):**

| Компонент                                   | Типичное потребление                                      |
| ------------------------------------------- | --------------------------------------------------------- |
| Docker Desktop (WSL2 VM) сам                | 1.0-1.5 GB                                                |
| postgres:17                                 | 100-200 MB                                                |
| api (Fastify + worker + node_modules-объём) | 250-400 MB                                                |
| app (next start, production)                | 150-250 MB                                                |
| web (next start)                            | 150-250 MB                                                |
| **Итого стек**                              | **~1.8-2.7 GB сверх VM; вместе с Docker Desktop ~3-4 GB** |

**11.6 GB RAM достаточно** даже с браузером и OpenCode Desktop. README-минимум «4 GB for Docker» — согласуется.

### 6.3 AMD E-350 dual-core — главный ограничитель

E-350 (2011 г., 2×1.6 GHz, нет SSE4.2-акцелерации) — слаб даже для Docker Desktop:

- **Build-фаза (`docker compose up --build`)**: pnpm install ~1 400 пакетов + next build двух Next-приложений — **30-90 минут** на E-350 [Реком: экстраполяция]. Однократно, но болезненно.
- **Runtime**: стек не compute-heavy (SERP-вызовы ждут сеть), dual-core хватит для 1 оператора; но `next build` при каждом изменении `NEXT_PUBLIC_*`-переменных [Код: Dockerfile ARG] — избегать.
- SSD обязателен (HDD сделает WSL2 мучением).

### 6.4 Hosted vs self-host vs lightweight — рекомендация

| Вариант                                         | RAM на машине | Плюсы                                                                                    | Минусы                                                                                                               | Вердикт                                 |
| ----------------------------------------------- | ------------- | ---------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| **Hosted openreach.gg**                         | 0             | Нулевая установка; свой ключ YepAPI; бюджет и dry_run те же                              | Бесплатен «сегодня», лимиты возможны позже [Док]; данные leads/monitors — на их сервере; свой fork нельзя подключить | **Старт здесь: день-0**                 |
| **Docker self-host полный**                     | ~3-4 GB       | Полный контроль, MIT, свой код, локальные данные                                         | Build на E-350; 4 контейнера                                                                                         | Когда появятся кастомные education-фичи |
| **Lightweight self-host (только api+postgres)** | ~0.7-1 GB     | Compose-профиль: поднять `postgres` + `api`, apps/web не нужны (MCP-агенту UI не нужен!) | UI дашборда недоступен (всё через MCP/агента)                                                                        | **Оптимум для E-350** [Реком]           |
| **Native Node 24** (без Docker)                 | ~0.5 GB       | Минимум оверхеда                                                                         | Node>=26 engines; Postgres 15+ ставить на Windows вручную                                                            | Не рекомендую первым шагом              |

**Итог:** Stage 0 — hosted openreach.gg + MCP в OpenCode Desktop (проверка ниши за $2-5). Stage 2+ — lightweight self-host `postgres + api` (compose-файл с двумя сервисами, образ тот же), полные 4 контейнера — только если понадобится дашборд.

---

## Deliverable 6. Features to reuse without modification

1. **Budget-контроль** (yep.ts in-flight FOR UPDATE + monthlyBudgetUsd + dry_run + max_cost_usd) — эталонный для любого agent-driven spending.
2. **MCP-слой целиком** (38 инструментов, stateless /mcp, OAuth+PKCE или oreach_-ключ): подключение OpenCode Desktop к `{API_URL}/mcp` с `Authorization: Bearer oreach_…` [Код: server.ts:396-402; README «Any other MCP client»].
3. **planSearches + runSearches** — планирование цены до исполнения, ретраи-формулировки при dropped `site:`, mapLimit-4.
4. **Дедуп canonicalUrl** (utm-срез, доменные алиасы reddit/twitter→x).
5. **Реестр источников sources.ts** — 69 источников с domains/site/word; belongsTo-постфильтрация.
6. **aiScore-паттерн** (батчи 25, JSON-вердикт, отказоустойчивость: упавший батч → эвристики) и SCORING_MODEL gemini-2.5-flash.
7. **Мониторы + scheduler-claim** (атомарный UPDATE…RETURNING, heartbeat, cleanup зомби) — для weekly-монитора «ищу уроки английского».
8. **Skills-модель plugins/openreach** — «Money rules» в каждом skill.
9. **rules.ts** filter-движок (all/any-группы, 13 операторов) для фильтрации выдачи по языку/сообществу.
10. **usage_log + API Logs** — прозрачные траты.

## Deliverable 7. Features requiring adaptation (для education-сценария)

1. **INTENT_TEMPLATES + ASKING/FRUSTRATED regex** (conversations.ts) — англоязычные. Нужны трёхъязычные наборы (см. Deliverable 9): «ищу репетитора», «מורה לאנגלית», «English tutor recommendations».
2. **onTopic STOPWORDS** (mention-search.ts:222) — англоязычные стоп-слова; для русских запросов «уроки английского» почти все слова значимые — порог «≥50% слов» надо калибровать по языку.
3. **find_conversations input.problems** — ограничен 3; для 6 ниш LearnEnglish (business/IELTS/conversational/kids/beginner/intermediate) — гонять батчами по 3, или расширить max в своём fork.
4. **Дефолтный conversation-набор** (14 источников) — education-аудитория живёт в reddit (r/EnglishLearning, r/languagelearning), quora, facebook-группах, но также в **отсутствующих** источниках: italki-сообщество, vk-группы, telegram — их в реестре нет; добавить vk.com/telegram как SERP-источники в fork (простая запись в SOURCES).
5. **parseResultMeta** — парсит «50+ comments · 6 months ago» — работает и для ру-сниппетов Google (формат единый), но дату «6 месяцев назад» не парсит (только англ. «months ago») — мелочь, добавить ру-вариант.
6. **AI-prompt aiScore** — англоязычный таск «is a potential customer asking for help»; переписать под education-intent с категориями и явным запретом вывода чувствительных атрибутов (см. 9.2).
7. **PIPELINE-статусы** (won/lost) — для referral-модели переименовать в enrolled/declined в UI-словаре (мелочь).

## Deliverable 8. Features to disable / remove

| Что                                                 | Почему                                                                                          | Как                                                                                                                         |
| --------------------------------------------------- | ----------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| **REDDIT_CLIENT_ID/SECRET**                         | Free tier Reddit API запрещает commercial use [Внешн.]                                          | Просто не задавать; Reddit автоматически идёт через Google SERP [Код: apiAvailable]                                         |
| **apps/web** (сайт openreach.gg)                    | Маркетинг автора; solo-оператору не нужен; −250 MB RAM                                          | Не запускать сервис (легально: compose-сервисы независимы)                                                                  |
| **public-tools**                                    | Бесплатные тулы для посетителей сайта — не нужен                                                | Не задавать PUBLIC_TOOLS_YEPAPI_KEY [Код: выключен по умолчанию]                                                            |
| **find_creators/analyse/similar** (influencer-блок) | Не нужен для lead-gen учеников; экономит confusing-инструменты агенту                           | В своём fork не экспортировать в MCP (lookups[] фильтруется по `feature`) или просто не вызывать; для hosted — игнорировать |
| **lead_emails (directory-метод)**                   | Email-справочник людей по домену — ближе к cold-email культуре; наш сценарий — публичные ответы | Не использовать метод directory; website-метод тоже не нужен (B2C-ученики не имеют сайтов)                                  |
| **find_leads (Maps) целиком**                       | Это B2B-места, не искатели уроков                                                               | Не вызывать                                                                                                                 |
| **caddy/https-профиль**                             | Локальный запуск                                                                                | Не включать profile                                                                                                         |

**Безопасность удаления:** все write-операции внутренние (см. 4.4) — удаление influencer/leads-блоков не ломает monitors/conversations; lookups независимы (реестр массив) [Код: lookups.ts].

---

## Deliverable 9. Proposed TypeScript Architecture (education extension)

### 9.1 LearnEnglish.life / See Guru конфигурация

```ts
// packages/shared/src/education.ts (новый файл в fork, ~120 строк)
export const EDUCATION_NICHES = [
  {
    id: 'general',
    ru: 'английский язык',
    en: 'english lessons',
    he: 'שיעורי אנגלית',
  },
  {
    id: 'business',
    ru: 'деловой английский',
    en: 'business english',
    he: 'אנגלית עסקית',
  },
  {
    id: 'exam',
    ru: 'подготовка к ielts',
    en: 'ielts preparation',
    he: 'הכנה לאיילטס',
  },
  {
    id: 'conversational',
    ru: 'разговорный английский',
    en: 'conversational english',
    he: 'אנגלית מדוברת',
  },
  {
    id: 'kids',
    ru: 'английский для детей',
    en: 'english for kids',
    he: 'אנגלית לילדים',
  },
  {
    id: 'beginner',
    ru: 'английский для начинающих',
    en: 'english for beginners',
    he: 'אנגלית למתחילים',
  },
] as const;

// problem-фразы для find_conversations (перевод шаблонов intentQueries):
// RU: "ищу репетитора {q}", "посоветуйте {q}", "где учить {q}", "нужен преподаватель {q}"
// EN: "looking for {q} tutor", "{q} teacher recommendations", "best online {q}", "how to improve {q}"
// HE: "מחפש מורה {q}", "ממליצים על {q}", "איפה לומדים {q}"
export const EDU_INTENT_TEMPLATES: Record<'ru' | 'en' | 'he', string[]> = {
  ru: [
    '{q}',
    'ищу репетитора {q}',
    'посоветуйте {q}',
    'где учить {q}',
    'нужен преподаватель {q}',
    'хочу выучить {q}',
  ],
  en: [
    '{q}',
    'best {q}',
    'looking for {q}',
    '{q} recommendations',
    'need a tutor for {q}',
    'how to learn {q}',
  ],
  he: [
    '{q}',
    'מחפש מורה {q}',
    'ממליצים על {q}',
    'איפה לומדים {q}',
    'רוצה ללמוד {q}',
  ],
};

export const EDU_SOURCES = [
  // подмножество SOURCES + новые SERP-источники fork'а
  'reddit',
  'quora',
  'facebook',
  'x',
  'linkedin',
  'lemmy',
  'vk-groups', // новый s("vk-groups", …, ["vk.com"]) в SOURCES fork'а
];
```

### 9.2 Education-intent классификатор (эксплицит vs случайное упоминание)

Архитектурно — **два каскада**, оба уже поддержаны кодом OpenReach (эвристика → AI), расширяем только контент:

```ts
// packages/shared/src/education-intent.ts (~150 строк)
// Каскад 1: эвристика (дешёво, 0$, дополняет intentOf())
export const EXPLICIT_REQUEST_RU =
  /\b(ищу|нужен|нужна|посоветуйте|порекомендуйте|подскажите|хочу (выучить|научиться|заниматься)|записаться|сколько стоят|уроки?|репетитор|курс|занятия)\b/i;
export const EXPLICIT_REQUEST_EN =
  /\b(looking for|need|seeking|recommend|suggest|want to (learn|improve|practice)|sign up|how much (is|are)|tutor|lessons?|course|classes|teacher)\b/i;
export const EXPLICIT_REQUEST_HE =
  /\b(מחפש|צריך|צריכה|ממליצים|מליצים|רוצה ללמוד|רוצה לשפר|כמה עולה|מורה|שיעורים|קורס)\b/i;

export const CASUAL_MENTION =
  /\b(study|learning|teaching|изучаю|учу|учусь|לומד|learn(ed|ing)?)\b/i; // без запроса помощи

export type EduIntent =
  | {
      kind: 'explicit_request';
      niche: string;
      lang: 'ru' | 'en' | 'he';
      urgency: 'now' | 'soon' | 'exploring';
      score: number;
    }
  | { kind: 'casual_mention'; score: number } // ← отбрасывается или архивируется
  | { kind: 'promo_teacher'; score: number }; // сам преподаватель предлагает услуги — тоже мимо

// Каскад 2: AI-пасс (переиспользует aiScore-механику, новый промпт)
const EDU_TASK = `Each item is a community post. The product: online English lessons
(LearnEnglish.life / See Guru, referral program). Classify the author:
- "explicit_request": they personally ask for lessons/tutor/courses/exam prep (not for someone
  else's business, not offering services). Set niche: general|business|exam|conversational|kids|
  beginner; level hints (beginner/intermediate) if stated; lang of the post.
- "casual_mention": English is mentioned but no request for help (opinions, articles, memes).
- "promo_teacher": the author OFFERS teaching (a competitor/teacher).
Return {"items":[{"i":n,"kind":"explicit_request|casual_mention|promo_teacher",
  "niche":"…","level":"…","lang":"ru|en|he","intent":0-100,"note":"<15 words"}]}.
Do NOT infer or output any personal attributes (age, gender, income, health, origin).`;
// intent 0-100: «ищу на этой неделе» ≈ 90; «думаю после нового года» ≈ 40
```

**Ключевые решения:** (а) tri-классификация вместо бинарной — отсекает преподавателей-конкурентов (главный шум в этой нише) и болтовню; (б) niche-теги сразу в вердикте — маршрутизация лидов по 6 услугам See Guru; (в) жёстный негативный промпт-запрет на атрибуты — выполнение ТЗ «do not infer sensitive personal attributes»; (г) эвристика остаётся first-pass (бесплатно), AI — подтверждение (дешевле, чем фильтровать всё AI-ем).

### 9.3 Интеграция в существующую архитектуру (минимальный diff)

| Новый файл                        | Куда                             | Что                                                                          |
| --------------------------------- | -------------------------------- | ---------------------------------------------------------------------------- |
| `education.ts`                    | packages/shared                  | ниши, шаблоны, источники (9.1)                                               |
| `education-intent.ts`             | packages/shared                  | regex + типы (9.2) — используется в `scoreMentions` до `intentOf()`          |
| `edu-score.ts`                    | apps/api/src/lib                 | обёртка над aiScore с EDU_TASK (переиспользует батчи 25 и mapLimit 3)        |
| `EDU_TASK` prompt                 | apps/api/src/lib                 | заменяет task в aiScore при `mode: "topic"` + `education: true` flag в input |
| `s("vk-groups"…)`, `s("italki"…)` | packages/shared/sources.ts       | 2-3 новых SERP-источника (строки-декларации)                                 |
| lookup `find_students`            | apps/api/src/services/lookups.ts | копия find_conversations с problems→niches, aiScoring→обязательный EDU-пасс  |

Ни одна строка существующей логики поиска/бюджета/MCP не меняется: расширение — декларативные данные + один новый lookup + один новый prompt. Это осознанный дизайн-выбор: OpenReach уже предоставляет «road, car и счётчик бензина» — мы меняем только «маршрут и навигатор».

---

## Deliverable 10. Staged Implementation Roadmap

| Stage                                     | Что                                                                                                                                                                                                                                                                            | Где                      | Траты           | Критерий выхода                                                                             |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------ | --------------- | ------------------------------------------------------------------------------------------- |
| **0. Проверка ниши (hosted)** — день 0    | Аккаунт openreach.gg + ключ YepAPI ($5 кредита); MCP-коннектор в OpenCode Desktop (`https://api.openreach.gg/mcp`, oreach_-ключ); 2-3 ручных `find_conversations` c problems «online english tutor», «ielts preparation», «english lessons for kids», aiScoring: on, days: 180 | 0 кода, 0 инфраструктуры | $1-3 данных     | ≥30 explicit-запросов найдено; решаем, стоит ли автоматизировать                            |
| **1. Продакшн-поиск без кода** — неделя 1 | Skills-контракт для агента (свой CLAUDE/AGENTS-файл): weekly `find_conversations` батчами по 6 ниш × 3 problems; `find_subreddits` ($0.30-0.60) — карта r/EnglishLearning и др.; ручной triage результатов: ответить в треде публично с раскрытием аффилиации                  | hosted                   | $2-5/мес        | 100 лидов/мес; первые referral-переходы по UTM-ссылке LearnEnglish.life                     |
| **2. Lightweight self-host** — недели 2-3 | Windows: Docker Desktop; форк: убрать apps/web и influencer/leads-lookups из MCP-экспорта, добавить education.ts + education-intent.ts + EDU_TASK (9.1-9.3); compose-профиль только postgres+api; monthlyBudgetUsd=$15                                                         | локально, ~1 GB          | $2-6/мес данные | EDU-классификатор: ≥90% триажа корректен на выборке 50 тредов                               |
| **3. Мониторинг-контур** — неделя 4       | `create_monitor kind:topic` × ключевые phrases ниш, schedule weekly (≈$1.44/мес/проблема, см. D5); `set_mention_status` workflow: new→read→replied; раз в 2 недели — find_subreddits-обновление карты сообществ                                                                | локально                 | +$5-10/мес      | устойчивый поток ≥500 «явных» лидов/мес без роста шума                                      |
| **4. Масштаб (опционально)** — месяц 2+   | Добавление vk.com/telegram-источников; tri-язычные запросы полным набором; при 1000/мес — пересмотр бюджета до $30; экспорт CSV → CRM-лист оператора                                                                                                                           | локально                 | ≤$12-36/мес     | referral-конверсия ≥1 платящего ученика с каждых N лидов (метрика оператора, вне OpenReach) |

**Этика на каждом этапе [Реком]:** отвечать только в публичных тредах (не DM-спам), раскрывать аффилиацию с LearnEnglish.life в каждом ответе, не хранить персональные атрибуты (только url+текст высказывания+статус), соблюдать правила каждого сообщества о self-promotion. OpenReach даёт техническую рамку, этику задаёт оператор.

---

## Финальное резюме (verified facts vs docs vs рекомендации)

- **[Код]** OpenReach — зрелый для v0.1.0 well-engineered продукт: 79 тестов, бюджет-инфорсмент с in-flight-учётом, 38 MCP-инструментов с dry_run/max_cost_usd, официальные API без скрейпинга-в обход, полный отказ от outreach-операций.
- **[Код+Сайт]** Цены: Google SERP $0.01/10, Maps $0.07, scrape $0.01, AI от $0.01/батч-25 — pricing.ts совпадает с сайтом YepAPI пункт в пункт.
- **[Внешн.] Единственный compliance-запрет:** Reddit Data API free tier не для коммерческого использования → Reddit только через Google SERP (OpenReach так и работает по умолчанию, ключи просто не задавать).
- **[Код]** Node>=26 — заявлено в engines, но код не использует Node 26-only фич; безопасный путь — Docker (образ node:26); 11.6 GB RAM достаточно; E-350 выдержит runtime, но build медленный → hosted-старт.
- **[Реком]** Стратегия: hosted (Stage 0-1) → lightweight fork с education-классификатором (Stage 2-3). Стоимость данных: от $2 (100 лидов) до $12-36 (1000 лидов) в месяц. Education-расширение — ~300 строк декларативного TS поверх неизменённого ядра.

**Источники внешних проверок:** yepapi.com/serp-api и /maps-api (цены, 2026-12); Reddit Data API Wiki (support.reddithelp.com) и обзор socialcrawl.dev/blog/reddit-data-api-2026 (commercial-условия, $0.24/1K, QPM 100).
