<!-- АВТОСГЕНЕРАЦИЯ: файл создан scripts/gen-wiki-docs.mjs из корпуса Wiki (src/components/WikiPanel). Не редактировать вручную. -->

# UX/usability-аудит компонентов ai-os-new

> Раздел: **Аудиты проекта** · Статус: documented · Теги: исследования, project-audit, superagents-os

Источники: `docs/research/sources/ai-os-new-ux-audit.md`

# UX/usability-аудит компонентов ai-os-new

Дата: 2026-11-25
Объект: `C:\Users\deda donik\Desktop\projects\myproject25112026\ai-os-new-main` (локальный снимок без `.git`).
Режим: **только чтение**. Проект не изменялся; npm/build/tests/git не запускались.

Метод: прямой разбор ChatPanel + параллельные read-only explore-аудиты по направлениям:
Debate UI, Memory/Knowledge UI, Agents/Assistant/Team UI, Settings/Keys/Providers/Export.
Ожидаются ещё три направления: навигация/shell, сессии/автономия, админ/диагностика.

## Сквозные темы

1. **Доступность точечная, но не системная.** Есть role=alert, aria-pressed, FocusScope в отдельных модалках, но повсеместно: кликабельные `div` без `role`/`tabIndex`/Enter, отсутствующие `aria-label`, unnamed toggles, нет видимого `:focus-visible`, нет live regions.
2. **Опасные действия без подтверждения.** Массовые approve/reject, сброс прав всех ролей, импорт без превью, удаление команд через кнопку «Details».
3. **Потеря контекста ошибок.** Короткие toasts, `String(e)`, silent `catch {}`, только последняя ошибка в diagnostics.
4. **I18n-дыры.** Хардкод английского, плейсхолдеры в en/ru, 16 табов без ключей, смешанные языки в export/import.
5. **Плотность интерфейса.** Фиксированные сайдбары/поиск, стек настроек над вводом, микрошрифты и 18×18 цели в матрице прав.

## 1. Chat

Сильные стороны:
- `ChatMessagesSection.tsx:47-78` — виртуализация и autoscroll только если пользователь не ушёл вверх.
- `ChatInputArea.tsx:81-92` — Enter/Shift+Enter + IME guard; `:66-79` оптимистичная очистка и восстановление при ошибке.
- `ChatSidebar.tsx:227-237,280-288` — клавиатурные группы/сессии; `ChatPanel.tsx:95-107` deep-link `?session=`.

Проблемы:
- Два поиска: глобальный `MessageSearchPanel` и in-chat `ChatSearchBar` (`ChatPanel.tsx:528-546`).
- Две одинаковые иконки Search в `ChatHeader.tsx:82-97`, 7 иконок подряд.
- Стек ключей/моделей/агента/системного промпта над textarea; фиксированные 280 + 320 ширин ломают узкие экраны.
- `ChatInputArea.tsx:220-237` — цена/контекст прямо в `<option>`, нет поиска модели.
- `ChatPanel.tsx:256-260` — toast 3 c; `ChatDiagnosticsBlock` только последняя ошибка.
- Textarea отключён во время отправки (`ChatInputArea.tsx:306`).
- Sidebar search только по загруженным сессиям (`ChatSidebar.tsx:43-53`).
- Virtualized list/listbox без `aria-activedescendant`, нет переноса фокуса, нет reduced-motion.

MVP: единый поиск с переключателем области + Ctrl/Cmd+F; overflow-меню в хедере; collapsed model/key summary; черновик во время отправки; постоянная панель ошибок с retry/copy; a11y-проход.

## 2. Debates

Сильные стороны: error alert `DebatePanel.tsx:439-449`, log role, skeleton aria-busy, status `DebateLivePanel.tsx:156-169`, labelled icon buttons `DebateSessionHeader.tsx:192-239`, валидация формы `DebateSetupWizard.tsx:63-64`, stream dedup `DebateRuntimePanel.tsx:159-234`, autoscroll `DebateChat.tsx:35-41`, polling останавливается в скрытой вкладке `usePolling.ts:3-56`.

Проблемы:
- **P1** Replay не работает после reload: `DebateReplayPanel.tsx:33-54` читает только in-memory timeline; restore clone назван `common.retry` (`DebatePanel.tsx:390-398`).
- **P1** Кликабельные div/span без роли/клавиатуры: `DebatesManagerPanel.tsx:313-322,576-594`, `DebateReplaySidebar.tsx:51-54`, `DebateSessionCard.tsx:35`.
- **P1** `TabBarSection.tsx:24-54` без tablist/tab/aria-selected, дубль «Return to Active».
- **P1** `DebateChat.tsx:37-41` всегда скроллит вниз, нет followLatest.
- **P1** Replay-иконки только `title`, Speed slider без имени, нет aria-pressed (`DebateReplayControls.tsx:54-106,117-159`).
- **P1** `DebateReplayTypes.ts:113-126` stepBackward вызывает processNext в auto; `:19` fake checksum.
- **P1** Raw `String(e)` в `DebateRuntimePanel.tsx:323-327`, `DebatePanel.tsx:346-360`.
- **P1** Хардкод английского в StrategyBuilder/DebatesManager/DebateChat/Replay.
- P2: silent Dexie errors, stale getAllSessions, Save/Deploy дубль, VotePanel aria-pressed, нет reduced-motion, мелкий текст, «completed» включает failed/cancelled.

MVP: aria+keyboard pass; followLatest; i18n error codes; починить stepBackward и подпись Replay; Save/Deploy Roadmap; читаемость/reduced motion.

## 3. Memory / Knowledge

Сильные стороны: debounce+AbortController `MemoryPanel.tsx:124,162,169`, role=list `:500`, tablist `CollectionTabs.tsx:27-35`, честный coverage `WikiPanel.tsx:483-540`, TOC/wikilinks/sources `WikiArticleView.tsx:38-249`, memoized graph `VisGraph.tsx:66-118`, legend/tooltips `KnowledgeGraphView.tsx:25-82`, Escape/dialog `CrystalProposeModal.tsx:69-93`, evidence `CrystalCard.tsx:123-178`, visible-tab polling `ResearchEnginePanel.tsx:52`, text alternative `UniversalGraphPanel.tsx:305-371`, highlight/debounce/200 limit `MessageSearchPanel.tsx:28-459`.

Проблемы:
- **High** Canvas-графы без текстовой/клавиатурной альтернативы: `VisGraph.tsx:188-200`, `MemoryGraph.tsx:230-241`, `JunctionGraph.tsx:53`, `GraphWorkbenchPanel.tsx:470-475`.
- **High** Кликабельные div: `CrystalCard.tsx:50-58`, `LensSelector.tsx:147-152`, `JunctionList.tsx:71-75`, `SessionCard.tsx:58-68`, `SynthesisPanel.tsx:225-233`, `brain-pages.tsx:105-119`.
- **High** Результаты Wiki-Brain search некликабельны: `brain-search.tsx:77-98`.
- **High** Кастомные модалки без dialog/aria-modal/Escape: `CrystalVaultPanel.tsx:377-475`, `LensEditorModal.tsx:55-79`.
- Med-High: нет aria-live в статусах/ошибках; silent `catch {}` в `KnowledgeGraphTab.tsx:24-26`, `CitationGraphTab.tsx:23-25`, `ResearchReportTab.tsx:25-27`, `brain-graph.tsx:35-37`, `brain-pages.tsx:93-95`; разрушительные действия без подтверждения `SessionCard.tsx:114-134`, `FederatedMemoryPanel.tsx:384-404`.
- Med: filter без aria-pressed, i18n typo `Фбаты`→`Дебаты` в `viz/ProvenancePath.tsx:12`, Top-5 без пагинации, MemoryCenter hits некликабельны, Synthesize disabled без объяснения.

MVP: P0 интерактивная семантика и live regions; P0 текстовая альтернатива графов по образцу UniversalGraphPanel; P1 модалки через ModalShell, подтверждения, кликабельные результаты; P2 i18n/адаптивные сетки.

## 4. Agents / Assistant / Team

Сильные стороны: `AgentsPanelView.tsx:282-347` поиск и role=group/aria-pressed, `:419-475` empty states; `AgentsPanelContainer.tsx:168-189` focus restore + Escape, `:445-449` read-only Profile + отдельный Edit, `:352-369` двухшаговое подтверждение; `AgentDetailPanel.tsx:152-186` tablist/tabpanel; `ModalShell.tsx:18-36`; `PermissionMatrix.tsx:615-883` tri-state/coverage; `TeamChat.tsx:101-106` честный баннер про симуляцию; `ToolApprovalLayer.tsx:12-33` deny-by-default; `AssistantPanel.tsx:278-457` hint chips/streaming/busy/cancel.

Критичные проблемы:
- `TeamsTab.tsx:470-488` кнопка «Details» вызывает `handleDeleteTeam` и имеет `aria-label='Delete team …'` — просмотр команды удаляет её.
- `ApprovalsPanel.tsx:400-409` Approve/Reject all для high-risk без подтверждения/undo.
- `AgentTasksPanel.tsx:220-233` создаёт approval с `riskLevel:'high'`, тут же разрешает его как APPROVED из `ui:direct:tasks` — обход HITL, хотя `AssistantPanel.tsx:389` обещает подтверждения.
- `AgentDetailPanel.tsx:473,494-503` массовые approve/reject без подтверждения, причина по умолчанию «No justification».

High: `RoleEditorModal.tsx:696-726` Cancel теряет изменения; i18n плейсхолдеры в `en/agents.ts`, `ru/agents.ts`; `sidebar-tabs.tsx:4-21` 16 табов без ключей → raw keys; `PermissionMatrix.tsx:123-129` All/None меняет права всех ролей без подтверждения, `:268` native alert; `AgentConfigTab.tsx:184-216` `prompt()` + span onClick.

A11y: нет :focus-visible во многих файлах; вложенные интерактивные `<tr role=button>`; clickable div; нет live regions; кастомные модалки без FocusScope/Escape; `ModalShell.tsx:36` без aria-labelledby; неподписанные чекбоксы; ConfirmDialog autoFocus на опасной кнопке; color-only индикаторы; микротаргеты 18×18.

MVP: one-line fix Details; убрать prompt(); подтверждения для массовых/опасных действий; глобальный :focus-visible; семантика кнопок; live regions и aria-labelledby; dirty-guard; починить i18n; интерактивные action chips; typing indicator.

## 5. Settings / Keys / Providers / Export-Import

Сильные стороны: FocusScope/role=dialog в `AddKeyModal.tsx:271-275`, `VaultSettingsModal.tsx:121-129`; provider auto-detect `:107-119`; alias+duplicate check `:65-84,208-235`; bulk import progress `BulkImportStep.tsx:30-253`; tablist/search/deep-link `SettingsPanel.tsx:59-84,652-723`; role=switch и numeric validation `settings-shared.tsx:86-174`; destructives confirms `SettingsPanel.tsx:268-336`; roving tabindex `ProviderManagerView.tsx:245-276`; plaintext warning role=alert `:134-166`; AES-GCM export и честный `importSupported=false` `ExportImportPanel.tsx:457-526`.

Проблемы:
- **High** `VaultSettingsModal.tsx:147-163` passphrase fields только placeholder; error без role=alert.
- **High** `settings-shared.tsx:86-96` + General/Advanced/Alerts: все Toggles с `ariaLabel='Toggle setting'`.
- **High** `ExportImportPanel.tsx:731-750` скрытый file input без видимой focusable кнопки — клавиатурой импорт недоступен.
- Med-High: `AddKeyModal.tsx:223-235` Save&Close пропускает verifyKey; plaintext banner без кнопки Vault.
- Med: SettingsPanel tabs без roving tabindex/стрелок и неверный aria-labelledby; Escape игнорируется в полях AddKeyModal; backdrop закрывает модалки без подтверждения; обязательный 3-й шаг без моделей; AlertsTab неподписанные поля; ConfigInput label без htmlFor; импорт без превью/conflict confirm; export password min 4 vs vault 8; expandable rows кликабельные div; 60+ невалидных CSS `var(--1px solid var(...))`; поиск настроек только по label.
- Low: смешанные языки export/import; ChatAdminPanel error ✕ без aria-label, Delete All активен при 0 сессиях; StepDots без aria-current.

MVP: обязательные ariaLabel/htmlFor/live; видимая кнопка Choose File; единая проверка ключа; вход в Vault рядом с plaintext warning; ARIA tabs; Escape/backdrop; пропуск пустого шага моделей; подтверждение импорта и пароль ≥8; fixing CSS.

## 6. Сессии / автономия / непрерывность

Сильные стороны: `MessageSearchPanel.tsx:131-137` debounce 200 мс и `<mark>` подсветка (`:28-43`), `aria-label` и чекбоксы в `<label>` (`:276-291`), ограничение 200 результатов (`:455-459`); `SessionHubPanel.tsx:189` сортировка закреплённых, `:154-168` превью, `:459-481` переходы по связям, `:536-547` подтверждение удаления; `ChatSessionsManagerPanel.tsx:163-176` группы Pinned/Active/Archived; `DirectorPanel/RunTab.tsx:112-122` честный прогресс (плановые/внедрённые/ошибки раздельно), `:284-305` чекпоинты с cursor+временем; `AutonomyPanel.tsx:60-106` polling с очисткой; `DocsHealthPanel.tsx:49-106` AbortController; `WikiPanel.tsx:190-230` настоящие кнопки и мобильное меню; `SessionBindingsPanel.tsx:126-146` семантическая таблица.

Проблемы:
- **ВЫСОКАЯ** `DirectorPanel/RunTab.tsx:284-305` — чекпоинты read-only `<li>`, нет действия «восстановить/продолжить». Ядро continuity сломано: чекпоинт создаётся, но не используется.
- **ВЫСОКАЯ** `RunTab.tsx:341-360` — история прошлых прогонов некликабельна, нельзя открыть/переиграть сессию.
- **ВЫСОКАЯ (a11y)** Кликабельные `div`/`span` без `role`/`tabIndex`/`onKeyDown`: `SessionHubPanel.tsx:349-356,460-481`, `ChatSessionsManagerPanel.tsx:258-266`, `AutonomyPanel.tsx:268-331`, `DebateReplaySidebar.tsx:51-66`.
- **ВЫСОКАЯ (a11y)** `outline:'none'` в `SessionHubPanel.tsx:43,101` и `ChatSessionsManagerPanel.tsx:34`.
- **СРЕДНЯЯ** ~100 вхождений невалидного CSS `border: 'var(--1px solid var(--border-X))'` вместо `1px solid var(--border-X)`; границы молча не рисуются.
- **СРЕДНЯЯ** Хардкод английского/техдеталей в UI: `SessionHubPanel`, `ChatSessionsManagerPanel`, `AutonomyPanel`, `DebateReplay*`, `WikiPanel` (включая «Статья не найдена» в RU-окружении).
- **СРЕДНЯЯ** `MessageSearchPanel.tsx:471-543` — результаты поиска не ведут к сообщению/сессии.
- **СРЕДНЯЯ (a11y)** Glyph-only кнопки плеера `|◀ ◀ ▶ ⏹` без `aria-label` (`DebateReplayControls.tsx:54-106`), прогресс без `role="progressbar"` (`:163-186`, `RunTab.tsx:183-192`).
- **СРЕДНЯЯ** Баннеры error/notice без `role="alert"`/`aria-live` (`AutonomyPanel.tsx:216-225`, `MessageSearchPanel.tsx:242-253`, `DocsHealthPanel.tsx:179-193`).
- **СРЕДНЯЯ (продуктовая)** `AUTONOMOUS_PROGRESS.md` и `docs/sessions` доступны только как Markdown/вики; нет UI с фазой/блокерами/последним чекпоинтом.
- **НИЗКАЯ** Фильтры без `aria-pressed`/`aria-selected`; поиск сессий только по title/tags, без preview/ID.

MVP: P0 кнопка «Восстановить» у чекпоинта (контракт в `stores/directorController.ts:22-25`) и клик по строке истории; P0 единый `ClickableRow` + `:focus-visible`; P1 i18n; P1 массовая правка CSS-границ; P1 aria-label/progressbar/live regions; P2 deep-link из поиска и мини-виджет прогресса.

Essential: `DirectorPanel/RunTab.tsx`, `stores/directorController.ts`, `AutonomyPanel.tsx`, `SessionHubPanel.tsx`, `ChatSessionsManagerPanel.tsx`, `MessageSearchPanel.tsx`, `DebateReplayPanel.tsx`, `DebateReplayControls.tsx`, `DebateReplaySidebar.tsx`, `SessionBindingsPanel.tsx`, `DocsHealthPanel.tsx`, `WikiPanel/WikiPanel.tsx`, `variables.css`, `AUTONOMOUS_PROGRESS.md`.

## 7. Админ / настройки / диагностика / SRE

Сильные стороны: модальные окна с focus trap, restoreFocus, Escape, scroll lock (`AddKeyModal.tsx:263-275`, `VaultSettingsModal.tsx:55-61`, `useConfirm.tsx:33-95`, `ModalShell.tsx:18-30`); глобальный видимый фокус и `prefers-reduced-motion` (`panels.css:4768-4770`, `base.css:271-293`); ошибки с `role="alert"` (`SettingsPanel.tsx:605-630`, `HealthPanel.tsx:385-413`); подтверждения через `useConfirm` (`SettingsPanel.tsx:268-289,315-336`); polling останавливается в скрытой вкладке (`usePolling.ts:3-50`); `useDeferredValue` и пустые состояния в ChatAdminPanel; единая статусная лексика вместо цветовых названий (`status-vocabulary.ts`).

Проблемы:
- **ВЫСОКАЯ** Откат конфигурации без подтверждения: `ConfigHistoryView.tsx:184-211` — один клик перезаписывает текущий конфиг, нет undo/озвучивания.
- **ВЫСОКАЯ** SRE auto-fix и выполнение рекомендаций без подтверждения: `SREHeader.tsx:13-45` (role=switch без имени), `SREAgentPanel.tsx:134-150,214-226` — автозапуск через 500 мс.
- **ВЫСОКАЯ** Парольная форма хранилища: `VaultSettingsModal.tsx:147-163` — только placeholder, ошибка без `role="alert"`/`aria-describedby`, нет показа пароля.
- **ВЫСОКАЯ** `ConfirmDialog.tsx:54-56` ставит фокус на опасную кнопку → Enter сразу подтверждает удаление; `ModalShell.tsx:36` без доступного имени.
- **ВЫСОКАЯ** Удаление вебхука без подтверждения, ошибка сохранения только в консоль: `AlertsTab.tsx:75-92,238-260`.
- СРЕДНЯЯ: ARIA-паттерн вкладок нарушен (`SettingsPanel.tsx:674-722`, `:811-813`); дубли переключателей телеметрии/автообновления (`GeneralTab.tsx:203-222`, `AdvancedTab.tsx:335-358`); мелкий текст и контраст ~4.1:1 (`AuditLogView.tsx:164-166,313-361`, `variables.css:4,149`); статус только цветом (`SystemHealthPanel.tsx:105-129,139-174`); SVG оценки ключа без `role`/имени и нерабочая ссылка `href="#"` (`DiagnosticsTab.tsx:24-41,106-127`); фиксированные сетки 4/8 колонок без адаптива (`PerformanceProfilerPanel.tsx:103,155`, `HealthPanel.tsx:420-422,459-466`); «Delete All» рядом с «Delete selected» (`AdminToolbar.tsx:126-161`); переход в чат через `document.getElementById('chat-tab')?.click()` (`:277-280`).
- НИЗКАЯ: нет единого UI «system manifest» (только build/version); хардкод английского в `SettingsPanel.tsx:121,124,397-559` и `DiagnosticsTab.tsx:43-127`.

MVP: подтверждения через готовый `useConfirm` для `ConfigHistoryView`, `AlertsTab`, SRE auto-fix; убрать `autoFocus` с опасной кнопки, фокус на «Cancel»; передать `ariaLabel` в Toggle/SREHeader, `aria-labelledby` в ModalShell, `<label htmlFor>` и `role="alert"` для Vault/Alerts; починить вкладки (id, стрелки, roving tabindex, aria-labelledby); `role="status"` для асинхронных результатов; поднять мелкий шрифт и заменить `--slate-500`; адаптивные сетки; убрать дубли настроек и расширить поиск; реальные href вместо `#`.

Essential: `SettingsPanel/*`, `ProviderManager/VaultSettingsModal.tsx`, `AddKeyModal/*`, `SREAgentPanel/*`, `AuditLogView.tsx`, `ConfigHistoryView.tsx`, `SystemHealthPanel.tsx`, `HealthPanel/*`, `DiagnosticPanel.tsx`, `KeyTable/DiagnosticsTab.tsx`, `PerformanceProfilerPanel.tsx`, `ChatAdminPanel/*`, `ConfirmDialog.tsx`, `ModalShell.tsx`, `useConfirm.tsx`, `Common/usePolling.ts`, `styles/{base,panels,variables}.css`.

## 8. Навигация / шелл / дашборд / графы

Сильные стороны: skip-link и подписанные элементы шапки (`AppLayout.tsx:172-194,224,229-261,276-315`), хлебные крошки; секции сайдбара — настоящие `role="button"` + `tabIndex={0}` + `aria-expanded` + Enter/Space, пункты — `<button>` с `aria-current` (`Sidebar.tsx:215-240,264-281`), статус с `role="status" aria-live`; защита от дублей nav-id в dev (`route-registry.tsx:43-58`); BottomNav с `aria-label`, `aria-current`, 44px тач-целями и safe-area; глобальный `:focus-visible` и `prefers-reduced-motion` (`base.css:271-299`); командная палитра с нечётким поиском, недавними, ↑↓/Enter/Esc и подсказками (`CommandPalette.tsx:24-42,227-241,290-315,343-365,469-532`); дашборд с демо без ключа и алертами `role="alert"`; «Рабочий стол» с быстрым запуском и Escape; `UniversalGraphPanel` с доступным списком узлов вместо canvas; `GraphWorkbenchPanel` с фильтрами/сбросом/пустыми состояниями; 404 с поиском вместо тупика.

Проблемы:
- **ВЫСОКАЯ** Свёрнутый сайдбар теряет доступные имена: при `isCollapsed` текст скрыт, `title` только у `planned`, lucide-иконки без имени (`Sidebar.tsx:264-301`).
- **ВЫСОКАЯ** Canvas графов недоступен с клавиатуры: `VisGraph.tsx:120-165,188-199` — пустой div без role/имени/tabIndex, опция `keyboard` не включена; то же в `NavGraphPanel.tsx:69-78`, `GraphStudioPanel.tsx:553-578`, `KnowledgeGraphView.tsx:96-105`.
- **ВЫСОКАЯ/СРЕДНЯЯ** ~270 пунктов в 20 секциях, все секции раскрыты по умолчанию — один длинный скролл (`route-registry-core.ts:5-687`, `route-registry-system.ts:4-266`, `route-registry-content.ts:4-724`).
- СРЕДНЯЯ/ВЫСОКАЯ: мобильный оверлей — `div onClick`, без Escape/роли и перевода фокуса (`Sidebar.tsx:66-88`); в `AppLayout` обработан только `?`.
- СРЕДНЯЯ/ВЫСОКАЯ: CommandPalette без `role="dialog"/aria-modal`, строки без `role="option"/aria-selected`, нет focus trap и возврата фокуса, инлайн `outline:'none'` (`CommandPalette.tsx:375-410,423-438,558-629`).
- СРЕДНЯЯ: быстрая команда «Open providers» ведёт в `/providers` — такого маршрута нет, нужен `/keys` (`CommandPalette.tsx:150-155`).
- СРЕДНЯЯ: Dashboard всегда показывает «System online», даже при ошибках провайдеров (`DashboardHeader.tsx:26-43`, хотя `hasProviderErrors` есть в `DashboardPanel.tsx:109-110`).
- СРЕДНЯЯ: Graph Studio — фиксированная панель 260px без collapsed-режима, без легенды и пустого состояния canvas (`GraphStudioPanel.tsx:205-238,317-331,552-578`).
- СРЕДНЯЯ: NavGraph рисует ~270 узлов за раз, фиксированная высота 640, без поиска/фильтра/легенды (`NavGraphPanel.tsx:7-22,28-59,69-78`).
- СРЕДНЯЯ/НИЗКАЯ: линзы GraphWorkbench — 9 кнопок без `aria-pressed`, только эмодзи в качестве смысла, клик по узлу no-op (`GraphWorkbenchPanel.tsx:56-67,389-400,470-475`).
- СРЕДНЯЯ: тач-цели <24px в QuickAccess/NextActionPredictions/Desktop; расхождение брейкпоинтов 768px (CSS скрывает сайдбар при `<=768`, JS считает mobile только `<768` → ровно 768 нет ни сайдбара, ни меню, ни BottomNav).
- СРЕДНЯЯ: инлайн `outline:'none'` в AppLayout/палитре/Desktop/404 убивает focus-ring.
- НИЗКАЯ: онбординг/алерт не оборачиваются на узком экране;двуязычные подписи «Рабочего стола» и хардкод русского при i18n.

MVP: P0 `aria-label` для каждой nav-кнопки (особенно свёрнутой); Escape/роль/фокус для мобильного drawer; `role="dialog" aria-modal`, listbox/option и focus trap в палитре, заменить `/providers` на `/keys`; убрать `outline:'none'`; `role="img"`/`aria-label` и `keyboard:true` для VisGraph + переключатель «Список узлов». P1 легенды и пустые состояния графов, `aria-pressed` линз, реальный статус системы в DashboardHeader, адаптивные сетки. P2 сворачивать тяжёлые секции по умолчанию, тумблер «Только избранное», завершить i18n Desktop.

Essential: `AppLayout.tsx`, `Sidebar.tsx`, `Sidebar/QuickAccess.tsx`, `Sidebar/sidebar-utils.ts`, `CommandPalette.tsx`, `Common/VisGraph.tsx`, `Layout/{BottomNav,ResponsiveShell,NextActionPredictions}.tsx`, `DashboardPanel/{DashboardPanel,DashboardHeader,Desktop,GetStartedPanel,CriticalAlertBanner}.tsx`, `OverviewHubs.tsx`, `UniversalGraphPanel.tsx`, `GraphStudioPanel.tsx`, `GraphWorkbenchPanel.tsx`, `NavGraphPanel.tsx`, `viz/KnowledgeGraphView.tsx`, `route-registry*.ts`, `routes.tsx`, `styles/{layout,base}.css`, `hooks/useBreakpoint.ts`.

## Итоговый сводный приоритет

P0 (данные/безопасность/базовая навигация, чинится первым):
1. `TeamsTab.tsx:470` Details → delete.
2. HITL bypass в `AgentTasksPanel.tsx:220-233`.
3. Bulk approve/reject без подтверждения в Approvals/AgentDetail; плюс SRE auto-fix, rollback конфига и удаление вебхука без подтверждения.
4. Replay после reload и stepBackward в Debates; чекпоинты без восстановления в `DirectorPanel/RunTab.tsx:284-305`.
5. Экспорт/импорт: клавиатурно недоступный импорт и мутирующий import без превью/conflict confirm.
6. Свёрнутый сайдбар без имен пунктов (`Sidebar.tsx:264-301`), мобильный drawer без Escape/роли/фокуса (`Sidebar.tsx:66-88`), CommandPalette без dialog/listbox/focus trap и битая команда `/providers` (`CommandPalette.tsx:150-155,375-438`).
7. Canvas-графы без клавиатурного доступа (`VisGraph.tsx:120-165,188-199` и др.).

P1 (доступность/предсказуемость):
- aria-label + role/tabIndex + focus-visible + live regions по всем пройденным компонентам.
- Фокус по умолчанию на «Cancel» в `ConfirmDialog.tsx:54-56`, ARIA вкладки с roving tabindex.
- Единые error codes и i18n вместо raw String(e)/плейсхолдеров.
- followLatest, текстовые альтернативы графов, кликабельные результаты поиска.
- Легенды/пустые состояния графов, реальный статус в `DashboardHeader.tsx:26-43`, единый брейкпоинт 768px.

P2 (качество):
- Адаптивные сетки, читаемость, reduced motion, пагинация, скрытые/неиспользуемые состояния, CSS-мусор, плотность сайдбара и bilingual Desktop.

Статус: отчёт покрывает все 8 направлений (чат, дебаты, память/знания, агенты/команды, настройки/ключи, сессии/автономия, админ/диагностика, навигация/дашборд/графы). Проект не изменялся. Дальше — фиксация в памяти/графе и проверки.

---

## Связанные материалы

- [Аудиты SuperAgents OS и состояние проекта](./research-hub-project-audits.md)
- [Research Knowledge Map — тематическая карта исследований](./research-knowledge-map.md)

[← Все материалы](./README.md)
