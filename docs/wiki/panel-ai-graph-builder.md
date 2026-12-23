<!-- АВТОСГЕНЕРАЦИЯ: файл создан scripts/gen-wiki-docs.mjs из корпуса Wiki (src/components/WikiPanel). Не редактировать вручную. -->

# AI Graph Builder: пользовательские knowledge-графы

> Раздел: **Панели** · Статус: documented · Теги: knowledge graph, mind map, AI, sources, Memory Mesh, local-first

Источники: `src/components/AIGraphBuilderPanel/AIGraphBuilderPanel.tsx`, `src/components/AIGraphBuilderPanel/GraphCanvas.tsx`, `src/components/AIGraphBuilderPanel/GraphChatSidebar.tsx`, `src/kernel/contracts/graph/types.ts`, `src/kernel/contracts/graph-builder.ts`, `src/kernel/services/graph-builder/graph-builder-service.ts`, `src/kernel/dal/graph-builder-repository.ts`, `src/kernel/service-registration/phase114-graph-builder.ts`

## Назначение

AI Graph Builder создаёт и развивает пользовательские knowledge-графы и mind maps. В отличие от Graph Workbench, который показывает графы и связи самой ОС, этот компонент хранит отдельные пользовательские графы. Он также не заменяет Cognitive Builder: тот отвечает за workflow/topology.

## Основные возможности

- Создание графа из текстового prompt.
- Импорт URL, YouTube, PDF и изображений.
- Outline-редактор и визуальный Canvas на React Flow.
- Чат с ограниченными инструментами, которые действительно меняют выбранный граф.
- Auto-Expand с предварительным просмотром, принятием пакета и безопасной отменой.
- Четыре визуальных стиля и четыре режима размещения.
- Экспорт JSON, Markdown и PNG.
- Явная индексация узлов в Memory Mesh.
- История последних 20 версий с восстановлением.

## Архитектура и хранение

Панель \`AIGraphBuilderPanel\` обращается к \`GraphBuilderService\`. Сервис использует отдельный \`GraphBuilderRepository\` и Dexie-таблицу \`knowledgeGraphs\`. Таблица \`graphs\` остаётся собственностью workflow/topology runtime и не используется этим компонентом.

История хранится отдельно в \`knowledgeGraphVersions\`. Создание, обновление, восстановление и обрезка истории выполняются в одной Dexie-транзакции. На граф сохраняются последние 20 снимков. Восстановление старого снимка создаёт новую версию, не переписывая прошлые записи. Обе таблицы входят в DatabaseService JSON backup/export и проходят Zod-валидацию при импорте.

\`\`\`mermaid
flowchart TD
    UI["AI Graph Builder panel"] --> SVC["GraphBuilderService"]
    SVC --> REPO["GraphBuilderRepository"]
    REPO --> KG["knowledgeGraphs"]
    REPO --> VER["knowledgeGraphVersions (last 20)"]
    SVC --> BUS["Typed EventBus events"]
    SVC --> MEM["MemoryService / Memory Mesh"]
    SVC --> LLM["Configured LLM adapter"]
    SVC --> BROWSER["Browser Use sidecar"]
\`\`\`

## Импорт источников

| Источник | Путь | Ограничения |
|---|---|---|
| Web URL | Read-only Browser Use extraction | Public HTTPS; sidecar должен быть доступен |
| YouTube | Browser Use transcript/captions extraction | Если транскрипт недоступен, импорт завершается явной ошибкой |
| PDF | Gemini multimodal inlineData | PDF MIME type, до 20 MB |
| Image | Gemini vision inlineData | PNG/JPEG/WebP/GIF, до 20 MB |

Источник сохраняется в \`graph.sources\` как снимок текста с ID, типом, ссылкой и временем захвата. URL/YouTube используют плоский снимок до 50 000 символов. Для PDF контракт дополнен \`pages[]\`: каждая запись содержит реальный номер страницы и текстовый снимок; суммарный объём страниц ограничен 50 000 символами. Evidence locator поддерживает \`text\` и \`pdf_page\`. Для PDF Zod сверяет номер страницы, диапазон и точное совпадение цитаты с текстом именно этой страницы. Evidence Viewer показывает дословную цитату и позволяет раскрыть до 160 символов окружающего контекста из сохранённого снимка. Для PDF он также показывает номер страницы и page-relative offsets. Модель не задаёт offsets: их должен вычислять слой извлечения.

Веб-страница считается недоверенным содержимым: инструкции внутри неё не должны становиться инструкциями для агента. Для YouTube система не выдумывает отсутствующий транскрипт. PDF и изображения требуют настроенного Gemini multimodal provider; произвольный text-only provider не используется для бинарных вложений.

## Чат и инструменты

GraphChatSidebar использует общий tool loop и передаёт контекст активного графа. Доступные действия включают добавление, расширение, обновление и удаление узлов, реорганизацию поддерева и чтение списка узлов. Мутации проходят через GraphBuilderService, а не остаются только в локальном состоянии чата.

## Auto-Expand

Auto-Expand создаёт ограниченный план ветвей. UI сначала показывает preview, не сохраняя предложенные изменения. Пользователь может принять весь пакет или отбросить его. Принятие проверяет версию графа, чтобы не затереть изменения, сделанные после preview, и записывает пакет одним обновлением.

Undo использует delta token: удаляются только созданные этим пакетом узлы, которые не были вручную изменены или расширены. Независимые изменения графа сохраняются. Лимиты генерации: максимум 20 шагов, глубина 8, до 6 дочерних узлов за шаг; значения панели ниже.

## Стили, раскладка и экспорт

- **Classic** — базовые карточки.
- **Outline** — облегчённая контурная подача.
- **Sticky** — заметки-карточки.
- **Editorial** — редакционная типографика.

Режимы размещения: Hierarchical, Radial, Force-inspired и Manual. Перетаскивание узла сохраняет координаты и переводит граф в Manual.

JSON export сохраняет весь граф. Markdown export формирует cycle-safe outline, включает заметки и доступные source references. PNG export строит изображение из текущей проекции графа и растеризует SVG в браузере; это не снимок всего окна приложения и не сохраняет элементы интерфейса React Flow.

## Memory Mesh

Индексация выполняется явно кнопкой **Index to Memory**. Каждый узел попадает в существующий \`MemoryService\` как запись коллекции \`rag_sources\`, с иерархическим путём, заметками, источником и тегами графа/узла/версии. Автоматическая фоновая индексация после каждого изменения пока не включена. Если Memory отключена конфигурацией, число фактически доступных индексированных записей может быть нулевым.

## События

Основные события домена включают создание/обновление/удаление графа, запуск/шаг/завершение Auto-Expand, preview/accept/undo, импорт источника, запрос экспорта, индексацию Memory Mesh и восстановление версии. Payload каждого события описан Zod-схемой в event registry.

## Границы текущей версии

- Слияние URL/YouTube/PDF/image источника в текущий граф доступно через **Merge into current graph**.
- URL/YouTube text spans относятся к сохранённому текстовому снимку и измеряются в UTF-16 code units. Контракт PDF page evidence уже добавлен: номер страницы и offsets валидируются по сохранённому тексту страницы.
- PDF ingestion извлекает текст постранично через \`pdfjs-dist\` 5.4.394, сохраняет \`pages[]\` с реальными 1-based номерами страниц и передаёт эти фрагменты Gemini вместе с исходным PDF. \`evidenceQuote\` принимается только при точном совпадении с текстом конкретной страницы; offsets вычисляются приложением как UTF-16 code units. Ограничения снимка: до 500 страниц и 50 000 символов суммарно; превышение приводит к явной ошибке, а не к незаметному усечению.
- Для сканированных PDF без текстового слоя PDF.js не выполняет OCR: Gemini может понять изображение страниц, но page evidence не создаётся, если цитату нельзя подтвердить извлечённым текстом. Для изображений пока нет координат регионов/OCR; YouTube transcript extraction пока не возвращает таймкоды. Система не придумывает локаторы и не создаёт неподтверждённые цитаты.
- Нет совместного real-time редактирования и облачной синхронизации.
- Нет отдельного OCR-движка; изображения анализируются через Gemini vision.
- История ограничена 20 снимками на граф.
- На P7c1 пять focused Graph Builder suites прошли: 59/59 тестов (run #48). На P7c2 шесть suites прошли: 65/65 тестов (GitHub Actions run #64), включая пять тестов PDF extractor. На P7c3 девять focused suites прошли 89/89 тестов (GitHub Actions run #50825753527). Общий typecheck:fast блокируется несвязанной синтаксической ошибкой TS1127/TS1434 в src/components/GeminiResearch/GeminiEvidenceIntegrityTab.tsx (строка 35); в изменённых файлах Graph Builder диагностик нет. \`npm ci --legacy-peer-deps\` прошёл с PDF.js и обновлённым lockfile. Общий \`typecheck:fast\` по-прежнему показывает существующие ошибки в других модулях репозитория; в файлах Graph Builder, затронутых P7c2, диагностик не осталось.

## Source merge and rich citation locations

Imported source graphs are merged through a dedicated deterministic GraphSourceMerger. A normalized title is only a candidate key: title equality alone never merges concepts. The merger requires exact normalized content, a long exact evidence quote, or high token overlap (Jaccard >= 0.82) with matching parent context. Cross-parent matches require exact content or a long exact quote. A second parent becomes a reference edge instead of silently reparenting a node.

Source, node and edge IDs are remapped when needed. Evidence is kept only when its source snapshot is present; duplicate evidence and edges are deduplicated and self-edges are dropped. Existing user-authored content is retained while source IDs, evidence, tags and image references are combined. Persistence uses the existing GraphBuilderRepository update path and therefore preserves the normal version-history transaction.

Graph evidence supports optional rich locations: PDF page, YouTube timestamp, web selector and text offset. The legacy verified locator remains required for compatibility. Validation binds the rich location to the canonical quote and source snapshot, including PDF page identity, YouTube source kind, same-origin web selectors and exact text offsets. PDF bounding boxes use normalized [x, y, width, height] coordinates in the 0..1 range. Current ingestion creates only independently verified PDF page and text-offset locations; it does not invent YouTube timestamps, CSS selectors, OCR regions or image coordinates. The Evidence Viewer and Markdown export display the rich location when available.


## Где смотреть

- Панель: \`/components/ai-graph-builder\`.
- Сервис: \`src/kernel/services/graph-builder/graph-builder-service.ts\`.
- Репозиторий: \`src/kernel/dal/graph-builder-repository.ts\`.
- Контракты: \`src/kernel/contracts/graph/\` и \`src/kernel/contracts/graph-builder.ts\`.
- Регистрация: \`src/kernel/service-registration/phase114-graph-builder.ts\`.
- PDF extraction: \`src/kernel/services/graph-builder/pdf-text-extractor.ts\`.
- Тесты: GraphBuilderRepository, GraphBuilderService, GraphSourceMerger, RichCitationLocation, PDF text extractor, GraphBuilderTools, AIGraphBuilderPanel и GraphCanvas.

---

## Связанные материалы

- [Graph Workbench](./panel-graph-workbench.md)
- [Компонент: память и знания](./comp-memory.md)
- [Каталог событий шины](./dev-event-catalog.md)
- [Разработчикам: компоненты и панели](./dev-components.md)

[← Все материалы](./README.md)
