# Perplexity MCP and Search Connectors 2026-12-24

**Source email:** perplexity and Google components hack ;)  
**Date:** 2026-12-24T15:06:33Z  
**Source:** self-sent Gmail archive  
**Status:** historical research/design material; claims and implementation status are not independently verified by this import.

---

Похоже, ты вставил готовый обзор неофициальных способов работы с Perplexity
без платного API, но не дописал сам вопрос.
Если оценивать этот список с практической точки зрения, вот главный нюанс
по категориям:
 * Puppeteer / браузерная автоматизация (вроде Zerver) на практике часто
упирается в Cloudflare и капчи — в анонимном режиме работает нестабильно и
требует заметных ресурсов на headless-браузер.
 * Сессионные обёртки (Rust/Python/CLI по cookie/токену) дают удобный
интерфейс (вплоть до OpenAI-совместимого API), но при изменении вёрстки или
внутренних эндпоинтов Perplexity ломаются, а на платных аккаунтах реально
несут риск лимитов или бана.
 * Open-source аналоги не привязаны к аккаунту Perplexity и ToS, но
качество поиска и синтеза там почти целиком зависит от того, какой
поисковый бэкенд (SearXNG, DuckDuckGo, Tavily и т.д.) и LLM ты под них
подложишь.
Как дальше пойдём? Могу проверить, какие из этих репозиториев реально живые
и поддерживаются сейчас, разобрать один конкретный проект под твою задачу
(MCP для агента vs. API-прокси для кода) или подобрать более стабильную
альтернативу без риска блокировки.

Собрал прямые ссылки на репозитории из твоего списка и похожие активные
проекты на GitHub.
Из твоего списка
 * Perplexity MCP Zerver — wysh3/perplexity-mcp-zerver (TypeScript/Bun, 100
звёзд). Автоматизация браузера без API-ключа, локальная история чатов в
SQLite, парсинг контента по URL и GitHub-репозиториев, опциональный вход в
Pro-аккаунт (bun run login). Построен на базе
DaInfernalCoder/perplexity-researcher-mcp.
 * Perplexity Web API MCP (Rust) — mishamyrt/perplexity-web-api-mcp
(Rust/Tokio). Работает без API-ключа: в режиме без токенов доступны
perplexity_search и perplexity_ask, а с cookies
(__Secure-next-auth.session-token и next-auth.csrf-token) открываются
perplexity_research, perplexity_reason, вложение файлов и выбор моделей.
 * Perplexity Web MCP & CLI — devdotbo/perplexity-web-mcp (Python, 21
звезда). CLI (pwm), MCP-сервер и API-интерфейс под подписку Pro/Max: есть
Deep Research, Model Council, фокус по источникам (academic, social,
finance, all) и автонастройка под Claude Code, Cursor, Cline и др..
 * perplexity-webui-scraper — henrique-coder/perplexity-webui-scraper
(Python ≥3.11). Работает с внутренними веб-эндпоинтами Perplexity (не
парсит HTML), поддерживает диалоги, загрузку файлов, стриминг и компактные
сессионные токены wsk_.
 * Perplexity Selection Translator (Firefox) — исходников на GitHub не
нашлось, но само расширение есть в каталоге Mozilla: Traductor perplexity
(Firefox Add-ons).
Что не нашлось под точным названием: отдельные открытые GitHub-репозитории
именно для Ask my AI (браузерное расширение-сайдбар) и Researcher
(OpenPPLX) в индексе GitHub не обнаружились — вместо них ниже есть прямые
open-source аналоги.
Похожие и дополнительные репозитории
MCP-серверы и обёртки
 * quequiere/perplexity-web-mcp — лёгкий Node.js/Playwright MCP-сервер (npx
perplexity-web-mcp@latest). Запускает видимое (не-headless) окно браузера
для обхода Cloudflare Turnstile и сохраняет профиль после одного логина.
 * Microck/perplexity-webui-mcp — npm/stdio MCP-обёртка, которая через uvx
запускает сервер henrique-coder/perplexity-webui-scraper, с поддержкой
прокси и FlareSolverr против Cloudflare.
Python-клиенты и OpenAI-совместимые прокси
 * helallao/perplexity-ai — неофициальный Python-враппер (sync/async,
стриминг, загрузка файлов, веб-интерфейс и встроенный MCP-сервер
perplexity-mcp без API-ключа).
 * artp1ay/perplexity-openai-api — форк perplexity-webui-scraper на FastAPI
с Docker-деплоем и OpenAI-совместимым REST API (/v1/chat/completions), плюс
поддержка tool_calls и серверного web_fetch.
Open-source аналоги Perplexity и Model Council (без привязки к аккаунту
Perplexity)
 * sanky369/open-model-council — open-source версия Perplexity Model
Council (Next.js 16 + OpenRouter): несколько моделей параллельно пишут
ответы, критикуют друг друга, затем judge-модель собирает синтез с
консенсусом и расхождениями.
 * BunsDev/perplexica-search-engine-ai — Perplexica, open-source
AI-поисковик с поддержкой локальных LLM (Ollama) и облачных провайдеров
(OpenAI, Claude, Groq).
 * BlackTechX011/OpenWebResearcher — Python-скрипт для автоматизированного
веб-исследования с генерацией итогового отчёта в Markdown.
 * precious112/prism-ai-deep-research — open-source Deep Research агент
(LangGraph + Python + Next.js, запуск через Docker).
(Для справки: если вдруг понадобится официальный CLI от самой команды, он
лежит в perplexityai/perplexity-cli — но он требует PERPLEXITY_API_KEY.)
Если присматриваешь какой-то из них под конкретную задачу (например,
подключить к MCP-агенту или обернуть в свой API), скажи под какой стек —
помогу сравнить и выбрать лучший.

Если нужно именно *встроить или собрать свой компонент умного поиска* (с
инлайн-ссылками, цитатами и настройками глубины/ширины исследования), то
лучше смотреть на чистые open-source движки, а не на неофициальные скраперы
Perplexity. Вот лучшие репозитории на GitHub, разбитые по тому, что именно
из них удобно брать.
1. Референсы ядра с настройками глубины и ширины (depth / breadth)

   - *dzhng/deep-research* <https://github.com/dzhng/deep-research>
*(TypeScript
   / Node.js, ~20k звёзд)* — эталон минимализма (цель репозитория —
   уложиться в <500 строк кода). На вход подаются *breadth* (3–10, ширина)
   и *depth* (1–5, глубина), плюс уточняющие вопросы перед стартом; дальше
   крутится рекурсивный цикл: генерация SERP-запросов → извлечение выводов →
   новые направления → итоговый Markdown-отчёт со ссылками. Работает с
   Firecrawl и любой OpenAI-совместимой моделью.
   - *assafelovic/gpt-researcher*
   <https://github.com/assafelovic/gpt-researcher> *(Python + готовый
   MCP-сервер gptr-mcp)* — самый зрелый вариант с архитектурой
   planner/execution, древовидным Deep Research (*настраиваемые depth и
   breadth*), параллельной обработкой веток и локальными документами (PDF,
   CSV, XLSX, DOCX, MD и др.). В тесте DeepResearchGym (CMU) показал 78.01% по
   точности цитирования.
   - *langchain-ai/open_deep_research*
   <https://github.com/langchain-ai/open_deep_research> *(Python /
   LangGraph)* — гибкий конфигурируемый граф, где можно задать *разные
   модели на каждый этап* (summarization, research, compression, final
   report), подключить Tavily, нативный поиск OpenAI/Anthropic или
   произвольные MCP-серверы.

2. Готовые UI-компоненты и AI-поисковики с цитатами

   - *miurla/morphic* <https://github.com/miurla/morphic> *(Next.js /
   TypeScript / Vercel AI SDK, ~9.4k звёзд)* — готовый интерфейс в духе
   Perplexity с режимами *Quick* и *Adaptive*, переключением поисковиков (
   *SearXNG* уже в docker compose без ключей, плюс Tavily, Brave, Exa),
   динамическим списком LLM (включая Ollama), историей в PostgreSQL и шарингом
   отчётов по URL.
   - *zaidmukaddam/scira* <https://github.com/zaidmukaddam/scira> *(бывший
   MiniPerplx, Vercel AI SDK)* — минималистичный AI-поисковик со
   встроенными цитатами и ссылками.
   - *firecrawl/open-researcher*
   <https://github.com/firecrawl/open-researcher> *(Next.js 15 / TypeScript
   / Tailwind / Radix, 687 звёзд)* — хороший донор именно для UI: *отображение
   хода рассуждений в реальном времени*, *split-view* (чат рядом с
   результатами поиска) и автоматические кликабельные цитаты.

3. Продвинутые режимы, локальный запуск и мультиагенты

   - *LearningCircuit/local-deep-research*
   <https://github.com/LearningCircuit/local-deep-research> *(Python /
   LangGraph)* — готовые пресеты режимов (*Quick Summary*, *Detailed
   Research*, *Report Generation*, *Document Analysis*), 10+ источников
   (веб, arXiv, PubMed, свои файлы) и адаптивное переключение между
   поисковиками; может работать полностью локально и без телеметрии.
   - *stanford-oval/storm* <https://github.com/stanford-oval/storm> *(Python
   / DSPy, пакет knowledge-storm)* — модульный 4-этапный пайплайн (сбор →
   план → текст → полировка), который *симулирует диалог с нескольких
   экспертных ракурсов* перед написанием статьи со ссылками (и поддерживает
   свой корпус документов через VectorRM).
   - *bytedance/deer-flow* <https://github.com/bytedance/deer-flow> *(LangGraph
   / LangChain)* — тяжёлый SuperAgent-харнесс с песочницей, субагентами,
   памятью и скиллами (оригинальный фреймворк Deep Research остался в ветке
   1.x, а 2.0 — полная пересборка для длинных задач).

Как это обычно собирают в свой компонент
Задача Что взять за основу
Логика «быстрый поиск / глубокое исследование» (depth, breadth) Цикл из
dzhng/deep-research или граф gpt-researcher
UI с карточками источников, инлайн-цитатами и стримингом шагов morphic
(режимы Quick/Adaptive) + firecrawl/open-researcher (split-view)
Поисковый бэкенд без привязки к одному провайдеру SearXNG (self-hosted,
бесплатно) как дефолт + Tavily / Exa / Firecrawl по ключу

Если нужно, могу разобрать архитектуру и схему API/конфига для такого
компонента (входные параметры глубины, формат ответа с цитатами и стриминг
событий прогресса) под твой стек.

Важный момент сразу: *не строй новый компонент на Google Custom Search JSON
API* ([
googleapis.com/customsearch/v1](https://googleapis.com/customsearch/v1)).
Google закрыл его для новых клиентов и полностью отключает *1 января 2027
года*.

Официальный и самый чистый способ встроить Google Search в *SuperAgents OS*
— использовать *Grounding with Google Search* (инструмент google_search)
через Gemini API.
Как это работает в одном компоненте

Вместо цепочки «поисковый API → парсер страниц → LLM-суммаризатор» ты
делаешь запрос к Gemini с включённым инструментом google_search: модель
сама решает, какие запросы выполнить, читает результаты и возвращает ответ
с источниками.

Из ответа приходят три ключевых поля для твоего UI:

   - *Инлайн-цитаты* — в Interactions API это аннотации url_citation с
   start_index / end_index и URL (в generateContent —
   groundingMetadata.groundingChunks и groundingSupports). Из них легко
   рендерить кликабельные [1] прямо в тексте.
   - *Поисковые запросы* (google_search_call / webSearchQueries) — список
   запросов для отладки и прозрачности шагов в UI.
   - *Search Suggestions* (search_suggestions HTML-сниппет) — Google
   требует отображать эти подсказки рядом с grounded-ответами (по умолчанию
   без изменений, если не действуют исключения по тарифу).

Дополнительно google_search можно комбинировать с *URL Context* (поиск по
вебу + разбор конкретных переданных ссылок) и списком исключений
*excludeDomains* (до 2 000 доменов на запрос).
Как правильно встроить в архитектуру SuperAgents OS

Главное ограничение Gemini API: в одном generateContent-запросе *нельзя
смешивать google_search с обычным function calling и внешним RAG* (в одном
запросе допустимы только search-инструменты). Поэтому в OS лучше оформить
это как *изолированный сервис/инструмент поиска* (например, бэкенд для Topic
Research System / MCP-тула), который оркестратор вызывает отдельным шагом и
получает обратно структурированный объект { answer, citations, queries,
suggestionsHtml }.

Пример настроек такого компонента:

export type SearchDepth = 'quick' | 'standard' | 'deep';

export interface GoogleSearchConfig {
  depth: SearchDepth; // quick: 1 вызов; standard: 1 вызов +
thinking; deep: 2–3 итерации подзапросов
  maxIterations?: number; // ограничение шагов для защиты бюджета (в deep)
  model?: string; // например, актуальная Flash для quick
и старшая модель для deep
  excludeDomains?: string[]; // до 2 000 доменов
  contextUrls?: string[]; // доп. URL для инструмента URL Context
  showSuggestions?: boolean; // рендерить ли обязательные чипы
Google Search Suggestions
}

*Заметка про бюджет:* на моделях Gemini 3 и новее биллинг считает *каждый
уникальный непустой поисковый запрос*, который модель сделала во время
рассуждений (включая промежуточные, не попавшие в финальные цитаты).
Поэтому настройка depth + жёсткий лимит maxIterations в UI реально защищают
от лишних расходов.
Что поправить в текущем репо перед подключением

По прошлому аудиту egilyad/ai-os-new (ветка feat/component-registry-core)
есть три места, которые лучше закрыть сразу:

   1. *Обновить SDK:* в package.json сейчас стоит устаревший
   @google/generative-ai@^0.24.1 (EOL) — для актуального google_search /
   Interactions API нужен переезд на *@google/genai*.
   2. *Починить двойной /v1beta/:* в
   src/kernel/services/gemini-cache-service.ts URL склеивается в
   /v1beta/v1beta/models.
   3. *Убрать устаревшие дефолты моделей:* не вешай компонент поиска на
   gemini-3.1-flash-lite или gemini-4-argon — бери актуальные модели из
   каталога.

Если хочешь, могу набросать готовый TypeScript-адаптер для твоего
google-genai-service.ts с парсингом citations, search_suggestions и
переключением глубины quick / standard / deep.

Вот проверенные проекты на GitHub, которые реализовали поиск и Deep
Research именно на базе Gemini Grounding with Google Search (или близко к
твоему стеку React + Vite + TypeScript).

Официальные референсы от Google

 * google-gemini/gemini-fullstack-langgraph-quickstart
(React/Vite/Tailwind/shadcn + LangGraph, ~18.4k звёзд) — главный эталон
архитектуры: сам генерирует запросы, ходит в Google Search grounding,
рефлексивно ищет пробелы в данных, делает дополнительные раунды поиска и
собирает ответ с цитатами.

 * googleapis/js-genai — актуальный TypeScript/JS SDK (@google/genai), в
котором уже есть нативный инструмент google_search и Interactions API.

 * google/adk-docs — google_search_grounding.md — наглядный разбор того,
как связывать groundingChunks, groundingChunkIndices и рендерить
searchEntryPoint.renderedContent (обязательные Google Search Suggestions).

 * google-gemini/cookbook — Search_grounding_for_research_report.ipynb —
короткий пример генерации исследовательских отчётов через инструмент поиска.

Готовые MCP-серверы поверх google_search

 * nav9v/gemini-search-mcp (Python, google-genai) — очень удачный паттерн:
совмещает Google Search Grounding и url_context (чтобы читать полные
страницы, PDF и блоги, а не только сниппеты). Внутри есть готовые шаблоны
задач (web-search, analyze-documentation, research-topic,
compare-technologies).

 * cwest/gemini-search-mcp (Go, stdio) — минималистичный бинарник с одним
тулом web_search, переключением AI Studio / Vertex AI, таймаутами и выбором
режима google_search / enterprise.

Local-first и TypeScript / React реализации Deep Research

 * Decentralised-AI/deep-research2 (Next.js 15, shadcn/ui, MIT) — ближе
всего по духу к SuperAgents OS: все данные хранятся локально в браузере,
есть статическая сборка (build:export), поддержка нескольких API-ключей
(multi-key payload) и связка Flash + Thinking моделей для отчётов.

 * ssdeanx/deep-research (React 19, Vite 7, TypeScript 5.9, shadcn/ui,
Mastra) — модульный конструктор: раздельные тулы под поиск, скрапинг,
чанкинг, реранк, извлечение выводов и синтез Markdown-отчётов с
Zod-валидацией.

 * codebucks27/Deep-Research-AI-Agent (Next.js 16, Vercel AI SDK v6,
TypeScript) — чистый итеративный цикл с уточняющими вопросами и сборкой
отчёта (работает с Gemini и другими LLM).

 * jfanals — google-search.ts (Gist) — компактный готовый TypeScript-файл с
прямым REST-вызовом Gemini API, интерфейсами GroundingChunk,
GroundingSupport, searchEntryPoint и сборкой блока **Sources:**.

Для быстрого старта под твой текущий стек проще всего взять:

 * типы и парсинг цитат — из jfanals/google-search.ts;

 * связку google_search + url_context — как в nav9v/gemini-search-mcp;

 * логику локального хранения и Flash/Thinking-маршрутизации — из
Decentralised-A

I/deep-research2.
