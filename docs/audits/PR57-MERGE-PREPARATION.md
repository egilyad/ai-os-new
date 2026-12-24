# PR #57: merge preparation audit

## Snapshot
- PR head: `f7a9f29850056dc2c20938f10d67b0d8ac140d4e`
- main: `632d98d8669b0d0ebc67152c8b8364f602954980`
- merge base: `d0c323fcf4c7022e1f3ec844232b5173e255bfe4`
- GitHub reports mergeable=false, mergeable_state=dirty.
- PR ahead 3593, behind 125. Main changed 75 files; 52 paths overlap with PR changes. Overlap is not a count of conflicts.
- Backup: `backup/pr57-pre-merge-f7a9f29`; trial: `audit/pr57-merge-trial`.
- Existing green CI applies to the PR head, not a merged tree.

## Preliminary inspection
- `src/kernel/services/cross-tab-lock-service.ts`: main stores LockAcquisition in _heldLocks and updates heartbeatAt; PR stores resourceId, ttl and fencingToken explicitly. Reconcile heartbeat and acquisition semantics, including takeover and stale owner fencing; preserve both requirements.
- `src/components/BatchProcessingPanel.tsx`: both changed handleCancel; inspect cancellation behavior before resolution.
- `scripts/gen-wiki-site.mjs`: both introduce WIKI_BASE; check canonical URLs and sitemap after merge.
- `src/kernel/services/tool-pipeline/permission-middleware.ts`: preliminary changes appear separate; verify with actual merge.

## Status
No trial merge performed yet. Actual conflict list remains unverified. No changes to main or PR head. Do not merge PR until a real merge against current main, conflict resolution, typecheck, tests and CI have been completed. Record results and commits here.

## Follow-up inspection
- BatchProcessingPanel.tsx: main and PR both call cancelJob(runningJobId); PR adds early return when no job, main conditionally calls then clears state. These are not identical when no job is active; preserve intended state cleanup when resolving.
- cross-tab-lock-service.ts: both versions validate owner and fencing token in heartbeat and release; main additionally updates the in-memory heartbeatAt. PR tracks fencingToken explicitly. Review stale release and takeover behavior in tests before choosing representation.
- scripts/gen-wiki-site.mjs: both define WIKI_BASE; main also uses it for canonical URLs. Preserve canonical and sitemap behavior.
- GitHub connector provides Git object creation but no automatic merge operation for branches. A true trial merge still needs a Git-capable environment; do not mark conflicts resolved or CI passed without it.

## Detailed reconciliation notes
- Lock service: main's heartbeat refreshes the cached LockAcquisition after a successful beat. PR uses a smaller cache with fencingToken. If retaining the PR cache, do not blindly paste the main heartbeatAt update: the types differ. Check release-all and stale-token behavior as well.
- Batch panel: PR's early return preserves state when runningJobId is absent; main clears runningJobId unconditionally. Both use cancelJob(runningJobId) when present. No actual merge conflict has been confirmed for this file.
- Wiki generator: main generates canonical URLs and structured data in page(); PR's page() at the inspected location uses a simpler HTML head. Both include WIKI_BASE in sitemap generation. Reconcile SEO metadata with PR's share.js and generated assets; do not select either entire file without review.
- Trial branch contains audit documentation only. No merge commit, conflict resolution, or CI run has been performed. The actual conflict list is still unknown. A Git-capable environment is required to run a real merge and validate it.


## Дополнительная проверка: permission middleware и BatchProcessingPanel

- `src/components/BatchProcessingPanel.tsx`: сравнение main и PR показывает только замену условного вызова cancelJob на ранний выход при отсутствии runningJobId. Предпочтителен вариант PR; это рекомендация для merge, не выполненное слияние.
- `src/kernel/services/tool-pipeline/permission-middleware.ts`: PR отличается от main и общей базы обработкой отсутствующего agentId. PR передаёт `ctx.agentId ?? 'system'` в permissionService.evaluate при наличии authzAllowed; main при authzAllowed возвращает allow сразу. Вариант PR дополнительно проверяет permission store. При отсутствии authzAllowed обе версии запрашивают approval для повышенных прав без agentId, кроме read. Для объединения сохранить проверку PR, отдельно проверить тестами сценарии system + authz allow/ask/deny и отсутствие agentId.
- GitHub compare API вернул только 300 файлов для PR; список пересечения по этому ответу неполный. Не использовать его как полный список конфликтов. Фактическое пробное слияние и CI объединённого дерева ещё не выполнены.


## Дополнительная проверка: scripts/gen-wiki-site.mjs

Сравнены общая база `d0c323f`, `main` и `audit/pr57-merge-trial`.

- Сохранить из main SEO-метаданные генератора: description, canonical URL, Open Graph, Twitter Card и Schema.org JSON-LD (CollectionPage/WebPage/TechArticle). В PR-версии эти элементы отсутствуют.
- Сохранить из PR: подключение общих `public/share.js` и `public/share.css` как файлов в `wiki-site/assets`, удаление встроенного дублирующего SHARE_WIDGET, а также расширение sitemap URL-ами сгенерированных Wiki-страниц с проверкой уже существующих URL.
- PR дополнительно делает отсутствие обязательного share asset явной ошибкой сборки. Перед принятием проверить наличие обоих файлов в исходной ветке и выполнить генератор на объединённом дереве.
- Рекомендация: ручное трёхстороннее объединение этих независимых возможностей, не замена файла целиком одной из веток. Сборка/генерация на объединённом дереве ещё не запускалась.


## Cross-tab lock: дополнительная проверка unload cleanup

В обеих версиях `src/kernel/services/cross-tab-lock-service.ts` метод `_releaseAllOwned()` удаляет запись из IndexedDB при совпадении только `ownerId`. При этом записи и локальная информация уже содержат `fencingToken`, а обычные `release()` и `heartbeat()` сверяют и ownerId, и fencingToken.

Рекомендация для итоговой объединённой версии: в `_releaseAllOwned()` удалять запись только при совпадении обоих значений: `existing.ownerId === this._ownerId && existing.fencingToken === info.fencingToken`. Это дополнительное усиление, общее для main и PR, не исправление, уже присутствующее в PR. Сохранить PR-структуру `_heldLocks` с явными `resourceId`, `ttl` и `fencingToken`; после изменения добавить тест, где token локально устарел, а IndexedDB содержит более новый token того же owner.


## Полный перечень изменений main относительно merge-base (проверка 2026-12-24)

Получены все 789 изменённых путей PR #57 через постраничный список GitHub, отдельно — 75 путей, изменённых в `main` относительно общего предка `d0c323f`. Пересечение рассчитано по полным спискам путей, а не по ограниченному compare-preview:

- main: 75 файлов;
- PR: 789 файлов;
- общие пути: 52;
- изменены только в main: 23.

### Изменены только в main — должны сохраниться при merge

**See Guru / учебные страницы (18 путей):**
- `see-guru-landing/index.html`
- `see-guru-media-hub/index.html`
- `seeguru-articles/index.html`
- `seeguru/index.html`
- `seeguru/lessons/asking-directions/index.html`
- `seeguru/lessons/at-a-cafe/index.html`
- `seeguru/lessons/at-the-supermarket/index.html`
- `seeguru/lessons/daily-routine/index.html`
- `seeguru/lessons/everyday-activities/index.html`
- `seeguru/lessons/index.html`
- `seeguru/lessons/introductions/index.html`
- `seeguru/lessons/polite-requests/index.html`
- `seeguru/lessons/repeat-please/index.html`
- `seeguru/lessons/talking-about-family/index.html`
- `seeguru/lessons/talking-about-weather/index.html`
- `seeguru/lessons/train-station/index.html`
- `seegurushcool/index.html`
- `speak-english-gulf/index.html`

**Workflow и проектные страницы:**
- `.github/workflows/see-guru-pages.yml`
- `.github/workflows/sync-wiki-once.yml`
- `website/index.html`

**Kernel services:**
- `src/kernel/services/notification-inbox-service.ts`
- `src/kernel/services/overview-hub-service.ts`

### Общие пути (52)

Общие пути требуют трёхсторонней проверки и сохранения обеих сторон там, где изменения независимы:

- `docs/graph.json`
- `docs/inventory.json`
- `docs/manifest.json`
- `docs/wiki/README.md`
- `docs/wiki/dev-checks.md`
- `docs/wiki/dev-reality-map.md`
- `docs/wiki/docs-health.md`
- `docs/wiki/docs-inventory.md`
- `docs/wiki/research-google-spannercg.md`
- `docs/wiki/research-starnet-agent-station.md`
- `index.html`
- `package-lock.json`
- `robots.txt`
- `scripts/gen-wiki-site.mjs`
- `sitemap.xml`
- `src/components/AlertsTab.test.tsx`
- `src/components/BatchProcessingPanel.tsx`
- `src/components/DirectorPanel/RunTab.test.tsx`
- `src/components/MemoryPanel/MemoryPanel.tsx`
- `src/components/RolesPanel/PermissionMatrix.tsx`
- `src/components/WikiPanel/wiki-articles.ts`
- `src/components/WikiPanel/wiki-component-specs.ts`
- `src/components/WikiPanel/wiki-research-spannercg.ts`
- `src/components/WikiPanel/wiki-research-starnet.ts`
- `src/generated/wiki-checks.ts`
- `src/generated/wiki-coverage.ts`
- `src/generated/wiki-docs-health.ts`
- `src/generated/wiki-docs-index.ts`
- `src/generated/wiki-docs-inventory.ts`
- `src/generated/wiki-graph.ts`
- `src/kernel/services/assistant/assistant-service.test.ts`
- `src/kernel/services/cross-tab-lock-service.ts`
- `src/kernel/services/cross-tab-state.ts`
- `src/kernel/services/notification-inbox-service.test.ts`
- `src/kernel/services/orchestrator/mission-run.integration.test.ts`
- `src/kernel/services/orchestrator/run-history-service.test.ts`
- `src/kernel/services/project-graph/run-provenance-link-service.test.ts`
- `src/kernel/services/tool-pipeline/permission-middleware.ts`
- `src/kernel/utils/demo-mode.ts`
- `src/kernel/workers/memory.worker.ts`
- `website/publications/action-audit/index.html`
- `website/publications/agent-coordination/index.html`
- `website/publications/agent-permissions/index.html`
- `website/publications/agent-roles/index.html`
- `website/publications/event-journal/index.html`
- `website/publications/index.html`
- `website/publications/knowledge-graph/index.html`
- `website/publications/memory-context/index.html`
- `website/publications/multi-agent-team/index.html`
- `website/publications/research-to-action/index.html`
- `website/publications/self-verification/index.html`
- `website/publications/task-handoff/index.html`

Важно: 52 общих пути — это пересечение имён, а не 52 подтверждённых конфликтов. GitHub API сообщает mergeable=false; точный список конфликтных участков ещё требует merge-tree / локального git merge. Все 23 main-only пути должны остаться в итоговом дереве; это не означает, что нужно вручную копировать их в PR.


## Трёхсторонняя сверка общих путей — этап 1 (2026-12-24)

Сверены PR head `f7a9f29` с актуальными файлами `main`, а не только patch PR относительно merge-base.

### Уточнение по cross-tab-state.ts

Предварительное чтение patch относительно merge-base создавало впечатление, что PR удаляет `getRateLimit()`. Это неверно для конечных веток: blob SHA файла в `main` и PR head совпадает (`6dfc882ce2d98d23129ffe51dc774649e755ad4a`), метод присутствует в обеих версиях. Считать этот участок конфликтом или удалением API нельзя.

### Runtime / tests

- `src/kernel/services/cross-tab-lock-service.ts`: PR хранит в `_heldLocks` `resourceId`, `ttl`, `fencingToken`; main и PR имеют одинаковую реализацию `_releaseAllOwned()`, которая проверяет только `ownerId`. Рекомендация по сравнению owner + fencing token остаётся отдельным hardening-пунктом.
- `src/kernel/services/tool-pipeline/permission-middleware.ts`: подтверждено отличие PR `ctx.agentId ?? 'system'` от main `ctx.agentId`; нужна проверка поведения permission service для субъекта system.
- `src/kernel/services/assistant/assistant-service.test.ts`: PR добавляет большой набор тестов browser quarantine, revision-safe clear, fencing lease и сериализации browser mutations. Изменения следует сохранить и проверить на объединённом дереве.
- `src/kernel/services/orchestrator/run-history-service.test.ts`: PR добавляет тесты лимита артефактов (200), конкурентных сохранений, отката записи при ошибке индекса, восстановления существующей записи, защиты зарезервированного runId и удаления вытесненных записей.
- `src/kernel/utils/demo-mode.ts`: PR расширяет тип аргумента `isDemoKey`, позволяя передавать объект без id; логика распознавания demo provider сохраняется.
- `src/kernel/workers/memory.worker.ts`: PR оборачивает `oramaRemove` в `Promise.resolve(...).catch`, чтобы обрабатывать синхронный и асинхронный отказ одинаково.
- `src/components/MemoryPanel/MemoryPanel.tsx`: PR нормализует `metadata.source` к string перед merge импортируемых MemoryEntry; сохранить.
- `src/components/RolesPanel/PermissionMatrix.tsx`: PR безопасно сериализует неизвестное значение ошибки в лог; сохранить.
- `src/kernel/services/notification-inbox-service.test.ts`: PR заменяет mock-функции `getKv/setKv` на async methods; проверить совместимость с используемым fake database contract.
- `src/kernel/services/orchestrator/mission-run.integration.test.ts`: PR добавляет `listFailures` в тестовый history stub; сохранить, если интерфейс сервиса требует этот метод.
- `src/kernel/services/project-graph/run-provenance-link-service.test.ts`: PR приводит fake deps к типу конструктора через explicit cast; это маскирует структурное несоответствие в тестовом double и заслуживает отдельной проверки.
- `src/kernel/workers/memory.worker.ts` и тестовые файлы не были запущены в этой среде; это статический просмотр patch, не результат тестирования.

### Wiki и generated artifacts

- `src/components/WikiPanel/wiki-articles.ts`: PR добавляет `SPANNERCG_ARTICLE`, `STARNET_ARTICLE`, `AI_GRAPH_BUILDER_ARTICLE`, `COMPONENT_SPEC_ARTICLES` и новые статьи. В итоговом списке нужно сохранить также все массивы статей из обеих веток; не заменять весь corpus.
- `src/components/WikiPanel/wiki-component-specs.ts`, `wiki-research-spannercg.ts`, `wiki-research-starnet.ts`: новые/расширенные Wiki-материалы PR; сохранить их и проверить генерацию Wiki.
- `docs/manifest.json`, `docs/inventory.json`, `docs/graph.json`, `docs/wiki/README.md`, `dev-checks.md`, `dev-reality-map.md`, `docs-health.md`, `docs-inventory.md` и `src/generated/wiki-*.ts`: PR содержит новые показатели и записи Wiki. Эти файлы являются производными; после объединения следует запустить штатные генераторы из объединённого исходного корпуса, а не вручную выбирать одну из двух версий метрик.
- `src/generated/wiki-docs-index.ts`: PR patch не содержит изменений; не перезаписывать без необходимости.

### Website и зависимости

- 12 путей `website/publications/**/index.html` в PR представлены добавлением страниц публикаций. Сохранить страницы и проверить, что `website/index.html`, sitemap и workflow публикации ссылаются на корректные адреса.
- `index.html`: PR добавляет viewport-fit, theme-color и метаданные мобильного web app. Объединять с изменениями main без потери ни одной группы meta-тегов.
- `package-lock.json`: PR обновляет версии `dompurify` и `react-router-dom`, а также lock metadata. После разрешения всех изменений выполнить штатную установку в чистом окружении и проверить согласованность с `package.json`; lockfile не редактировать вручную.
- `scripts/gen-wiki-site.mjs`: вывод из предыдущего раздела подтверждён: сохранить SEO/JSON-LD из main и share assets/sitemap behavior из PR.

### Статус этапа

Проверены содержательные patch-участки общих путей, но не выполнено Git merge-tree и не получен реальный список конфликтных файлов. GitHub по-прежнему сообщает `mergeable=false`; тесты и сборка объединённого дерева не запускались. Изменения внесены только в audit branch.


### Проверка совпадения публикационных страниц между конечными ветками

Сравнены blob SHA для 10 из 12 общих HTML-путей `website/publications/**/index.html` на `main` и PR head. Все 10 проверенных файлов имеют одинаковый SHA в обеих ветках (включая общий индекс публикаций). Это не требует ручного разрешения содержимого для этих файлов. Проверку оставшихся двух файлов и всех остальных общих путей SHA продолжить отдельным этапом. Сами страницы присутствуют в обоих конечных деревьях, поэтому вывод patch относительно merge-base («добавлены в PR») не означает, что их нужно копировать поверх main.


## Трёхсторонняя сверка общих путей — этап 2: тесты и панели (2026-12-24)

Проверены оставшиеся содержательные patch-фрагменты общих путей.

### Assistant browser safety tests

`src/kernel/services/assistant/assistant-service.test.ts` добавляет крупный набор тестов, в том числе:
- v2 quarantine metadata и fail-closed обработка legacy marker;
- защита от очистки более новой revision quarantine marker;
- сериализация recovery и distributed fencing lease;
- отказ при истечении lease или недоступном distributed lock;
- сохранение browser page content за системной trust boundary;
- передача abort signal;
- отдельное явное approval для browser mutations, независимо от permission profile;
- обязательный persisted audit intent до dispatch;
- безопасное отображение target summary и отдельное подтверждение точного значения поля;
- screenshot event без помещения image data в model transcript;
- блокировка повторной мутации при неопределённом результате;
- cross-tab serialization и durable one-use approval claim без сохранения field contents.

Это критически важный защитный контур Assistant Browser Operator. Все эти тесты и соответствующую реализацию PR необходимо сохранить. Статический patch содержит около 1,164 добавленных строк в тесте; тесты не запускались в этой среде, поэтому фактический pass/fail неизвестен.

### Run history tests

`src/kernel/services/orchestrator/run-history-service.test.ts` добавляет проверки:
- лимита артефактов на запуск;
- параллельного сохранения и целостности индекса;
- rollback новой записи при ошибке индекса;
- восстановления существующей записи;
- защиты от зарезервированного runId;
- удаления вытесненных записей;
- продолжения сохранений после ошибки хранилища.

Сохранить. После merge выполнить эти тесты вместе с тестами самого RunHistoryService.

### Остальные тестовые и панельные изменения

- `src/components/AlertsTab.test.tsx`: меняет тестовый provider с `generic` на `slack`; сверить с текущими допустимыми provider values в AlertsTab и webhook contract.
- `src/components/DirectorPanel/RunTab.test.tsx`: типизирует `getCheckpoints` как `SessionCheckpoint[]`; корректное усиление тестового контракта.
- `src/components/MemoryPanel/MemoryPanel.tsx`: нормализует импортируемый `metadata.source` в string до merge. Сохранить, но проверить, что значение undefined/null допустимо и не превращается в нежелательную строку `"undefined"`/ `"null"`.
- `src/components/RolesPanel/PermissionMatrix.tsx`: сериализует неизвестный error через `String(e)` перед LOGGER.warn; безопаснее, чем передача произвольного объекта.
- `src/kernel/services/notification-inbox-service.test.ts`: fake DB заменяет mock-wrapped getKv/setKv на прямые async methods. Изменение тестовой реализации, не production API; сохранить только если fake соответствует контракту реальной БД.
- `src/kernel/services/orchestrator/mission-run.integration.test.ts`: добавляет `listFailures` в history stub; сохранить при соответствии интерфейсу RunHistoryService.
- `src/kernel/services/project-graph/run-provenance-link-service.test.ts`: добавляет cast через `unknown` к constructor deps. Это ослабляет compile-time проверку тестового double; отдельно проверить фактическую форму зависимостей, предпочтительно типизировать fake без двойного cast.
- `src/kernel/utils/demo-mode.ts`: `isDemoKey` теперь принимает `provider` и необязательный `id`; это расширение API для неполных ключей. Проверить call sites и тесты.
- `src/kernel/workers/memory.worker.ts`: `Promise.resolve(oramaRemove(...)).catch(...)` обрабатывает как синхронный throw, так и Promise rejection. Сохранить.

### Дополнительная проверка публикаций

Оставшиеся два файла из 12 `website/publications/**/index.html` ещё не были проверены по SHA. Для 10 ранее проверенных SHA совпадают между main и PR. До полного завершения инвентаря не делать вывод о всех 12.

### Статус

В этом этапе выполнено чтение patch и классификация изменений. Тесты, typecheck, build и Git merge-tree по-прежнему не запускались. Ветка audit — единственная изменённая ветка.


## Трёхсторонняя сверка общих путей — этап 3: Wiki и публикации

### Конечные версии совпадают

По blob SHA подтверждено полное совпадение main и PR head для:
- всех 12 путей `website/publications/**/index.html`;
- `docs/wiki/research-google-spannercg.md`;
- `docs/wiki/research-starnet-agent-station.md`;
- `src/kernel/services/cross-tab-state.ts`.

Для этих файлов нет содержательного расхождения между конечными ветками, даже если patch PR относительно merge-base показывает добавление/изменение.

### Wiki index и метрики различаются

Пять Markdown-страниц Wiki имеют разные конечные blob SHA и должны быть согласованы:
- `docs/wiki/README.md`: PR сообщает 491 материал против 480 в main; обновлены категории и добавлены ссылки/разделы.
- `docs/wiki/dev-checks.md`: PR содержит актуализированные показатели — 491 статья, 448 со ссылками на источники, 154 с тестами, 491 со связями и тегами, 267/280 панелей с документацией, 885 документов в инвентаре.
- `docs/wiki/dev-reality-map.md`: PR обновляет размер кодовой базы (3862 TS/TSX файла, 636,990 строк, 103 kernel services, 26 runtime dependencies, 885 документов, 491 статья).
- `docs/wiki/docs-health.md`: PR обновляет показатели и методику учёта панелей, ссылок README и статей без источников.
- `docs/wiki/docs-inventory.md`: PR обновляет инвентарь до 885 документов и разбивку по типам/языкам.

Это не следует разрешать механическим выбором main или PR. Показатели в этих документах производные от исходного дерева; после merge следует запустить генераторы и проверки из объединённого состояния. Перед этим проверить, что все новые статьи/документы PR и все изменения main вошли в исходный corpus. Цифры PR — данные на PR head, а не автоматически достоверные показатели будущего merge.

### Остальные 52 пути

Данный этап закрыл 12 публикационных HTML и 2 исследовательских Wiki-документа по SHA, а также пять Markdown-отчётов Wiki по patch. Полная проверка SHA всех 52 общих путей ещё не завершена. Фактический merge conflict list остаётся неизвестным до git merge-tree или реального пробного merge в Git-capable среде.


## Generated graph / inventory reconciliation — этап 4

Проверены blob SHA всех 9 общих JSON/generated artifacts:
- `docs/graph.json`
- `docs/inventory.json`
- `docs/manifest.json`
- `src/generated/wiki-checks.ts`
- `src/generated/wiki-coverage.ts`
- `src/generated/wiki-docs-health.ts`
- `src/generated/wiki-docs-index.ts`
- `src/generated/wiki-docs-inventory.ts`
- `src/generated/wiki-graph.ts`

Все 9 файлов имеют разные SHA между main и PR head. Следовательно, это не пустое расхождение patch: оба дерева содержат различные версии графа, inventory, manifest и сгенерированных страниц. Ручной выбор версии опасен потерей узлов/связей, документов или актуальных метрик.

Рекомендуемый порядок после получения объединённого исходного дерева:
1. Сохранить исходные документы и статьи из обеих веток.
2. Запустить штатные генераторы manifest/inventory/graph и Wiki generated pages.
3. Запустить docs health / coverage checks.
4. Проверить, что число узлов и связей, статьи, панели, маршруты и тесты согласованы с реальным деревом.
5. Закоммитить regenerated artifacts только после успешной проверки.

Генерация в этой среде не выполнялась. Сравнение SHA подтверждает различие файлов, но не определяет автоматически, какая сторона каждого отдельного узла/поля правильная. Требуется регенерация из merged source, не ручное слияние JSON.

### Актуальный статус проверки общих путей

- Полный список: 52 общих пути.
- Конечные SHA совпадают: `cross-tab-state.ts`, 12 publication HTML, 2 research Wiki markdown.
- Конечные SHA различаются: 9 graph/inventory/generated artifacts и 5 Wiki markdown reports.
- Остальные исходные файлы и конфигурационные пути проверяются отдельными этапами.
- Фактические Git conflicts, typecheck, unit tests, integration tests и build merged tree не подтверждены.


## Three-way review of remaining application/configuration paths — stage 5

### `index.html`: retain both branches' independent additions

The final blobs differ:
- main: `f61f5fda1ffd04aed337b7157303ccc72baa4cf8`
- PR head: `41b15a0ec539e83f6742bf560927eaa302e9eaa5`

main contains the SEO block: description, canonical URL, Open Graph and Twitter metadata. PR contains the PWA/share additions:
- `viewport-fit=cover`, theme-color and Apple web-app metadata;
- `manifest.webmanifest` and `icons/app-icon.svg` references;
- `share.css` and deferred `share.js`.

The referenced PR files were fetched and confirmed to exist:
- `public/share.js`
- `public/share.css`
- `public/manifest.webmanifest`
- `public/icons/app-icon.svg`

Vite copies the `public/` assets to the build root, matching the relative URLs used by the root `index.html`. Merge policy: preserve the main SEO block and all PR PWA/share additions; keep the existing CSP intact and validate the built output and GitHub Pages base path after merge. This file requires a content-level combined resolution.

### Lockfile / dependency alignment

`package.json` and `package-lock.json` both differ between branches. PR package.json and lockfile agree on the PR dependency declarations:
- `dompurify`: `^3.5.2` (main declares `^3.4.12`);
- `react-router-dom`: `^7.18.6` (main declares `^7.15.0`);
- new `pdfjs-dist`: `5.4.394`.

PR lockfile resolves `dompurify@3.5.2`, `react-router@7.18.6`, and includes `pdfjs-dist@5.4.394`. It also updates `es-toolkit` from 1.49.0 to 1.53.1. These are coordinated package/lockfile changes; do not combine package.json from one branch with the lockfile from the other. Prefer PR's package declarations and matching lockfile unless subsequent dependency/security review finds a concrete issue.

Compatibility item to resolve: project `engines.node` is `>=22.0.0`, while the lockfile's `pdfjs-dist@5.4.394` declares Node `>=20.16.0 || >=22.3.0`. That leaves Node 22.0–22.2 inside the project's declared range but outside this dependency's declared range. Either raise the project minimum to >=22.3.0 or select a compatible pdfjs-dist version; confirm intended deployment/runtime Node version before finalizing. No npm install or build was run here.

### Remaining panel/runtime source files

- `src/components/MemoryPanel/MemoryPanel.tsx`: final main and PR blob SHA are identical (`a3d8a17347c51f519820b624f39d4693604707ca`). The PR patch against merge-base shows the metadata.source normalization, but it is already present in main's final tree; no final-branch conflict or manual resolution is needed.
- `src/components/RolesPanel/PermissionMatrix.tsx`: PR changes only the warning payload from raw `e` to `e instanceof Error ? e.message : String(e)`. Keep the safer serialization; the user-facing notification already extracts and bounds the message.
- `src/kernel/utils/demo-mode.ts`: PR widens `isDemoKey` input to require provider while allowing id to be absent. Retain only with call-site/typecheck confirmation on the merged tree.
- `src/kernel/workers/memory.worker.ts`: PR wraps Orama removal in `Promise.resolve(...).catch(...)` and retains a synchronous try/catch. This handles both sync throws and async rejection; retain.

### Identical sitemap and robots

Final SHA matches across main and PR:
- `robots.txt`: `a1e8de20969eddb820e3c6b4a8c748655f1e18bf`
- `sitemap.xml`: `ea1155e2f456188a04d2af42b85d5e60336cff28`

No content-level resolution is needed for these files.

### Stage 5 outcome

- Reviewed: root index, lockfile/package declaration alignment, robots, sitemap, MemoryPanel, PermissionMatrix, demo-mode, memory worker, and existence of all PWA/share assets referenced by PR index.
- Combined resolution required: `index.html`.
- Coordinated branch selection required: `package.json` + `package-lock.json` (PR pair, with Node engine compatibility follow-up).
- Identical final content: `robots.txt`, `sitemap.xml`, `MemoryPanel.tsx`.
- Retain PR source changes: PermissionMatrix logging, demo-mode input widening, memory worker rejection handling, subject to merged-tree tests.
- No merged-tree build, npm install, typecheck, or test run has been performed. The actual Git merge conflict list remains unverified.


## Three-way review of remaining tests and panel support — stage 6

### Test files whose final blobs already match

The following PR patches are already represented identically in the main final tree; SHA comparison confirms no final content divergence:
- `src/components/AlertsTab.test.tsx`: both final SHA `2022280b5e2d7733e1f67e05bfc4036dabb255fa`. The Slack provider fixture change is already in main.
- `src/components/DirectorPanel/RunTab.test.tsx`: both final SHA `d0835ccb3a5de95b5e0804373ff7f46dd803cd57`. The explicit `SessionCheckpoint[]` type for getCheckpoints is already in main.
- `src/kernel/services/orchestrator/mission-run.integration.test.ts`: both final SHA `c598223ce01d647ac1a3c845fb4f8b33d44c3ecb`. The history stub's `listFailures` method is already in main.

### Test files with actual final divergence

- `src/kernel/services/notification-inbox-service.test.ts`: main SHA `9b7e80d5062261f1f6c3ebf4f95d69bf1662fe8a`; PR SHA `4c887774f4f7c50eed3bd1cf9d4735d26469a326`. PR replaces `vi.fn(async ...)` wrappers for fake DB `getKv`/`setKv` with direct async functions. This is a test-double implementation change only. Retain if the test is not asserting mock call counts/arguments and the service relies only on the async KV contract; run the test after merge.
- `src/kernel/services/project-graph/run-provenance-link-service.test.ts`: main SHA `059ccdd9cd02381316c0b713f4d0e4696ed6069d`; PR SHA `51c56ed0feecdc53c99fd4ea56ae89a1ea8e1227`. PR adds `deps as unknown as ConstructorParameters<typeof RunProvenanceLinkService>[0]` at two construction sites. This suppresses structural type checking of the fake dependencies. Do not accept the cast as a preferred resolution without verifying the fake's exact shape against the constructor contract; better to update fakeDeps to satisfy the declared dependency type.

### Stage 6 outcome

- 5 test files checked by final SHA and patch.
- 3 are already identical across main and PR; no manual merge resolution required.
- 2 differ; one is a fake DB implementation adjustment, one weakens a test's type contract via double cast.
- No tests were executed in this environment.


## Wiki corpus and batch panel reconciliation — stage 7

### `src/components/WikiPanel/wiki-articles.ts`

Final SHA differs:
- main: `a75992ab90960db8a11ab44b3ad1db24142ade44`
- PR: `8de070d6b83ebbcd919033bb72d830190ba30599`

A slug-level comparison of inline article objects found:
- main: 131 inline slugs;
- PR: 133 inline slugs;
- no main-only slugs;
- two PR-only slugs: `wikilinks`, `theme-warm-paper`;
- no duplicate slugs within either inline corpus.

The PR also imports additional article collections/constants, including Component Registry specs and research/graph-builder articles. The separate `wiki-component-specs.ts` file contains six unique spec slugs:
- `component-spec-ses`
- `component-spec-role-stochastic-search`
- `component-spec-concept-blending`
- `component-spec-kgd-ek`
- `component-spec-topic-research-system`
- `component-spec-agent-presence`

The PR's SES/Role Stochastic Search source files referenced by these cards were fetched successfully from the PR tree (session notes, contracts, runner and panel). These are navigation/evidence cards, not substitutes for their original specifications. Merge policy: preserve the full article corpus from both branches, include all six component-spec cards and their imports, then run Wiki integrity checks for unique slugs, resolvable sources, related links and known panel coverage. Do not replace the entire array with either branch's copy.

### `src/components/BatchProcessingPanel.tsx`

Final SHA differs:
- main: `ba5a81e78fb61af61a473fda4eb142cf2efb1100`
- PR: `c62bbdf9c51f8fae83d23614f199cd15c33be406`

The PR changes cancellation from an unscoped `cancelJob()` call to `cancelJob(runningJobId)`, and returns early when no job is active. This narrows cancellation to the currently tracked job and avoids sending an empty cancellation. Retain the PR's targeted cancellation. During merged-tree validation, verify the service signature and that the cancel control cannot leave a stale active-job UI state.

### Stage 7 outcome

- Wiki inline article slug inventory: 131 main / 133 PR; PR adds two inline slugs and imports six component-spec cards.
- No duplicate inline slugs found in either version.
- Batch cancellation should use the PR's explicit job ID.
- Wiki source/cross-link integrity and panel cancellation tests remain to be run on the merged tree.


## Wiki research module SHA verification — stage 8

The final blobs for the following research article modules match exactly between main and PR head:
- `src/components/WikiPanel/wiki-research-spannercg.ts`: `4fba06d1c4a2d5b6ad03f092676da30b86d8fe4f`
- `src/components/WikiPanel/wiki-research-starnet.ts`: `d0cc5ff99fc8b24b5316f6644cc8368c49782128`
- `src/components/WikiPanel/wiki-research-imports.ts`: `d15586021e0c91e06ff1cf758171dc24a0782ad1`

Although the PR patch shows the first two as newly added relative to the common base, the final main tree already contains the exact same blobs. No manual content resolution is needed for these three modules. The Wiki article registry still differs because PR changes its imports/array and adds the two inline articles plus six component-spec cards, as recorded in stage 7.



## Assistant safety tests, run-history tests and permission middleware — stage 9

### `src/kernel/services/assistant/assistant-service.test.ts`

Final SHA differs: main `15a3a9773d1bc97a6be2bcedb4bdc5856ce7bff7`; PR `84959452775702fe8e970e293cddd3e3dd9e9c08`. PR expands the file from 22,453 to 81,914 characters and adds browser safety coverage. The additions exercise:
- v2 quarantine marker inspection and fail-closed handling of legacy markers;
- revision-safe clearing so an older observation cannot clear a newer marker;
- same-tab mutation serialization and distributed fencing;
- expired/missing lock fail-closed behavior;
- preservation of trust boundaries for browser page content;
- abort propagation and explicit approval independent of permission mode;
- audit intent persistence before browser mutation;
- exact-value field approval;
- screenshot UI events without image bytes in the model transcript;
- blocking repeated mutation after an uncertain outcome;
- cross-tab lock behavior and durable one-use approval claims without storing field contents.

These tests protect the browser operator's security boundary and should be preserved. They have not been run in this environment; merged-tree validation must run the full assistant service test and related browser-use tests.

### `src/kernel/services/orchestrator/run-history-service.test.ts`

Final SHA differs: main `b88b63c4567813cf202166c37fd41c94d44c418f`; PR `ce50f9d9c87b6f66cc64109653bde397dcf6cbc9`. PR adds coverage for artifact count limits, concurrent index writes, rollback of a new record after index failure, restoration of an existing record, reserved runId protection, eviction cleanup and continued writes after storage failure. The fake database adds `deleteKv`; getKv is now a direct async function, while setKv remains a mock for failure injection. Retain the coverage and verify the fake implements the real storage contract. Run the RunHistoryService and mission-run integration tests after merge.

### `src/kernel/services/tool-pipeline/permission-middleware.ts`

Final SHA differs: main `adbce6fe0d2bf6220cbcfdc4b799cb80e6b67cdc`; PR `3da877cdd3faf489fe6547c0d8aeb01965ece055`.

The key semantic difference is not just a fallback value:
- main short-circuits to allow for a missing agent identity when the authorization service returned allow;
- PR continues to `permissionService.evaluate(ctx.agentId ?? 'system', action, resource)`, so the system identity is also checked by the permission service.

This gives the system/service actor a second permission gate instead of treating authorization-service allow as sufficient. Prefer the PR behavior if `system` is a supported permission principal and its policy is explicitly defined. Add/verify tests for missing agentId with authorization allow, permission allow/ask/deny, plus ordinary agent behavior and read-only tools. Do not merge this semantic change without verifying the configured system-principal policy; otherwise a safe request may be unexpectedly blocked or a policy may be accidentally permissive.

### Stage 9 outcome

- Preserve PR's expanded browser safety test suite and run-history failure/rollback tests.
- Prefer PR's second permission check for the `system` principal, contingent on explicit policy and test coverage.
- No test execution or runtime policy validation has occurred in this environment.


## Distributed lock fencing and cross-tab state — stage 10

### `src/kernel/services/cross-tab-lock-service.ts`

Final SHA differs: main `8bca5a53c42ab0ac6b32afecc7d8192c6d5f0ac5`; PR `655cb2f0355f532436dca300df175f5a53491a0f`.

PR improves the held-lock bookkeeping by retaining each lock's `fencingToken`, returns the parsed `LockRecord`, records fencing tokens on acquire/re-entry, and starts heartbeat for the re-entry path. This supports the intended fencing/heartbeat lifecycle and should be retained.

A remaining issue exists in both final versions: `_releaseAllOwned()` still deletes the persisted record after checking only `existing.ownerId === this._ownerId`. The regular release/heartbeat paths compare fencing tokens, but unload cleanup does not. A stale held-lock entry could therefore delete a newer lock record if the same owner ID has acquired a later fencing token. Recommended merged implementation: require both ownerId and the exact held `info.fencingToken` to match before deleting the DB record. Add a regression test where the same owner ID's lock is replaced with a newer fencing token before unload cleanup. This is an additional hardening recommendation, not a fix already present in PR.

### `src/kernel/services/cross-tab-state.ts`

Final SHA is identical on main and PR: `6dfc882ce2d98d23129ffe51dc774649e755ad4a`. The PR patch relative to merge-base appears to remove `getRateLimit`, but the final main and PR files are byte-identical and the method is present in both. This is a patch-history artifact, not a final-tree difference. No manual resolution is required.

### Stage 10 outcome

- Retain PR fencing-token tracking and heartbeat re-entry handling.
- Add the unload cleanup fencing-token comparison as a merged-tree hardening change.
- `cross-tab-state.ts` is identical at both branch tips; no merge action required.
- Regression tests remain unrun.


## Coverage checkpoint — all 52 shared paths reviewed

The complete intersection inventory contains 52 shared paths. Across stages 1–10 and the earlier Wiki/generated-artifact stages, each shared path has now been reviewed by final blob SHA, PR patch, or both:

- 12 publication HTML files: final SHA identical.
- 2 research Markdown documents: final SHA identical.
- 5 Wiki Markdown reports: final content differs; regenerate derived metrics after source reconciliation.
- 9 graph/inventory/generated artifacts: all final SHA differ; regenerate from merged sources.
- Remaining 24 application, test, runtime and root configuration paths: reviewed individually. Some final blobs are identical despite PR patches relative to merge-base; the genuine divergent files and their recommended resolution are recorded above.

This is a content-level path reconciliation, not a Git merge simulation. A shared pathname is not automatically a merge conflict, and different final blob SHA is not automatically a conflict either. The exact conflict list still requires Git's three-way merge algorithm (`git merge-tree` or an equivalent Git-capable checkout).

### Mergeability / CI boundary

The PR remains a draft and the target branch has not been changed by this audit. The earlier GitHub comparison showed `mergeable: false` / `mergeable_state: dirty`, but the exact Git conflict set has not been returned by the available GitHub connector. The combined commit-status endpoint returned no status entries for either the PR head or the recorded main head; this is not evidence that a merged-tree build passes.

No merge, rebase, cherry-pick, force-push, PR update, npm install, build, typecheck, unit test or integration test was performed. The only writes were audit documentation commits to `audit/pr57-merge-trial`.

### Remaining blockers before a safe merge

1. Produce a real three-way merge result in a Git-capable environment and enumerate actual conflicted paths.
2. Resolve `index.html` by combining main SEO metadata with PR PWA/share setup.
3. Keep PR `package.json` and `package-lock.json` aligned, and resolve the Node >=22.0.0 vs pdfjs-dist >=22.3.0 compatibility gap.
4. Merge Wiki source corpus from both branches; regenerate graph/inventory/manifest/generated Wiki files from the merged source.
5. Apply the recommended cross-tab unload fencing-token comparison and verify permission policy for the `system` principal.
6. Restore strict typing in the provenance-link test fake rather than relying on a double cast.
7. Run dependency install, typecheck, targeted tests, full test suites as practical, Wiki integrity/health checks, and production build on the merged tree.

**Conclusion:** path-level review is complete; merge readiness is not. Do not merge PR #57 based solely on this audit. Keep main and PR head unchanged until the actual merge-tree and merged-tree validation are available.


## PR-head CI failure investigation — stage 11

### Workflow evidence

Fetched workflow runs for PR head `f7a9f29850056dc2c20938f10d67b0d8ac140d4e`:
- CI run `51623947680` (run 3566): completed with failure.
- CI run `51623964955` (run 3567): cancelled.
- CI run `51614050034` (run 3565): reported failure at workflow level, but all 30 returned jobs have conclusion `success`; this inconsistency is unresolved.
- KGD Focused Tests run `51614049857` (run 1740): success.

In run 3566, type-check/lint, build, security audit, browser sidecar unit tests, presence tests, dependency graph check, circular dependency check, test coverage and multiple unit-test shards succeeded. One shard failed:
- job: `Full Unit Tests (components-a)`
- job id: `159568168908`
- result: 95 test files passed, 2 failed; 535 tests passed, 2 failed (537 total).

### Two failing tests and their cause

1. `src/components/DebateLive/DebateLive.comprehensive.test.tsx` — `SpeakerNode > renders agent name and role`.
   - Fixture: `node.id = 'agent-1'`, `node.label = 'Agent A'`.
   - Assertion expects `Agent A`.
   - PR changed `SpeakerNode` to prefer `resolveAgentIdentity(node.id).displayName` whenever it is not `UNKNOWN_AGENT_LABEL`, rather than preferring the explicit topology label.
   - PR also changed the test's agent-identity mock to provide `UNKNOWN_AGENT_LABEL`, but its resolver still derives `Agent 1` from the id. The new component therefore renders `Agent 1`, and the old assertion fails.
   - This is a genuine test/behavior contract mismatch introduced by the PR's identity-precedence change. Decide the intended contract: preserve explicit `node.label` when supplied, or update the fixture/mock and expected result to the canonical identity name. Do not merely suppress the assertion.

2. `src/components/DebateRuntimePanel/DebateRuntimePanel.comprehensive.test.tsx` — `SessionOverviewTab > renders topology and agent states`.
   - Fixture includes agent IDs `a1` and `a2`; test expects `screen.getByText('a1')`.
   - PR changed the panel to render the resolved display name in the agent-state list and also resolves the thinking-agent label. The test mock returns the raw id as displayName, so `a1` now appears in more than one UI location; Testing Library correctly rejects the non-unique `getByText` query.
   - This is a stale selector after a deliberate rendering change. Prefer asserting the intended human-readable identity using a realistic resolver mock, or scope the assertion to the agent-state list / use an appropriate all-elements query if duplicate visible text is intentional.

### Recommended correction

Treat these two tests as PR-introduced regressions in the validation suite, not as merge conflicts:
- Clarify the product contract for topology `node.label` versus canonical agent identity before changing `SpeakerNode`.
- Make the identity mocks return realistic canonical labels for `agent-1`, `a1` and `a2`.
- Assert labels within the correct UI region so the same identity appearing in a thinking indicator and state list does not create a false failure.
- Rerun the two comprehensive test files, then the `components-a` shard and full CI.

The exact failure output was read from job log `159568168908`. No test or product source was modified as part of this investigation.

### Stage 11 outcome

- Root cause of both failing tests is localized to PR changes in `SpeakerNode.tsx` and `SessionOverviewTab.tsx`, paired with outdated identity mocks/assertions.
- PR-head CI has broad success across build, typecheck/lint, security and sidecar jobs, but is not green because the component test shard fails.
- The workflow-level failure of run 3565 despite all 30 returned jobs succeeding remains an observability inconsistency; do not treat it as a confirmed test failure.


## Isolated merge-tree execution attempt — stage 12

A temporary workflow `.github/workflows/pr57-merge-tree-audit.yml` was added to `audit/pr57-merge-trial` to run Git 2.x `git merge-tree --write-tree --messages refs/remotes/origin/main f7a9f29850056dc2c20938f10d67b0d8ac140d4e` in a GitHub-hosted runner. The workflow was intended to produce the exact three-way merge result without changing either source branch or creating a merge commit.

The workflow file commit was `89358dd2a10075c2c3f7b535d8c475a78435231a`. No workflow run was returned for that commit by the available GitHub Actions run lookup (push, default event or workflow_dispatch). The temporary workflow was therefore removed rather than leaving an unverified CI entry in the audit branch. Removal commit: `159df64f5d80622b148da576b91770635f7397fb`.

**Result:** the runner did not execute through the available integration, so no merge-tree output or authoritative conflict list was obtained. The temporary workflow file is absent from the branch now. No source branch, PR head, main ref or merge state was changed.

### Updated readiness conclusion

The path-level review and PR-head CI failure diagnosis are complete. A real Git merge-tree remains the outstanding technical prerequisite; the GitHub file/commit connector alone does not provide a local Git process, and the attempted Actions handoff did not start. Do not infer conflict paths from the 52 shared pathnames or from `mergeable: false`.
