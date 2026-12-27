# AI Graph Builder Spec v1.1 2026-12-20

**Source email:** # AI Graph Builder для SuperAgents OS    
**Date:** 2026-12-20T12:24:21Z  
**Source:** self-sent Gmail archive  
**Status:** historical design/specification material. Verify current repository state before treating proposed interfaces or implementation claims as current.

---

# Техническое задание v1.1
## AI Graph Builder для SuperAgents OS
**Репозиторий:** [egilyad/ai-os-new](https://github.com/egilyad/ai-os-new)

**Версия:** 1.1 (привязка к актуальному репо)
**Дата:** 2026-12-20
**Статус:** Ready for implementation
**Стиль работы:** узкие batch → проверка → STOP (как в `AGENTS.md`)

---

### 1. Цель

Сделать в ОС полноценный модуль **AI Graph Builder** в духе VisualMind:

- строить knowledge / mind-map граф из prompt, YouTube, URL, текста, PDF,
изображения;
- управлять графом **через чат с ИИ** (tool-calling);
- дать ИИ режим **самостоятельной достройки** (auto-expand / auto-complete);
- всё local-first, через EventBus, Kernel, Dexie.

Это **не** замена Cognitive Builder и **не** дубль Graph Workbench.

| Компонент | Назначение |
|-----------|------------|
| **Cognitive Builder** | workflow / topology пайплайнов |
| **Graph Workbench** | рабочая поверхность / обзор графов системы |
| **Knowledge Explorer** | семантический обзор Memory Mesh |
| **AI Graph Builder** *(новый)* | пользовательский knowledge/mind-map граф
+ AI-чат, который его строит и достраивает |

---

### 2. Scope

**Входит в v1**
- Создание графа из prompt / YouTube / URL / text / PDF / image
- Canvas на React Flow (`@xyflow/react` — уже в проекте)
- Чат с tool-calling, который реально мутирует граф
- Auto-Expand (ИИ сам достраивает)
- Стили: Classic, Outline, Sticky, Editorial
- Library (список графов), версии, export JSON / Markdown / PNG
- Интеграция: EventBus, Dexie, ToolService/MCP, Memory Mesh,
route-registry, i18n en/ru

**Не входит в v1**
- Real-time коллаборация
- Облачная синхронизация
- Полноценный отдельный OCR-движок
- Сложный multi-hop reasoning поверх графа (только задел интерфейсов)
- Слияние с Cognitive Builder в один UI

---

### 3. Архитектурные ограничения (обязательные)

Из `AGENTS.md` и README репо:

1. **Events First** — все изменения через EventBus
2. **No React in Kernel**
3. **Contracts → Services** (`src/kernel/contracts` →
`src/kernel/services`)
4. **DI** через Container, без скрытых синглтонов
5. **Dependency Rule:** UI → Application → Kernel → Infrastructure
6. Мутации принимают опциональный `tx?: ITransaction`
7. Ошибки через `Result<T,E>` где уместно
8. Тесты рядом: `*.test.ts`
9. После добавления docs/wiki — прогон wiki-gen скриптов (CI)

---

### 4. Структура файлов (предложение)

```
src/kernel/contracts/graph/
  types.ts # KnowledgeGraph, GraphNode, GraphEdge
  graph-service.ts # IGraphService
  graph-tools.ts # tool schemas для chat

src/kernel/services/graph/
  graph-repository.ts # Dexie DAL
  graph-service.ts
  graph-generator.ts # LLM → validated JSON tree
  graph-layout.ts # positions (radial / hierarchical / force)
  graph-auto-expand.ts
  graph-tools-handlers.ts # выполнение tools из чата

src/kernel/events/ # graph:* в event-registry

src/components/GraphBuilderPanel/
  GraphBuilderPanel.tsx # shell + tabs
  GraphCanvas.tsx # React Flow
  GraphChatSidebar.tsx
  GraphToolbar.tsx
  GraphLibrary.tsx
  GraphOutlineView.tsx
  styles / utils

src/stores/graphStore.ts # UI-state, подписка на graph:* события
```

Регистрация:
- phase-registration сервиса (как у остальных cognitive modules);
- route в Knowledge-секции;
- i18n ключи `graphBuilder.*` в en/ru.

---

### 5. Модель данных

```ts
interface GraphNode {
  id: string;
  parentId: string | null;
  title: string;
  content?: string;
  children: string[];
  position?: { x: number; y: number };
  style?: { color?: string; icon?: string; collapsed?: boolean };
  metadata?: {
    source?: 'prompt' | 'youtube' | 'url' | 'pdf' | 'image' | 'chat' |
'auto';
    confidence?: number;
    tags?: string[];
    images?: string[];
    createdBy?: 'user' | 'ai';
  };
}

interface GraphEdge {
  id: string;
  source: string;
  target: string;
  label?: string;
  type?: 'hierarchy' | 'relation' | 'reference';
}

interface KnowledgeGraph {
  id: string;
  title: string;
  rootId: string;
  nodes: Record<string, GraphNode>;
  edges: GraphEdge[];
  style: 'classic' | 'outline' | 'sticky' | 'editorial';
  layout: 'radial' | 'hierarchical' | 'force' | 'manual';
  sourceType: 'prompt' | 'youtube' | 'url' | 'pdf' | 'image' | 'chat' |
'mixed';
  sourceRef?: string;
  version: number;
  createdAt: number;
  updatedAt: number;
  tags?: string[];
}
```

**Dexie:** таблица `knowledgeGraphs`
Индексы: `id, title, updatedAt, sourceType, *tags`
Опционально v1.1+: `graphVersions` для undo (id, graphId, version,
snapshot, createdAt).

Все структуры — **Zod-схемы** в contracts; LLM-выход всегда валидируется.

---

### 6. Функциональные требования

#### 6.1 Генерация

Pipeline:
1. Normalize input (prompt / extract YouTube / fetch URL / PDF / image
caption) через ToolService/MCP.
2. `graph-generator`: LLM → JSON tree.
3. Zod parse + repair retry (1 раз).
4. `graph-layout` расставляет координаты.
5. Persist + `graph:created`.

Параметры генерации: глубина, число главных веток (по умолчанию 4–9), стиль.

#### 6.2 Чат → граф (ключевая фича)

Чат в режиме tool-calling. Tools:

| Tool | Действие |
|------|----------|
| `create_graph` | новый граф |
| `expand_node` | углубить узел |
| `add_node` | добавить ветку |
| `update_node` | title/content |
| `delete_node` | узел + потомки |
| `reorganize` | перестроить поддерево |
| `set_style` / `set_layout` | визуал |
| `get_subtree` | контекст для LLM |
| `auto_expand` | запуск автономной достройки |
| `summarize_graph` | текстовое резюме |

После tool → GraphService → `graph:updated` → canvas и sidebar синхронны.
Source of truth — **только GraphService**, не локальный state чата.

#### 6.3 Auto-Expand

- Анализ «тонких»/важных веток.
- Серия `expand_node` / `add_node` с лимитом шагов и глубины.
- События: `graph:auto_expand:started | step | finished`.
- UI: Start / Stop, preview step, Accept all / Undo last.

#### 6.4 UI

Панель **GraphBuilderPanel** (Knowledge):

- Canvas (React Flow): zoom/pan, collapse, drag (manual layout).
- Chat sidebar (сворачиваемый).
- Toolbar: style, layout, Auto-Expand, Export, New from…
- Library tab: список, open, rename, delete, duplicate.
- Outline view как альтернатива canvas.
- Темы через существующие design tokens.

#### 6.5 Persistence & export

- Автосейв при мутациях.
- Версии (минимум last 20).
- Export: JSON, Markdown, PNG (snapshot canvas).
- Индексация ключевых узлов / всего графа в Memory Mesh (background).

---

### 7. События EventBus (минимум)

```
graph:created
graph:updated
graph:deleted
graph:node:expanded
graph:node:added
graph:node:updated
graph:node:deleted
graph:auto_expand:started
graph:auto_expand:step
graph:auto_expand:finished
graph:export:requested
```

Все payload’ы — Zod в `event-registry`.
Store подписывается через `onSafe`.

---

### 8. Контракт сервиса

```ts
interface IGraphService {
  createFromPrompt(input: CreateGraphInput, tx?: ITransaction):
Promise<Result<KnowledgeGraph, GraphError>>;
  createFromSource(source: SourceInput, tx?: ITransaction):
Promise<Result<KnowledgeGraph, GraphError>>;
  get(id: string): Promise<KnowledgeGraph | null>;
  list(filter?: GraphFilter): Promise<KnowledgeGraph[]>;
  update(id: string, patch: Partial<KnowledgeGraph>, tx?: ITransaction):
Promise<Result<KnowledgeGraph, GraphError>>;
  delete(id: string, tx?: ITransaction): Promise<Result<void, GraphError>>;

  expandNode(graphId: string, nodeId: string, opts?: ExpandOpts, tx?:
ITransaction): Promise<Result<KnowledgeGraph, GraphError>>;
  addNode(graphId: string, parentId: string | null, data: NodeInput, tx?:
ITransaction): Promise<Result<KnowledgeGraph, GraphError>>;
  updateNode(graphId: string, nodeId: string, data: Partial<GraphNode>,
tx?: ITransaction): Promise<Result<KnowledgeGraph, GraphError>>;
  deleteNode(graphId: string, nodeId: string, tx?: ITransaction):
Promise<Result<KnowledgeGraph, GraphError>>;
  reorganize(graphId: string, nodeId: string, strategy: ReorganizeStrategy,
tx?: ITransaction): Promise<Result<KnowledgeGraph, GraphError>>;

  autoExpand(graphId: string, opts: AutoExpandOpts): Promise<Result<void,
GraphError>>;

  exportMarkdown(graphId: string): Promise<Result<string, GraphError>>;
  exportJSON(graphId: string): Promise<Result<string, GraphError>>;
}
```

---

### 9. Интеграции с уже существующим

| Существующее | Как использовать |
|--------------|------------------|
| `@xyflow/react` | Canvas (как в Cognitive Builder) |
| ToolService / MCP | YouTube, URL, PDF, image |
| Memory Mesh | индексация графов/узлов |
| EventBus + registry | все `graph:*` |
| route-registry | Knowledge → Graph Builder |
| i18n en/ru | `graphBuilder.*` |
| Graph Workbench | не дублировать; позже — «Open in Graph Builder» |
| Knowledge Explorer | semantic discovery → «Build graph from this»
(future) |
| Topic Graph / Graphify docs | учесть как возможный backend later, не
блокер v1 |

---

### 10. Roadmap (batch-стиль)

| Batch | Содержание | DoD |
|-------|------------|-----|
| **P0** | Zod types + contracts + Dexie table + GraphRepository +
list/get/create/delete | данные живут, тесты repo зелёные |
| **P1** | GraphService + generator (prompt→JSON) + Outline-only UI |
создать карту текстом, открыть из library |
| **P2** | React Flow canvas + sync store ← events | визуальный граф,
drag/collapse |
| **P3** | Chat sidebar + tool-calling handlers | ИИ реально меняет граф |
| **P4** | Auto-Expand | автономная достройка с лимитами |
| **P5** | Sources: YouTube / URL / PDF / image | как VisualMind |
| **P6** | Styles, export, Memory Mesh hook, polish, wiki article | v1
shippable |

Каждый batch: код → typecheck/tests → STOP на review.

---

### 11. Acceptance Criteria (v1)

- [ ] Граф из текстового prompt создаётся и сохраняется
- [ ] Чат меняет граф **только** через tools (не «описывает»)
- [ ] Auto-Expand добавляет ≥1 уровень при включении
- [ ] Перезагрузка страницы — граф на месте
- [ ] Outline + Classic view
- [ ] Export Markdown + JSON
- [ ] Все мутации через EventBus
- [ ] Нет React-импортов в `src/kernel`
- [ ] Unit-тесты service/repo/generator зелёные
- [ ] Route в Knowledge, i18n en/ru
- [ ] Не ломает Cognitive Builder / Graph Workbench

---

### 12. Риски

| Риск | Митигация |
|------|-----------|
| Битый JSON от LLM | Zod + 1 repair retry + fallback message |
| Путаница с Graph Workbench | разные route, разные домены, явные названия |
| Большие графы | collapse, depth limit, virtualization later |
| Расхождение chat/canvas | SSOT = GraphService |
| Токены на auto-expand | maxSteps, maxDepth, выбор дешёвой модели |

---

### 13. Следующий шаг после утверждения ТЗ

Рекомендуемый первый batch **P0**:

1. `contracts/graph/types.ts` + Zod
2. Dexie schema bump + `graph-repository.ts`
3. Минимальный `IGraphService` (CRUD)
4. Тесты repository
5. STOP

---

ТЗ v1.1 зафиксировано под **egilyad/ai-os-new**.
Если ок — могу сразу выдать артефакты для **P0**: точные Zod-схемы, имена
событий с payload’ами и скелет `graph-repository` / phase-registration в
стиле вашего репо.
