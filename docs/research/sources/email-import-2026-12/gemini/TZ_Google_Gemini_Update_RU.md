# ТЗ: Актуализация Google / Gemini (SDK, модели, API-эндпоинты и баги) в SuperAgents OS

- **Репозиторий:** `https://github.com/egilyad/ai-os-new/`
- **Целевая ветка:** `feat/component-registry-core` (Draft PR #57, не `main`)
- **Базовый проверенный аудит:** декабрь 2026 (20.12.2026)
- **Исполнители кода:** ChatGPT + GitHub plugin / Codex / OpenCode
- **Ограничения:**
  - Делать изменения небольшими, проверяемыми шагами (желательно отдельными коммитами по этапам).
  - Не добавлять новые таблицы Dexie / БД.
  - Не вносить новых ошибок TypeScript сверх базового уровня ветки (27 диагностик на `main`).
  - Не ломать существующие unit-тесты адаптеров и `test:stable` / `test:coverage`.
  - Сохранить совместимость с local-first прокси `/proxy/gemini` (`scripts/cors-proxy.mjs`).

> Архивный документ из ZIP-вложения письма от 20.12.2026. В нём встречаются названия моделей, даты отключения и статусы API, которые не проверялись при импорте. Считать исторической гипотезой/ТЗ, а не актуальной инструкцией. Проверить всё по официальной документации и текущему коду перед применением.

---

## Этап 1. Исправление бага URL и унификация версий API (минимальный риск)

### 1.1. Двойной `/v1beta/` в `src/kernel/services/gemini-cache-service.ts`
- **Проблема:** при прямом обращении без прокси `GEMINI_API_BASE` уже оканчивается на `/v1beta` (`https://generativelanguage.googleapis.com/v1beta`), а далее запрос формируется как `${GEMINI_API_BASE}/v1beta/models?pageSize=50` → итоговый URL: `https://generativelanguage.googleapis.com/v1beta/v1beta/models?pageSize=50`.
- **Требуется:**
  - Нормализовать базовый URL в одном месте (убрать дублирующий `/v1beta` сегмент при конкатенации).
  - Проверить оба режима: с прокси `/proxy/gemini` и напрямую к `https://generativelanguage.googleapis.com`.
  - Добавить unit-тест на сборку URL для обоих режимов.

### 1.2. Рассинхрон `/v1/models` vs `/v1beta/...`
- `src/kernel/services/google-genai-service.ts` вызывает `https://generativelanguage.googleapis.com/v1/models`, тогда как `src/llm/gemini/gemini-adapter.ts` и `src/llm/gemini-computer/gemini-computer-adapter.ts` используют `/v1beta/...`.
- **Требуется:** согласовать версию API (для новых функций вроде `thinkingConfig`, Interactions API и Live API использовать `v1beta` через единую константу/хелпер, чтобы не дублировать URL по коду).

---

## Этап 2. Обновление устаревших и снятых моделей (высокий приоритет)

### 2.1. Точечные замены в коде

| Файл и строка | Текущее значение | Статус (дек 2026) | Целевое значение |
| :--- | :--- | :--- | :--- |
| `src/kernel/services/google-genai-service.ts:309` | `'imagen-3.0-generate-001'` | Устарела (даже `imagen-4.0-*` отключена 17.08.2026) | `'gemini-nano-banana-3'` (или `'gemini-nano-banana-2.1'` / `'gemini-3.1-flash-lite-image'` — проверить поддержку метода генерации) |
| `src/components/GoogleStudio/GoogleImagenTab.tsx:45` | `'imagen-3.0-generate-001'` | Устарела (жёсткая подпись в UI) | Подтягивать из единой константы актуальной модели изображений |
| `src/kernel/services/google-genai-service.ts:340` | `'text-embedding-004'` | Legacy | `'gemini-embedding-001'` (GA, поддерживает 3072/1536/768 через MRL; уже есть в каталоге) |
| `src/llm/gemini/gemini-adapter.ts:15` | `'gemini-3.5-flash'` | Убрана из AI Studio, авто-роут в `3.6-flash` | `'gemini-3.8-flash'` (или `'gemini-3.6-flash'` как стабильный вариант) |
| `src/llm/gemini-computer/gemini-computer-adapter.ts:57` | `'gemini-3.5-flash'` | Убрана из AI Studio, авто-роут в `3.6-flash` | `'gemini-3.8-flash'` (проверить совместимость с `/v1beta/interactions`) |
| `src/kernel/utils/provider-default-models.ts:8,9,39` | `'gemini-3.1-flash-lite'` | Отключение 7 мая 2027 | `'gemini-3.5-flash-lite'` |
| `src/kernel/services/google-genai-service.ts:122,182,232,285,415,423,433,435` | `'gemini-3.1-flash-lite'` | Отключение 7 мая 2027 | Брать из `PROVIDER_DEFAULT_MODELS.gemini` / `GEMINI_FREE_MODELS` вместо дублирования строк |
| `src/llm/gemini/gemini-request-builder.ts:223` | `// Thinking Config (Gemini 2.5 deep thinking)` | Устаревший комментарий | Обновить комментарий под актуальную линейку Gemini 3.x / 4 |

### 2.2. Унификация дефолтных моделей
- Сейчас в `gemini-adapter.ts` и `gemini-computer-adapter.ts` дефолт `gemini-3.5-flash`, а в `provider-default-models.ts` и `google-genai-service.ts` — `gemini-3.1-flash-lite`.
- **Требуется:** свести все дефолты к единому источнику истины (`src/kernel/utils/provider-default-models.ts`), чтобы обновление модели меняло её сразу во всех адаптерах, сервисах и UI (`GoogleStudioPanel.tsx`).
- Обновить `GEMINI_FREE_MODELS` и `PROVIDER_PREFERRED_MODELS.gemini`:
  - убрать устаревающую `gemini-3.1-flash-lite`,
  - оставить/добавить актуальные `gemini-3.8-flash`, `gemini-3.6-flash`, `gemini-3.5-flash-lite`.

### 2.3. Очистка и обновление `src/llm/catalog/models-catalog.ts`
- Перегенерировать каталог из актуального источника (`models.dev`), либо вручную пометить/убрать снятые и deprecated модели:
  - `gemini-4-argon` (deprecated с 15.12.2026, новые проекты не могут её вызвать → замена **`gemini-4-carbon`**),
  - `gemini-3.1-flash-image-preview` (отключена 25.06.2026 → `gemini-nano-banana-3`),
  - `gemini-3-pro-image-preview` (отключена 25.06.2026 → `gemini-3-pro-image`),
  - `gemini-3.1-flash-lite-preview` (отключена → `gemini-3.5-flash-lite`),
  - `gemini-3.1-flash-live-preview` (legacy → `gemini-live-1`),
  - `lyria-3-pro-preview` (deprecated),
  - `gemini-3.7-flash` (авто-роут в `gemini-3.8-flash`).
- Добавить при наличии в API поддержку актуальных моделей:
  - **Текст / рассуждения:** `gemini-3.8-flash`, `gemini-3.6-flash`, `gemini-3.5-flash-lite`, `gemini-4-carbon`.
  - **Изображения:** `gemini-nano-banana-3`, `gemini-nano-banana-2.1`, `gemini-3.1-flash-lite-image`.
  - **Видео:** `gemini-omni-1.2-flash` (замена всем отключённым `veo-2.0`/`3.0`/`3.1-preview`).
  - **Аудио / TTS / Live:** `gemini-live-1`, `gemini-live-duplex-1` (`v1beta`), `gemini-transcribe-live-1`, `gemini-4-live`, `gemini-3.8-flash-tts`, `gemini-3.8-flash-lite-tts`, `gemini-transcribe-1`.

### 2.4. Актуализация `src/kernel/services/gemini-live-service.ts`
- Сейчас `gemini-live-service.ts` использует `PROVIDER_DEFAULT_MODELS.gemini` (текстовую модель) вместо реальной Live API модели.
- **Требуется:** завести отдельную константу `GEMINI_LIVE_DEFAULT_MODEL` (по умолчанию `gemini-live-1`) и проверить, что UI / `GeminiLivePanel.tsx` использует её.

---

## Этап 3. Миграция SDK: `@google/generative-ai` → `@google/genai`

- **Проблема:** `@google/generative-ai@^0.24.1` в `package.json` официально устарел (EOL с 2025 года) и не получает новые возможности Gemini API.
- **Места в коде:**
  - `package.json` (`dependencies`)
  - `src/kernel/services/google-genai-service.ts` (прямая обёртка над legacy SDK)
  - `src/llm/gemini/gemini-adapter.ts` (захардкоженный `'x-goog-api-client': 'genai-js/0.24.1'`)
  - `src/llm/gemini-computer/gemini-computer-adapter.ts` (захардкоженный `'x-goog-api-client': 'genai-js/0.24.1'`)
  - `src/components/GoogleStudio/GoogleStudioPanel.tsx:169` (жёсткая строка `SDK v0.24.1 · {model}`)
- **Требуется:**
  1. Установить актуальный `@google/genai` (вместо `@google/generative-ai`) и удалить `@google/generative-ai` после миграции всех импортов.
  2. Переписать `google-genai-service.ts` на новый `GoogleGenAI` клиент (`new GoogleGenAI({ apiKey })`, методы `ai.models.generateContent`, `ai.models.generateContentStream`, `ai.models.countTokens`, `ai.models.embedContent`).
  3. Убрать захардкоженные строки `genai-js/0.24.1` и `SDK v0.24.1` — либо подтягивать версию автоматически, либо убрать хардкод из заголовка/UI.
  4. Проверить совместимость с прокси `/proxy/gemini` и CORS (`scripts/cors-proxy.mjs`).

---

## Этап 4. Обязательный локальный grep-чек непроверенных файлов

При онлайн-аудите ветки `feat/component-registry-core` веб-поиск GitHub не индексирует не-`main` ветку. Перед завершением PR выполни локальный поиск по всему репозиторию:

```bash
rg -n "generative-ai|0\.24\.1|imagen-3|imagen-4|text-embedding-004|embedding-001|gemini-2\.|gemini-3\.0|gemini-3\.1|gemini-3\.5|gemini-4-argon|veo-" src/ docs/ scripts/ package.json
```

Обязательно вручную проверить:
- `src/components/GoogleStudio/GoogleChatTab.tsx`
- `src/components/GoogleStudio/GoogleVertexTab.tsx`
- `src/components/GoogleStudio/GoogleGroundingTab.tsx`
- `src/components/GoogleStudio/GoogleMultimodalTab.tsx`
- `src/components/GoogleStudio/GoogleThinkingTab.tsx`
- `src/components/GeminiLivePanel.tsx`
- `src/components/GeminiResearch/*`
- `docs/wiki/comp-adapter-gemini.md` и `docs/wiki/comp-adapter-gemini-computer.md` (после правок выполнить `npm run gen:wiki-docs`)

---

## Критерии приёмки
- [ ] Исправлен двойной `/v1beta/` в `gemini-cache-service.ts` + добавлен unit-тест.
- [ ] Все дефолтные модели сведены к `src/kernel/utils/provider-default-models.ts`; убраны `imagen-3.0-generate-001`, `text-embedding-004`, `gemini-3.5-flash` (в дефолтах) и `gemini-3.1-flash-lite` (заменена на `gemini-3.5-flash-lite`).
- [ ] `models-catalog.ts` обновлён/вычищен от снятых preview и `gemini-4-argon`.
- [ ] `gemini-live-service.ts` использует выделенную Live-константу (`gemini-live-1`).
- [ ] Миграция с `@google/generative-ai` на `@google/genai` выполнена, хардкод `0.24.1` удалён из адаптеров и `GoogleStudioPanel.tsx`.
- [ ] Выполнены `npm run gen:wiki-docs` (если менялась Wiki), тесты адаптеров/сервисов, `test:stable` и проверка `tsc` (**0 новых TS-ошибок** сверх базовых 27).

---

## Готовый промт для ChatGPT + GitHub plugin / Codex / OpenCode

```text
Работай в репозитории egilyad/ai-os-new, строго в ветке feat/component-registry-core (PR #57, не в main).

Нужно актуализировать всё, что связано с Google / Gemini (по состоянию на декабрь 2026), аккуратными этапами и без новых таблиц БД:

0) Сначала прогони локальный поиск по всему репо:
rg -n "generative-ai|0\.24\.1|imagen-3|imagen-4|text-embedding-004|embedding-001|gemini-2\.|gemini-3\.0|gemini-3\.1|gemini-3\.5|gemini-4-argon|veo-" src/ docs/ scripts/ package.json
и проверь файлы GoogleStudio/*, GeminiLivePanel.tsx, GeminiResearch/* и docs/wiki/comp-adapter-gemini*.md.

1) Почини баг URL и версии API:
- В src/kernel/services/gemini-cache-service.ts устрани двойной /v1beta/ (сейчас при прямом запросе выходит https://generativelanguage.googleapis.com/v1beta/v1beta/models?pageSize=50). Добавь unit-тест для режима с /proxy/gemini и прямого URL.
- Унифицируй использование /v1beta вместо рассинхрона /v1/models в google-genai-service.ts.

2) Обнови устаревшие модели и сведи дефолты к src/kernel/utils/provider-default-models.ts:
- imagen-3.0-generate-001 (google-genai-service.ts:309, GoogleImagenTab.tsx:45) -> актуальная модель (gemini-nano-banana-3 или gemini-nano-banana-2.1 / gemini-3.1-flash-lite-image, через общую константу).
- text-embedding-004 (google-genai-service.ts:340) -> gemini-embedding-001.
- gemini-3.5-flash (gemini-adapter.ts:15, gemini-computer-adapter.ts:57) -> gemini-3.8-flash (или единая константа из provider-default-models.ts).
- gemini-3.1-flash-lite (provider-default-models.ts, google-genai-service.ts) -> gemini-3.5-flash-lite (3.1 отключается 7 мая 2027).
- В gemini-live-service.ts выдели отдельную константу GEMINI_LIVE_DEFAULT_MODEL = 'gemini-live-1' вместо текстовой модели.
- Обнови комментарий в gemini-request-builder.ts:223.
- Перегенерируй/вычисти models-catalog.ts от снятых preview и gemini-4-argon (замена gemini-4-carbon).

3) Мигрируй SDK с legacy @google/generative-ai@^0.24.1 на актуальный @google/genai:
- Обнови package.json и перепиши google-genai-service.ts под GoogleGenAI клиент.
- Убери захардкоженные 'genai-js/0.24.1' в gemini-adapter.ts и gemini-computer-adapter.ts и 'SDK v0.24.1' в GoogleStudioPanel.tsx:169.
- Сохрани работу через /proxy/gemini и scripts/cors-proxy.mjs.

4) Проверь Wiki (npm run gen:wiki-docs если менял docs), прогони тесты адаптеров/сервисов и test:stable, и убедись, что не добавлено новых ошибок TypeScript сверх базовых 27 диагностик.

В ответе кратко перечисли все найденные через rg дополнительные места, изменённые файлы и результаты тестов.
```
