# Navigation State & History Contract — Pass 36

Дата: 2026-12-27  
Область: read-only аудит навигации, истории браузера, UI state и доменных сессий. Runtime-код не изменялся.

## 1. Цель

Согласовать четыре независимых уровня состояния:
1. **Browser history** — последовательность URL и переходов Back/Forward.
2. **Navigation state** — активное пространство, feature, маршрут и безопасные query-параметры.
3. **Workbench state** — открытые UI-вкладки, активная вкладка, порядок, закрепление и восстановление.
4. **Domain lifecycle** — чаты, дебаты, проекты, задачи и запуски; ими владеют соответствующие доменные сервисы.

Эти уровни связываются стабильными ссылками и событиями, но не объединяются в одну запись или универсальную «сессию».

## 2. Проверенные факты текущей реализации

| Область | Факт в main | Следствие |
|---|---|---|
| Router | `AppLayout` использует `useLocation/useNavigate`; `AppRoutes` объявляет маршруты через React Router | Browser history уже является механизмом URL-переходов |
| Навигация | Sidebar handler вызывает `navigate(path)` без `replace` | Обычные переходы добавляют history entry |
| Redirects | `Navigate to=...` для legacy routes использует `replace` | Старый URL заменяется каноническим, не оставляя лишний шаг назад |
| Breadcrumbs | `Breadcrumbs` строит крошки из pathname и вызывает `navigate(crumb.path)` | Переход по крошке добавляет запись; модель крошек эвристическая |
| Route normalization | `normalizeAppRoute` только обрезает пробелы и нормализует ведущий slash | Нет canonicalization query, alias, object ref или history policy |
| UI preferences | Zustand persist, key `super-agents-ui-prefs`, version 4; сохраняются тема, layout, collapsed/pinned sidebar, recent commands и локальные prefs | Активный маршрут и Workbench tabs там не хранятся; не расширять этим ключом часто меняющийся список вкладок |
| Chat/debate | `SessionManagerService` создаёт/загружает/архивирует/удаляет доменные chat/debate записи в отдельных store | Это доменная сессия, не UI work session |
| ChatDock | Список docks, minimized/open state — локальный React state; максимум 5 docks | ChatDock не является общим Workbench и не переживает remount как durable tabs |
| Assistant navigation | `AssistantNavigationService.open` отправляет запрос UI и ждёт явного подтверждения; timeout трактуется как неуспех | Ассистент не должен считать переход завершённым до подтверждения UI |
| Mobile navigation | BottomNav содержит 5 фиксированных маршрутов и использует обычный `navigate` | Требует отдельного согласования с шестью workspace, но не меняет доменную историю |
| Search | Search Center `/search` в предыдущем аудите не зарегистрирован | Его будущие query/history правила должны быть частью общего контракта |

## 3. Архитектурные инварианты

- URL — адрес текущего представления, но не контейнер полного состояния приложения.
- Browser history не является долговременным хранилищем Workbench и не должна содержать каждый ввод символа, hover или изменение локального фильтра.
- Workbench tab не равен browser history entry: повторное открытие существующей вкладки может активировать её без создания дубликата.
- Закрытие UI-вкладки не удаляет чат, дебат, проект, задачу, run или документ.
- Удаление доменного объекта не должно молча удалять history entry; при Back/Forward объект повторно разрешается и отображает честный unavailable/deleted state.
- Domain session IDs остаются доменно квалифицированными; UI WorkSession не подменяет SessionManager.
- Все повторные открытия и Back/Forward заново проверяют доступность и права. Исторический URL не является разрешением.
- Навигация ассистента считается успешной только после подтверждения UI.
- Не сериализовать в URL секреты, содержимое чатов, snippets, tool inputs, approval payloads или большие объектные данные.

## 4. Рекомендуемая history policy

| Действие | History policy | Причина |
|---|---|---|
| Переход в другое workspace/feature | push | Пользователь ожидает Back к предыдущему месту |
| Открыть конкретный объект из списка | push | Объект — отдельная адресуемая точка |
| Открыть вкладку, уже открытую в Workbench | активировать существующую; URL обновить согласованно без дубликата Workbench tab | Не плодить UI-вкладки |
| Переключить существующую Workbench tab | push только если смена представления должна быть отдельным шагом браузерной истории; иначе replace по выбранной модели shell | Не дублировать историю автоматически |
| Изменить текст поискового запроса | не создавать history entry на каждый символ; локальное состояние | Избежать history spam |
| Применить фильтр поиска | replace или локальное состояние; решение единообразно для Search Center | Back не должен проходить по каждому клику фильтра |
| Открыть preview объекта | push, если preview имеет собственный URL и должен закрываться Back | Восстановить прежний список/scroll |
| Закрыть preview | Back, если preview был открыт push; иначе явная навигация с replace | Не создавать лишний шаг |
| Legacy redirect | replace | Не оставлять старый URL как промежуточный шаг |
| Исправить trailing slash/alias/canonical route | replace | Канонизация не является пользовательским действием |
| Восстановить маршрут после перезагрузки | не добавлять дополнительную запись; использовать текущий URL | Не дублировать стартовую позицию |

Точная политика переключения Workbench tabs должна быть утверждена до реализации: глобальная history на каждый tab switch может сделать Back непредсказуемым, а replace-only может лишить ожидаемого возврата.

## 5. Back/Forward state machine

При каждом изменении location:
1. Прочитать pathname, query и hash.
2. Разрешить alias/redirect к каноническому маршруту; техническая канонизация использует replace.
3. Разрешить feature и, если присутствует, typed ObjectRef.
4. Проверить доступность, permissions и revision.
5. Сопоставить route с workspace/tab owner.
6. Активировать существующую Workbench tab либо создать её по стабильной identity policy.
7. Обновить active workspace, active tab и breadcrumbs.
8. Восстановить безопасный view context (например, scroll anchor), если он сохранён.
9. Если объект недоступен — показать recoverable unavailable state с сохранением исходного ref.
10. Не менять domain lifecycle только потому, что пользователь нажал Back/Forward.

Back/Forward — входящие события навигации. Они не должны порождать второй push для того же URL.

## 6. Модель состояния

### BrowserLocationState
- pathname (canonical path)
- safe query params
- hash/anchor
- navigation entry key (router-owned)
- resolved featureId
- optional ObjectRefV1
- resolution status

### WorkbenchState (отдельное Dexie-хранилище, проект Pass23/31)
- schemaVersion
- activeWorkspaceId
- activeTabId
- ordered tabs
- safe per-tab context refs
- lastActivatedAt
- recovery metadata

### WorkSession
- id, title, timestamps
- ordered tab IDs and active tab ID
- optional named checkpoint
- migration/schema version

### DomainSession
- существующие chat/debate/project/task/run records и их собственные stores
- Workbench хранит только typed references, не копирует payloads

## 7. Восстановление после перезагрузки

Приоритет восстановления:
1. Текущий валидный URL определяет активный экран.
2. Workbench repository загружает список сохранённых tabs и порядок.
3. Если URL соответствует уже сохранённой вкладке — активировать её.
4. Иначе создать/восстановить route tab по canonical identity.
5. Восстановить только безопасные UI prefs и view context.
6. Lazy-load активную панель; фоновые tabs не обязаны монтироваться.
7. Проверить объект/плагин/permission заново.
8. Не восстанавливать секреты, содержимое tool approval или незавершённые небезопасные действия.

Если IndexedDB недоступна/повреждена, приложение должно открыть URL и показать ограниченный режим без потери доменных данных.

## 8. Конфликты и гонки

- **Два окна/вкладки браузера:** Dexie — источник истины для Workbench; межвкладочная синхронизация передаёт только IDs, refs и revisions. Не пересылать полный tab payload или content.
- **Одновременное изменение одной WorkSession:** использовать revision/CAS или last-write policy с явным конфликтным статусом; не молча перетирать более новую запись.
- **Удаление объекта при открытой вкладке:** пометить tab unavailable, сохранить исходную identity, дать закрыть/перейти к владельцу; не удалять историю.
- **Плагин отключён/удалён:** route сохраняется, панель показывает unavailable/disabled и безопасные метаданные; не превращать это в generic 404.
- **Маршрут неизвестен:** NotFound с безопасными предложениями; не подменять неизвестный route на Dashboard автоматически.
- **Back во время незавершённого действия:** навигация не отменяет и не подтверждает tool action автоматически; действие управляется своим approval/lifecycle.
- **Асинхронная загрузка панели:** поздний результат старого route не должен перезаписать активный экран; использовать route identity/generation guard.

## 9. Scroll и transient view state

- Сохранять scroll по route/tab только если это полезно и безопасно; ключ — canonical route + object ref + tab identity.
- Back из preview восстанавливает прежний список и его scroll.
- Не сохранять scroll для эфемерных/секретных экранов и больших canvas, пока нет отдельного snapshot contract.
- Фокус восстанавливается на логичный элемент после Back/Forward; модальные окна/диалоги не должны оставлять focus trap после смены маршрута.
- Hash anchors поддерживаются отдельно от object refs.

## 10. Совместимость с шестью workspace

Workspace switcher — навигация по шести стабильным корневым назначениям, не шесть независимых браузерных историй. Активная вкладка может принадлежать другому workspace; при переключении workspace политика должна быть однозначной: либо показывать его last-active tab, либо home route. Не смешивать active workspace и last visited route.

Рекомендуемый default:
- переключение workspace — push;
- при входе активировать last-active tab этого workspace, если он ещё доступен;
- если нет — открыть workspace home route;
- Back возвращает предыдущее workspace/view;
- mobile switcher и desktop sidebar используют один resolver/policy.

## 11. Тестовая матрица

1. Push navigation: A → B; Back возвращает A; Forward возвращает B.
2. Redirect legacy → canonical использует replace; Back не возвращает legacy URL.
3. Alias canonicalization не создаёт дополнительный history entry.
4. Breadcrumb navigation и Sidebar navigation соблюдают единую policy.
5. Browser Back/Forward не вызывает повторный push.
6. Reload deep link восстанавливает тот же feature/object.
7. Reload при наличии Workbench tabs восстанавливает tabs и активную вкладку без дубликатов.
8. Deleted object открывается как unavailable, не как пустой экран/404.
9. Disabled plugin route остаётся адресуемым и объясняет недоступность.
10. Переключение workspace восстанавливает last-active tab или home согласно контракту.
11. Search typing не засоряет browser history.
12. Search preview Back возвращает query, filters и scroll.
13. ChatDock закрытие не удаляет ChatSession; закрытие Workbench tab не удаляет domain record.
14. Back не меняет статус task/run/debate.
15. Assistant navigation подтверждается только после реального перехода UI.
16. Два окна не теряют обновления Workbench tabs; stale revision выявляется.
17. Async panel load после смены маршрута не заменяет новый экран.
18. Permission revoked между созданием history entry и Back — повторная проверка запрещает раскрытие.
19. IndexedDB недоступна — route остаётся открываемым, UI сообщает о неполном восстановлении.
20. Mobile и desktop дают одинаковую семантику Back/Forward.

## 12. Этапы внедрения (только план)

1. Зафиксировать history policy и понятия BrowserLocation / WorkbenchTab / WorkSession / DomainSession.
2. Добавить read-only route transition instrumentation без изменения поведения.
3. Покрыть текущие push/replace/redirect сценарии тестами.
4. Утвердить Workbench Dexie schema и resolver contract.
5. Добавить безопасное восстановление active tab.
6. Добавить cross-tab invalidation/CAS.
7. Подключить Search Center и preview semantics.
8. Подключить workspace last-active tab policy.
9. Добавить disabled/deleted/permission-revoked recovery states.
10. Запустить за feature flag; сравнить старую и новую навигацию; переключать default только после отдельного согласования.

## 13. Критерии приёмки

- [ ] Browser history, Workbench state и domain lifecycle остаются разными слоями.
- [ ] Push/replace policy документирована и едина для Sidebar, breadcrumbs, mobile и assistant navigation.
- [ ] Back/Forward не порождает дублирующие history entries.
- [ ] Deep links переживают reload.
- [ ] Workbench tabs переживают reload независимо от domain session stores.
- [ ] Закрытие UI tab не удаляет domain object.
- [ ] Deleted/disabled/forbidden objects показывают корректные recovery states.
- [ ] URL не содержит secrets/content payloads.
- [ ] Cross-tab updates обнаруживают stale revisions.
- [ ] Six workspace используют единый navigation resolver.
- [ ] Search preview и filters восстанавливаются предсказуемо.
- [ ] Runtime migration обратима и feature-flagged.

## 14. Неутверждённые решения

1. Должен ли каждый Workbench tab switch создавать browser history entry, или переключение tabs использует replace?
2. Workspace switch должен открывать last-active tab или всегда workspace home?
3. Нужен ли per-tab scroll restoration в первой версии?
4. Сохранять ли отдельные named WorkSessions вручную, автоматически или оба варианта?
5. Какая стратегия конфликтов между окнами: CAS с конфликтом или last-write-wins с предупреждением?

## 15. Ограничения аудита

Проверены актуальные исходники main для AppLayout/routes, route normalization, plugin panel routes, UI preferences, SessionManager, command palette hook, breadcrumbs, BottomNav, ChatDock и assistant navigation. Полный e2e прогон не выполнялся. Наличие React Router не означает, что все history semantics уже покрыты тестами. Workbench implementation отсутствует в проверенных файлах и остаётся проектируемой системой, а не существующей функцией.
