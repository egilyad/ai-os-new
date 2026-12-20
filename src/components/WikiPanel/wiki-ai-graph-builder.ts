import type { WikiArticle } from './wiki-types';

/** AI Graph Builder implementation reference, checked against the feature branch. */
export const AI_GRAPH_BUILDER_ARTICLE: WikiArticle = {
    slug: 'panel-ai-graph-builder',
    title: 'AI Graph Builder: пользовательские knowledge-графы',
    section: 'panels',
    tags: ['knowledge graph', 'mind map', 'AI', 'sources', 'Memory Mesh', 'local-first'],
    freshness: 'documented',
    sources: [
        'src/components/AIGraphBuilderPanel/AIGraphBuilderPanel.tsx',
        'src/components/AIGraphBuilderPanel/GraphCanvas.tsx',
        'src/components/AIGraphBuilderPanel/GraphChatSidebar.tsx',
        'src/kernel/contracts/graph/types.ts',
        'src/kernel/contracts/graph-builder.ts',
        'src/kernel/services/graph-builder/graph-builder-service.ts',
        'src/kernel/dal/graph-builder-repository.ts',
        'src/kernel/service-registration/phase114-graph-builder.ts',
    ],
    related: ['panel-graph-workbench', 'comp-memory', 'dev-event-catalog', 'dev-components'],
    body: String.raw\`## Назначение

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

История хранится отдельно в \`knowledgeGraphVersions\`. Создание, обновление, восстановление и обрезка истории выполняются в одной Dexie-транзакции. На граф сохраняются последние 20 снимков. Восстановление старого снимка создаёт новую версию, не переписывая прошлые записи.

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

Источник сохраняется на уровне графа через \`sourceType\` и \`sourceRef\`. Каждый созданный узел получает \`metadata.source\` и \`metadata.sourceRef\`. Это сохраняет ссылку на источник, но пока не задаёт точные citation spans или номера страниц.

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

- Нельзя добавлять новый источник в уже существующий граф с автоматическим слиянием.
- Для источников ещё нет точных citation spans, page/paragraph offsets и источникового evidence viewer.
- Нет совместного real-time редактирования и облачной синхронизации.
- Нет отдельного OCR-движка; изображения анализируются через Gemini vision.
- История ограничена 20 снимками на граф.
- Тесты Graph Builder добавлены в \`test:stable\`, но этот feature-branch пакет требует фактического запуска TypeScript/Vitest/CI перед статусом verified.

## Где смотреть

- Панель: \`/components/ai-graph-builder\`.
- Сервис: \`src/kernel/services/graph-builder/graph-builder-service.ts\`.
- Репозиторий: \`src/kernel/dal/graph-builder-repository.ts\`.
- Контракты: \`src/kernel/contracts/graph/\` и \`src/kernel/contracts/graph-builder.ts\`.
- Регистрация: \`src/kernel/service-registration/phase114-graph-builder.ts\`.
- Тесты: GraphBuilderRepository, GraphBuilderService, GraphBuilderTools, AIGraphBuilderPanel и GraphCanvas.
\`,
};
