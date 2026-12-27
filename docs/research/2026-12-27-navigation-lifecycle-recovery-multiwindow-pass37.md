# Navigation Lifecycle, Recovery & Multi-Window Consistency — Pass 37

Дата: 2026-12-27  
Ветка аудита: `main`  
Режим: read-only аудит и архитектурная спецификация. Runtime-код не изменялся.

## 1. Цель

Определить, как будущий Workbench и шестипространственная навигация переживают:
- аварийное закрытие или перезагрузку вкладки;
- несколько одновременно открытых окон;
- конкурирующее изменение WorkSession;
- отключение/удаление плагина или доменного объекта;
- обновление версии приложения и миграцию IndexedDB;
- потерю BroadcastChannel или временную недоступность IndexedDB.

Workbench — UI-состояние. Он не заменяет доменные хранилища чатов, дебатов, проектов, задач и запусков.

## 2. Проверенные текущие механизмы

| Механизм | Наблюдение в исходниках main | Значение для Workbench |
|---|---|---|
| CrossTabStateSync | BroadcastChannel `provider-state-sync`, localStorage storage-event fallback, heartbeat, sync request/response, tab timestamp tracking | Есть инфраструктура уведомлений, но её текущие сообщения не покрывают Workbench |
| CrossTab messages | Типы: circuit-breaker/rate-limit/error invalidation, sync, heartbeat, debate, key, kernel, chat-session, settings | Нет workbench-tab/work-session invalidation contract |
| CrossTab lifecycle | Явный start, защита от повторного start, destroy закрывает channel, listeners и timers | Новые подписки должны иметь симметричный lifecycle |
| DistributedLockService | Dexie transaction-backed locks, TTL, heartbeat, fencingToken, beforeunload best-effort release | Полезен для коротких эксклюзивных операций; не является хранилищем состояния |
| Lock resources | Типы ограничены debate, chat, config, settings, keys | Workbench/WorkSession lock resource пока не объявлен |
| Unload cleanup | beforeunload release best-effort; TTL — страховка | Нельзя полагаться на unload для сохранения последнего UI-состояния |
| Visibility | useVisibilityInterval приостанавливает polling в скрытой вкладке | Восстановление после возвращения должно делать refresh/reconcile, а не считать таймер точным |
| Dexie schema | Единый DEXIE_VERSION_DEFS, latest schema version 46 | Добавление Workbench таблиц требует additive version bump и полной схемы |
| Migration guard | validateMigrationChain предупреждает о пропавших таблицах и логирует изменения индексов | Guard — диагностика, а не автоматическое доказательство корректности миграции |
| Migration tests | Проверяются порядок версий, наличие таблиц и отсутствие удаления таблиц между соседними версиями | Нужны отдельные тесты реального upgrade с сохранением Workbench записей |
| SessionManager | Chat/debate lifecycle и records принадлежат отдельным stores | Восстановление Workbench не должно создавать, архивировать или менять доменные сессии |

## 3. Ключевые пробелы

1. **Нет Workbench persistence contract.** В проверенных файлах нет WorkbenchTab/WorkSession repository.
2. **Нет межоконной синхронизации Workbench.** Текущий CrossTabStateSync не передаёт события вкладок Workbench.
3. **Нет конфликтоустойчивой модели WorkSession.** Не найден контракт revision/CAS для общего набора UI-вкладок.
4. **Нельзя полагаться на beforeunload.** Асинхронная запись может не завершиться при аварийном закрытии.
5. **Локальный lock не равен транзакционной модели WorkSession.** Lock service не объявляет Workbench resource; fencing token нужно проверять на стороне записи, иначе устаревший владелец может попытаться записать после takeover.
6. **Миграционный guard ограничен.** Он обнаруживает удаление таблиц и изменения индексов, но не гарантирует семантическую совместимость записей.
7. **Heartbeat не является истиной о доступности окна.** Сон устройства, throttling и заморозка фоновой вкладки могут задерживать heartbeat.
8. **Не определена стратегия восстановления повреждённой/неполной UI-записи.** Доменные данные должны оставаться независимыми.

## 4. Предлагаемая модель владения

- **Browser tab instance:** уникальный случайный instanceId на каждую открытую вкладку браузера.
- **WorkbenchTab:** одна UI-точка открытия feature/object; стабильная identity, не зависит от browser instance.
- **WorkSession:** именованная/автоматически сохранённая раскладка Workbench tabs.
- **WorkSessionRevision:** монотонная версия записи для обнаружения конфликтов.
- **Domain object:** авторитетная запись в своём доменном store; Workbench хранит только typed ref.
- **Recovery snapshot:** безопасный компактный снимок UI-состояния, не полный экспорт приложения.

Не использовать один ID одновременно для browser tab, Workbench tab, WorkSession и доменной сессии.

## 5. Persistence и crash recovery

### Правила записи

1. Сохранять изменения Workbench по событиям (open/close/reorder/focus/pin), а не только при закрытии окна.
2. Использовать короткий debounce для объединения частых UI-изменений.
3. Критические переходы (создание/закрытие/перемещение tab) фиксировать транзакционно в Dexie.
4. Запись содержит revision и updatedAt; update выполняется через compare-and-swap.
5. Сохранение не зависит от beforeunload/pagehide; unload используется только как best-effort сигнал.
6. Последняя подтверждённая Dexie revision — источник истины после перезапуска.
7. Незавершённая запись не должна приводить к удалению предыдущего валидного snapshot.

### Восстановление при старте

1. Открыть приложение по текущему URL.
2. Проверить готовность/доступность Dexie и версию схемы.
3. Загрузить последнюю валидную WorkSession revision.
4. Проверить schemaVersion и выполнить миграцию UI metadata, если требуется.
5. Сопоставить текущий URL с сохранённой WorkbenchTab identity.
6. Повторно разрешить feature, object ref, plugin availability и permissions.
7. Активировать вкладку; остальные восстановить лениво.
8. Если запись повреждена — сохранить исходную запись для диагностики, открыть текущий URL в минимальном режиме и не трогать доменные stores.
9. Не повторять незавершённые tool actions, approvals, mutations или provider calls автоматически.

## 6. Multi-window consistency

### Источник истины

Dexie является источником истины для сохранённых WorkSession и WorkbenchTab metadata. BroadcastChannel/storage event — только сигнал об изменении; получатель перечитывает актуальную запись из Dexie.

### Сообщение invalidation

Рекомендуемый payload:
- schemaVersion;
- eventId;
- senderInstanceId;
- workSessionId;
- recordId или typed ref;
- revision;
- operation: created/updated/deleted;
- timestamp.

Не передавать полный title/snippet/content, chat history, secrets, credentials, tool inputs или permissions snapshots.

### Поведение окон

- Если другое окно изменило неактивную вкладку — обновить локальную проекцию после чтения Dexie.
- Если другое окно закрыло текущую вкладку — показать мягкое состояние «закрыта в другом окне» и выбрать следующую доступную вкладку; не удалять доменный объект.
- Если изменён активный tab route — не делать неожиданный forced navigation без явного правила синхронизации.
- Если revision локального окна устарела — перечитать запись и разрешить конфликт; не выполнять blind overwrite.
- При отсутствии BroadcastChannel использовать storage-event fallback, но всегда сверять revision с Dexie.
- После возвращения из background/visibility hidden выполнить reconcile с Dexie; не считать пропущенные уведомления невозможными.

## 7. Конфликтная политика

Рекомендуется **optimistic concurrency с CAS**, а не безусловный last-write-wins.

1. Каждая WorkSession имеет revision.
2. Клиент читает revision N и пытается записать N+1 только если актуальная revision всё ещё N.
3. При конфликте клиент перечитывает свежую запись.
4. Независимые операции (например, изменение разных tabs) можно объединить по стабильным tab IDs и operation log, если это не меняет порядок неожиданным образом.
5. Конфликт активной вкладки/порядка/закрытия не разрешать молча: применять детерминированное правило и сохранять conflict metadata.
6. Fencing token обязателен для lock-protected write path; проверка должна быть в той же транзакции, что и запись.
7. Если безопасное слияние невозможно — сохранять актуальную серверно-локальную revision и показывать восстановимую конфликтную запись, не теряя обе версии.

Не применять lock на каждое нажатие/фокус. Для Workbench предпочтительнее CAS; lock использовать только для редких эксклюзивных операций (миграция/repair/compaction), если CAS недостаточно.

## 8. TTL, heartbeat и жизненный цикл окна

- Heartbeat показывает наблюдаемую активность, но не доказывает, что окно умерло.
- Не удалять WorkSession или WorkbenchTab по пропуску heartbeat.
- Lease/lock expiry означает только право на takeover операции, не удаление пользовательских данных.
- Учитывать browser throttling и sleep/wake: перед takeover перечитать Dexie и проверить fencing token.
- При закрытии окна release — оптимизация; TTL/fencing — страховка.
- При HMR и размонтировании сервисов освобождать listeners/timers/channel; повторный start не должен создавать дубли.

## 9. Миграции и совместимость

- Workbench tables добавлять отдельной новой Dexie schema version, сохраняя все прежние таблицы.
- Миграция должна быть additive и идемпотентной.
- Сначала мигрировать metadata и refs; не перемещать доменные записи в Workbench.
- Хранить schemaVersion у WorkSession, а не полагаться только на DB version.
- Для неизвестной будущей версии открыть приложение в read-only recovery mode, не перезаписывать неизвестные поля.
- Проверять upgrade на реальной старой базе с fixtures, включая пустые, частичные и повреждённые записи.
- Миграция UI не должна требовать миграции chat/debate/project stores, если их схемы не меняются.
- Сохранять исходный snapshot до успешной проверки новой записи.

## 10. Удаление и недоступность

- Удалённый domain object превращает Workbench tab в unavailable reference; вкладка остаётся закрываемой.
- Отключённый plugin сохраняет стабильную feature identity и deep link с disabled/unavailable state.
- Permission revoked проверяется повторно; ранее открытый tab не является постоянным разрешением.
- Повреждённая Workbench запись может быть изолирована в recovery queue; не удалять её автоматически.
- Очистка старых WorkSessions — отдельная пользовательская операция/retention policy, никогда не каскадное удаление доменных данных.

## 11. Тестовая матрица

1. Изменение tab сохраняется до закрытия окна; после аварийного завершения восстанавливается последняя подтверждённая revision.
2. beforeunload не является единственным механизмом сохранения.
3. Два окна меняют разные tabs — изменения объединяются без потери.
4. Два окна одновременно меняют одну WorkSession — CAS обнаруживает конфликт.
5. Устаревший writer с прежним fencing token не может записать после takeover.
6. BroadcastChannel недоступен — storage fallback + Dexie reconcile дают согласованное состояние.
7. Уведомление потеряно — возвращение окна из background приводит к reconcile.
8. Heartbeat пропущен из-за sleep — данные не удаляются.
9. Закрытие tab в одном окне корректно отображается в другом.
10. Удаление domain object не удаляет историю и не ломает Workbench recovery.
11. Отключение plugin сохраняет deep link и unavailable state.
12. Dexie upgrade сохраняет все прежние таблицы и записи.
13. Повторный запуск migration не дублирует/не портит записи.
14. Повреждённая WorkSession не блокирует открытие текущего URL.
15. Неизвестная schemaVersion не перезаписывается старым клиентом.
16. Workbench restore не создаёт/не возобновляет автоматически chat/debate/task/run.
17. Перезапуск не повторяет незавершённые tool actions или approvals.
18. Visibility resume обновляет stale revisions.
19. HMR/destroy очищает timers, channels и listeners.
20. Удаление WorkSession не удаляет domain objects.
21. Cross-tab сообщения не содержат secrets или content payloads.
22. Permission revocation между сохранением и восстановлением блокирует открытие.

## 12. План внедрения (не разрешение на реализацию)

1. Утвердить WorkSession/WorkbenchTab schema и CAS policy.
2. Добавить отдельный Dexie repository и additive migration.
3. Реализовать save-on-change и recovery checkpoint.
4. Добавить revision/CAS и тесты конкурентной записи.
5. Добавить Workbench invalidation message в CrossTabStateSync.
6. Добавить reconcile на visibility resume и при фокусе окна.
7. Добавить deleted/disabled/forbidden/corrupt recovery states.
8. Проверить migration на старых базах.
9. Подключить шесть workspace и Search Center.
10. Включить через feature flag; сравнить recovery/consistency с прежним UI.

## 13. Критерии приёмки

- [ ] Workbench state хранится отдельно от domain lifecycle.
- [ ] Последняя подтверждённая запись переживает аварийное закрытие.
- [ ] beforeunload не является обязательной точкой сохранения.
- [ ] Dexie — источник истины; межоконные сообщения — invalidation.
- [ ] CAS обнаруживает конфликтные записи.
- [ ] Fencing token проверяется атомарно с защищаемой записью.
- [ ] Отсутствие heartbeat не удаляет данные.
- [ ] Visibility resume выполняет reconcile.
- [ ] Миграции additive, идемпотентны и проверяются на старых базах.
- [ ] Неизвестная schemaVersion не перезаписывается.
- [ ] Disabled/deleted/forbidden refs восстанавливаются честно.
- [ ] Workbench cleanup не удаляет доменные объекты.
- [ ] Secrets и content payloads не передаются через cross-tab messages.

## 14. Решения, требующие утверждения

1. CAS как основная стратегия WorkSession write concurrency — рекомендуется.
2. Dexie как единственный источник истины для Workbench, BroadcastChannel только invalidation — рекомендуется.
3. Автоматический checkpoint после каждого значимого изменения плюс ручные именованные WorkSessions — рекомендуется, но retention требует отдельного решения.
4. При конфликте одной вкладки предпочитать безопасный conflict state, а не молчаливое last-write-wins — рекомендуется.
5. Cross-device sync не входит в локальный v1; multi-window означает окна/вкладки одного браузерного профиля.

## 15. Ограничения аудита

Проверены CrossTabStateSync, CrossTab contracts, DistributedLockService и tests, Dexie schema version definitions, migration guard/tests, visibility hooks и SessionManager tests. Это аудит исходников, не запуск полного набора тестов и не реальный multi-window browser test. Выводы относятся к проверенным файлам main; отсутствие Workbench contract в них не доказывает отсутствие любых экспериментальных прототипов вне проверенного пути.
