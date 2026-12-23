<!-- АВТОСГЕНЕРАЦИЯ: файл создан scripts/gen-wiki-docs.mjs из корпуса Wiki (src/components/WikiPanel). Не редактировать вручную. -->

# Agent Presence System — исходное исследование

> Раздел: **Планы и спецификации исследований** · Статус: documented · Теги: VisualMind, Component Registry, Agent Presence, research

Источники: `docs/agent-presence-system/R0_AUDIT_REPORT.md`, `src/kernel/contracts/presence.ts`, `src/kernel/services/presence/presence-state-machine.ts`, `src/kernel/services/presence/presence-state-machine.test.ts`, `src/components/PresencePanel/PresencePanel.tsx`, `src/components/PresencePanel/PresencePanel.test.tsx`

## Назначение страницы

Карточка-указатель на исследование Agent Presence System.

## Исходный документ

- **Файл:** `AGENT_PRESENCE_SYSTEM_RESEARCH_RU.md`
- **Тип:** техническое исследование и предпроектная архитектура
- **Версия:** 1.0
- **Язык:** русский

[Открыть письмо с оригинальным вложением в Gmail](https://mail.google.com/mail/u/0/#all/1a290a506ea209ea)

## Результат R0-аудита кода (2026-12-20)

**R0 завершён. Полноценной Agent Presence System в репозитории пока нет**, но уже существуют важные основания:

- AgentService — каноническая идентичность из topology и восемь runtime lifecycle states.
- EventBus содержит реальные события агентов, задач, crews, debates, research, assistant и tool approvals.
- AgentAvatarService и AgentAvatar дают детерминированные аватары; topology может задавать emoji/color/image override.
- AssistantPanel уже содержит CSS-лицо с состояниями idle/listening/thinking/speaking/error и голосовой канал.
- LiveActivityStream уже отображает события жизненного цикла и исполнения.

### Ключевые границы

1. AgentIdentity остаётся единственным источником имени, роли, модели, provider и avatar override. CharacterIdentityRegistry, если понадобится, хранит только appearance profiles.
2. AgentAvatarService — helper, а не Presence registry. Custom avatar Map локален экземпляру; resolver создаёт helper при fallback.
3. CharacterService из rivals2 — импорт persona/voice и клиентские адаптеры, не система визуального присутствия.
4. До текущей ветки не было AgentPresenceService, AnimationStateManager, CharacterSceneManager, AvatarRenderer, presenceStore или PresencePanel. Ветка добавляет PresenceStore, SVG Avatar Renderer и отдельную PresencePanel; PresencePanel читает runtime snapshots, показывает canonical AgentIdentity metadata, состояние/причину/время обновления, счётчики и фильтры All/Active/Idle/Offline с empty state для фильтра без совпадений.
5. EventBus уже имеет десять групп и hot streaming events. Presence должен слушать coarse-grained события, коалесцировать обновления и не менять producers.
6. В текущей main Dexie-схеме версия v45; старое предложение v47 не следует переносить без проверки актуальной migration chain.
7. Для v1 достаточно SVG/CSS/framer-motion без новых 3D-зависимостей. VRM/3D и lip-sync остаются будущими этапами.

Полный отчёт с путями и границами: docs/agent-presence-system/R0_AUDIT_REPORT.md.

## R1 — pure state machine

Добавлены canonical Presence contracts и pure per-agent state machine. Уточнён список: исходный документ называл его 16 состояниями, но фактически перечислял 20; R1 свёл его к 16 логическим состояниям, а sleeping/noticing_user/celebrating/confused оставил визуальными вариантами или короткими cues.

Реализованный baseline:
- start/end activity leases;
- временные pulse states с TTL;
- priority arbitration;
- min-hold после завершения видимой активности;
- возврат к следующей активной задаче, а не всегда к idle;
- stale/duplicate event suppression;
- изоляция состояния по agentId;
- authoritative replace для offline/restore.

Файлы: src/kernel/contracts/presence.ts, src/kernel/services/presence/presence-state-machine.ts, src/kernel/services/presence/presence-state-machine.test.ts. Дизайн: docs/agent-presence-system/R1_STATE_MACHINE_DESIGN.md.

EventBus adapter подключён к DI Phase 113 и подписывается на task lifecycle/HITL, tool approvals, agent lifecycle/restart и debate agent/session events. AgentService теперь возвращает одну общую initPromise для всех потребителей; после завершения и загрузки topology Presence выполняет authoritative hydration через getAgents(), затем включает EventBus subscriptions. Hydration очищает исчезнувшие agentId и нормализует runtime status: busy→working_laptop, initializing→waking, degraded/error→diagnosing, terminated→offline, ready/idle/paused→idle. Добавлен PresenceStore с immutable snapshots, subscribe/getSnapshot и тестами; adapter публикует обновления и после hydration, и после событий. Runtime запускает adapter через lifecycle-managed init/destroy, а не через побочный эффект lazy factory; bootstrap eagerly resolves adapter, поэтому подписки работают и без открытой Presence UI. Поскольку AgentService может быть инициализирован до mount topology, adapter дополнительно повторяет authoritative hydration на `RUNTIME_READY` — после mount и старта runtime. Добавлен lightweight SVG PresenceAvatarRenderer и AssistantFace использует общий PresenceStore как визуальный fallback, сохраняя локальные speech/listening/thinking/error состояния и все действия Assistant. CSS-анимации учитывают prefers-reduced-motion. Создана отдельная PresencePanel с независимым пунктом меню `Presence`; она не объединяет Agents и Assistant. Добавлены тесты панели (empty state, cards, active count, status filters, filtered-empty state); Presence state-machine/adapter/store и panel tests включены в оба целевых набора test:stable и test:coverage. Добавлен отдельный bounded PresenceTransitionStore (capacity 1000): он принимает только валидные PresenceTransition по Zod, присваивает монотонный sequence, хранит ограниченную append-only историю, поддерживает фильтр agentId/limit, подписки, очистку без сброса sequence и замороженные snapshots/entries. Phase 113 регистрирует его отдельно; PresenceEventAdapter записывает только фактически committed transitions, а PresenceStore продолжает хранить только текущие snapshots. Hydration не записывается как runtime transition history. Добавлен набор тестов журнала и независимый Presence-focused CI job; adapter использует lifecycle generation token, чтобы устаревшая async hydration не могла изменить состояние после destroy/restart; PresenceStore публикует замороженные массивы и snapshot objects; добавлены regression tests для обеих гарантий. При переходе агента в terminated/initializing и при AGENT_RESTARTED адаптер очищает принадлежащие ему task/debate tracking entries и делает authoritative replace состояния, чтобы запоздавшие completion/session events не возвращали устаревшую активность; добавлен regression test. Параллельные task leases, debate session leases и tool approvals остаются независимыми: завершение одной записи не удаляет соседние; при переназначении task прежний assignee освобождается до регистрации нового владельца. Добавлены regression tests на конкурентные активности и reassignment; тесты учитывают min-hold и явный expire. Выявлено, что CrewService публикует в TASK_STARTED AgentRole.id, а не обязательно canonical agentId. Phase 113 теперь загружает roleId→agentId mapping из CrewService, а adapter разрешает assignee перед созданием task lease; прямые agentId от других producers остаются поддержаны. Добавлен тест на разрешение role ID. CrewRepository хранит статусы задач в Dexie. Phase 113 теперь восстанавливает task leases со статусами running/awaiting_human при init и повторной reconciliation на RUNTIME_READY; roleId разрешается в canonical agentId, resolved ID проверяется по live AgentService registry, незарегистрированные/удалённые агенты и несвязанные role IDs игнорируются. taskOwners восстанавливается для последующих completion events. Snapshot hydration не записывается в transition journal. Добавлены regression tests на потерянные EventBus события и проверку identity mapping. Runtime-ready reconciliation использует eventRevision guard: если после начала async загрузки пришло новое live-событие, устаревший snapshot не применяется поверх него; отдельный тест проверяет эту гонку. Это покрывает startup/runtime-ready reconciliation; периодическая reconciliation в течение долгой сессии пока не реализована. PresenceEventAdapter теперь предоставляет reconcile(): параллельные триггеры используют один in-flight snapshot read, а snapshot отбрасывается при изменении eventRevision или lifecycle generation; destroy сбрасывает ссылку на текущую reconciliation, чтобы старый запрос не блокировал новый runtime. Метод вызывается через RUNTIME_READY и через document visibilitychange при возвращении приложения в visible; listener снимается при destroy. Это событийная сверка без таймера и постоянного polling. Resume reconciliation намеренно сбрасывает все event-derived transient leases (включая Debate и Tool Approval), потому что для них нет надёжного authoritative recovery query; затем восстанавливает только durable Crew task leases из Dexie. Поэтому после возврата из фона участники Debate не изображаются активными на основании устаревших событий; актуальные события снова наполняют Presence. Регрессионный тест проверяет, что transient debate lease сбрасывается, а durable Crew task восстанавливается. Дополнительный аудит источников активности (2026-12-20): Crew task status — durable в Dexie и остаётся единственным полностью подтверждённым Presence recovery source. Debate sessions сохраняются вместе с participants/agentStates, однако loadActiveSession восстанавливает только одну active/paused session и применяет zombie timeout 5 минут; нельзя автоматически считать всех участников работающими после reload. ApprovalService.gates и HitlInterruptService.waiting — in-memory Map; у HitlPending нет agentId, поэтому они не подходят для post-restart Presence hydration. Debate/approval activity остаётся event-derived в текущей сессии; восстановление после пропущенных событий требует отдельного authoritative query contract. Фактический результат CI на текущем head ещё не подтверждён. Appearance persistence и расширенная детализация AgentIdentity пока не реализованы; полный CI для текущей серии коммитов ещё не подтверждён.

## Границы реализации

Исследование остаётся предпроектным документом, а R0 закрывает аудит исходного кода. Следующий шаг — дождаться CI и проверить TypeScript/unit tests. Затем — SVG-прототип после проверки runtime hydration и event bridge; не начинать с 3D или генеративного видео.

## Связь с Component Registry

- Паспорт: `agent-presence-system`
- Следующий шаг: подтвердить CI и component tests; добавить отдельный журнал переходов Presence и appearance profiles; существующие Assistant и Agents панели сохраняются.

---

## Связанные материалы

- [Агенты: устройство и управление](./agents.md)
- [Панель: Флот (Fleet Console)](./panel-fleet.md)
- [Библиотека исследований и аналитики](./research-library-index.md)

[← Все материалы](./README.md)
