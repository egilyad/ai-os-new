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

Панель `AIGraphBuilderPanel` обращается к `GraphBuilderService`. Сервис использует отдельный `GraphBuilderRepository` и Dexie-таблицу `knowledgeGraphs`. Таблица `graphs` остаётся собственностью workflow/topology runtime и не используется этим компонентом.

История хранится отдельно в `knowledgeGraphVersions`. Создание, обновление, восстановление и обрезка истории выполняются в одной Dexie-транзакции. На граф сохраняются последние 20 снимков. Восстановление старого снимка создаёт новую версию, не переписывая прошлые записи. Обе таблицы входят в DatabaseService JSON backup/export и проходят Zod-валидацию при импорте.

```mermaid
flowchart TD
    UI["AI Graph Builder panel"] --> SVC["GraphBuilderService"]
    SVC --> REPO["GraphBuilderRepository"]
    REPO --> KG["knowledgeGraphs"]
    REPO --> VER["knowledgeGraphVersions (last 20)"]
    SVC --> BUS["Typed EventBus events"]
    SVC --> MEM["MemoryService / Memory Mesh"]
    SVC --> LLM["Configured LLM adapter"]
    SVC --> BROWSER["Browser Use sidecar"]
```

## Импорт источников

| Источник | Путь | Ограничения |
|---|---|---|
| Web URL | Read-only Browser Use extraction | Public HTTPS; sidecar должен быть доступен |
| YouTube | Browser Use transcript/captions extraction | Если транскрипт недоступен, импорт завершается явной ошибкой |
| PDF | Gemini multimodal inlineData | PDF MIME type, до 20 MB |
| Image | Gemini vision inlineData | PNG/JPEG/WebP/GIF, до 20 MB |

Источник сохраняется в `graph.sources` как снимок извлечённого текста (до 50 000 символов для URL/YouTube) с ID, типом, ссылкой и временем захвата. Узлы могут содержать `metadata.evidence`: дословную цитату, `sourceId` и диапазон `startOffset`/`endOffset`. Перед сохранением диапазон вычисляет приложение поиском точной цитаты в сохранённом снимке; Zod-проверка дополнительно сверяет цитату, смещения и `sourceRef` со снимком. Неподтверждённая или перефразированная моделью цитата не становится evidence. Панель показывает блок **Source evidence** у выбранного узла, Markdown export включает цитату и диапазон, JSON export сохраняет снимок источника.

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

Индексация выполняется явно кнопкой **Index to Memory**. Каждый узел попадает в существующий `MemoryService` как запись коллекции `rag_sources`, с иерархическим путём, заметками, источником и тегами графа/узла/версии. Автоматическая фоновая индексация после каждого изменения пока не включена. Если Memory отключена конфигурацией, число фактически доступных индексированных записей может быть нулевым.

## События

Основные события домена включают создание/обновление/удаление графа, запуск/шаг/завершение Auto-Expand, preview/accept/undo, импорт источника, запрос экспорта, индексацию Memory Mesh и восстановление версии. Payload каждого события описан Zod-схемой в event registry.

## Границы текущей версии

- Слияние URL/YouTube/PDF/image источника в текущий граф доступно через **Merge into current graph**.
- Точные текстовые citation spans пока поддерживаются только для извлечённого текста URL/YouTube. Смещения относятся к сохранённому снимку извлечённого текста и измеряются в UTF-16 code units.
- Для PDF пока нет надёжных page/paragraph locators; для изображений нет координат регионов/OCR; YouTube transcript extraction пока не возвращает таймкоды. Для этих случаев система не придумывает локаторы и не создаёт неподтверждённые цитаты.
- Нет совместного real-time редактирования и облачной синхронизации.
- Нет отдельного OCR-движка; изображения анализируются через Gemini vision.
- История ограничена 20 снимками на граф.
- Пять focused Graph Builder suites прошли в GitHub Actions: 56/56 тестов. Общий `typecheck:fast` всё ещё показывает ошибки в других модулях репозитория; в файлах Graph Builder, затронутых текущим этапом, диагностик не осталось.

## Где смотреть

- Панель: `/components/ai-graph-builder`.
- Сервис: `src/kernel/services/graph-builder/graph-builder-service.ts`.
- Репозиторий: `src/kernel/dal/graph-builder-repository.ts`.
- Контракты: `src/kernel/contracts/graph/` и `src/kernel/contracts/graph-builder.ts`.
- Регистрация: `src/kernel/service-registration/phase114-graph-builder.ts`.
- Тесты: GraphBuilderRepository, GraphBuilderService, GraphBuilderTools, AIGraphBuilderPanel и GraphCanvas.

---

## Связанные материалы

- [Graph Workbench](./panel-graph-workbench.md)
- [Память](./comp-memory.md)
- [Каталог компонентов OS](./dev-component-catalog.md)

---

[← Все материалы](./README.md)
