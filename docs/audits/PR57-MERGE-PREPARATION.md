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
