> Архивное ТЗ из ZIP-вложения письма от 20.12.2026. Оно описывает состояние ветки `feat/component-registry-core` и PR #57 на ту дату. Пути, баги, ветка и критерии приёмки не проверялись повторно против текущего `main`; считать исторической спецификацией, а не актуальной задачей на исполнение.

# ТЗ: Глобальный анимированный персонаж Assistant (в стиле Muse) и фикс бага `scheduler.list`

- **Репозиторий:** `https://github.com/egilyad/ai-os-new/`
- **Целевая ветка:** `feat/component-registry-core` (Draft PR #57, не `main`)
- **Базовый проверенный коммит:** `29e476a`
- **Исполнители кода:** ChatGPT + GitHub plugin / Codex / OpenCode
- **Дата составления:** 20.12.2026
- **Ограничения репозитория:**
  - Не добавлять новые таблицы Dexie / БД без отдельного согласования.
  - Не ломать существующие тесты `Presence` (`test:stable`, `test:coverage`) и панель `PresencePanel` / `agents` / `assistant`.
  - Не вносить новых ошибок TypeScript сверх существующего базового уровня (27 диагностик на `main`).
  - Не имитировать успех для неподключённых сервисов или ассетов: все отсутствующие ресурсы должны честно падать в SVG-fallback.

---

## Часть 1. Фикс критичного бага: перезапись `scheduler.list`

### 1.1. Суть проблемы (проверено в коде)
В текущем коде на ветке `feat/component-registry-core`:
1. В `src/components/Assistant/assistant-wiring.ts` вызывается:
   ```ts
   assistantActionRegistry.attachUiActions({ keys, mcp, skills })
   ```
   Параметр **`scheduler`** не передаётся.
2. В `src/kernel/services/assistant/assistant-action-registry.ts` метод `attachUiActions` вызывает:
   ```ts
   this.upsertAll(createAssistantUiActions(deps))
   ```
3. В `src/kernel/services/assistant/assistant-actions.ts` функция `createAssistantUiActions(deps)` безусловно добавляет действие **`scheduler.list`** (из `uiCoordinationActions`), которое при отсутствии `deps.scheduler` возвращает:
   ```ts
   fail('scheduler service is not available')
   ```
4. В результате `upsertAll` **перезатирает** рабочую ядерную реализацию `scheduler.list` из `src/kernel/services/assistant/assistant-ops-actions.ts`.

### 1.2. Требуемое исправление
1. Выбрать один канонический источник для `scheduler.list`:
   - **Вариант А (предпочтительный):** в `createAssistantUiActions(deps)` регистрировать UI-обёртку `scheduler.list` **только если `deps.scheduler` передан**, либо полностью убрать дубликат `scheduler.list` из `createAssistantUiActions`, если ядерная реализация в `assistant-ops-actions.ts` уже покрывает все поля.
   - **Вариант Б:** если UI-версия действительно нужна, передать реальный экземпляр `scheduler` в `assistantActionRegistry.attachUiActions({ keys, mcp, skills, scheduler })` внутри `assistant-wiring.ts`.
2. Перед правкой проверить `src/kernel/instances/services-core.ts` и `services-extras.ts`, чтобы убедиться, как именно регистрируется ядерный `scheduler.list` и нет ли других перезаписей (`upsertAll` collisions) для `keys.list`, `keys.health`, `mcp.list`, `skills.list`.
3. Добавить unit-тест, который гарантирует: после выполнения `ensureAssistantWiring()` вызов `scheduler.list` использует рабочую реализацию (не возвращает `fail('scheduler service is not available')`).

### 1.3. Критерии приёмки (Часть 1)
- [ ] `scheduler.list` после вызова `ensureAssistantWiring()` не перезатирается заглушкой с отсутствующим `deps.scheduler`.
- [ ] Проверено отсутствие аналогичных коллизий в `attachUiActions` для `keys.*`, `mcp.*`, `skills.*`.
- [ ] Добавлен и проходит unit-тест на сохранение/корректную регистрацию `scheduler.list`.

---

## Часть 2. Глобальный анимированный персонаж Assistant (в стиле Muse)

### 2.1. Цель и текущее состояние
Сейчас в ветке `feat/component-registry-core` уже есть:
- 16-состояний runtime state machine (`Agent Presence System`),
- иммутабельный `PresenceStore` и EventBus-адаптер/гидратация,
- обёртка `AssistantFace` внутри `src/components/Assistant/AssistantPanel.tsx` (504 строки),
- SVG-рендерер `PresenceAvatarRenderer.tsx` с поддержкой `prefers-reduced-motion`,
- отдельная панель `src/components/PresencePanel/PresencePanel.tsx` и маршрут `presence`,
- голосовой модуль `src/components/Assistant/use-speech.ts`.

**Две главные проблемы сейчас:**
1. Персонаж живёт внутри `AssistantPanel` и пропадает при переходе на другие панели (из 64 панелей каталога).
2. Визуализация ограничена простым статичным SVG вместо живой анимации.

### 2.2. Целевая архитектура
Внедрить решение в 3 изолированных слоя без переписывания `PresenceStore` и state machine:

#### Слой 1: Глобальный плавающий контейнер (`FloatingAssistantCompanion`)
- Новый компонент `src/components/Assistant/FloatingAssistantCompanion.tsx`.
- Монтируется один раз в корневом layout приложения (поверх роутера), чтобы персонаж оставался видимым на всех панелях системы.
- Поведение и UX:
  - **Перетаскивание (drag & drop)** с прилипанием к краю экрана (snap-to-edge) и сохранением позиции (`x`, `y`, `collapsed`) в `localStorage`.
  - **Компактный режим:** только аватар + тонкое кольцо/индикатор текущего состояния + мини-чип активности (например, короткая подпись при вызове инструмента админки `settings.update` / `panel.act`).
  - **Клик по персонажу:** открывает быстрый popover (текущее состояние, последняя причина смены состояния, кнопка «Открыть панель Assistant», кнопка «Свернуть/Скрыть»).
  - **Безопасность и доступность:** `aria-label`, фокус с клавиатуры, z-index ниже критических модальных окон подтверждения (`approvals`), уважение `prefers-reduced-motion`.
  - Не дублировать `AssistantFace` одновременно в открытом `AssistantPanel` и плавающем пузыре, если они мешают друг другу — автоматически скрывать пузырь, когда активен маршрут `assistant`, либо показывать в компактном закреплённом виде.

#### Слой 2: Подключаемый адаптер рендерера (`PresenceAvatarRenderer`)
- Расширить `PresenceAvatarRenderer.tsx` до адаптера с единым интерфейсом:
  ```ts
  export type PresenceAvatarEngine = 'svg' | 'rive' | 'video';

  export interface PresenceAvatarAdapterProps {
    state: PresenceSemanticState; // маппинг всех 16 состояний PresenceStore
    size?: number;
    reducedMotion?: boolean;
    engine?: PresenceAvatarEngine;
    audioLevel?: number;          // 0..1 из use-speech.ts (опционально)
    lookTarget?: { x: number; y: number } | null; // -1..1 нормализованный курсор
    className?: string;
  }
  ```
- **Движки:**
  1. **`svg` (fallback по умолчанию):** существующий `PresenceAvatarRenderer` остаётся рабочим и мгновенно используется, если:
     - включён `prefers-reduced-motion`,
     - выбранный ассет `.riv` или `.webm`/`.webp` не найден или не загрузился,
     - WebGL/Canvas недоступен.
  2. **`rive` (рекомендуемый основной движок для живого персонажа):**
     - Ленивая загрузка runtime (dynamic `import()`), чтобы не раздувать основной bundle.
     - Загрузка локального файла персонажа (например, `/assets/assistant/companion.riv` — local-first, без обязательного CDN).
     - Прямой маппинг всех 16 состояний `PresenceStore` на inputs Rive State Machine.
     - Передача `lookTarget` (слежение взглядом за курсором) и `audioLevel` (мимика/индикация речи).
  3. **`video` (опциональный движок для 3D-маскота на петлях):**
     - Поддержка коротких прозрачных петель `.webm` (VP9 alpha) / animated `.webp` под ключевые кластеры состояний:
       - `idle` (покой, моргание, дыхание),
       - `thinking` (размышление),
       - `tool_calling` (вызов инструментов / работа с админкой),
       - `listening` (слушает микрофон),
       - `speaking` (говорит / отвечает),
       - `error` / `offline` (ошибка / сон).
     - Автоматический fallback на `idle`-петлю или `svg`, если для редкого состояния нет отдельного ролика.

#### Слой 3: Маппинг состояний и микро-взаимодействия
- Создать чистую функцию `mapPresenceStateToAnimationCluster(state)` в отдельном модуле (легко покрыть unit-тестами).
- Добавить опциональный хук `useCursorLookTarget` (throttled через `requestAnimationFrame`, отключаемый при `reducedMotion` или на touch-устройствах).
- Добавить проброс `audioLevel` из `src/components/Assistant/use-speech.ts`, когда активен голосовой ввод/вывод (если аудиопотока нет — значение `0`, без фейковых данных).
- Показывать краткий всплывающий статус-чип при событиях `EVENTS.ASSISTANT_TOOL_CALL`, `EVENTS.VETO_TRIGGERED`, `EVENTS.ASSISTANT_DONE` (без утечки секретов и полных payload).

### 2.3. Настройки и управление
- Добавить хранение предпочтения визуального движка (`svg | rive | video`) и видимости плавающего компаньона в UI-настройках / `localStorage` (без изменения 6-ключевого allowlist в `settings.update`, чтобы не расширять права LLM без необходимости).
- Предусмотреть переключатель «Показывать персонажа поверх системы» (вкл/выкл) в `AssistantPanel` или `AssistantAdminPanel`.

### 2.4. План тестирования и верификации
1. Unit-тесты:
   - `mapPresenceStateToAnimationCluster`: покрытие всех 16 состояний.
   - `PresenceAvatarRenderer`: переключение `svg` / `rive` / `video`, гарантированный fallback на `svg` при ошибке загрузки ассета и при `prefers-reduced-motion`.
   - `FloatingAssistantCompanion`: рендер, сохранение позиции/свёрнутого состояния в `localStorage`, открытие/закрытие popover, скрытие на маршруте `assistant`.
   - Фикс `scheduler.list`: проверка, что `ensureAssistantWiring()` не ломает вызов `scheduler.list`.
2. Регрессия:
   - Все 4 существующих теста `Presence` (`state machine`, `adapter`, `store`, `panel`) остаются зелёными в `test:stable` и `test:coverage`.
   - Проверка `tsc` / type-check: **0 новых диагностик** по сравнению с базовой линией ветки.
   - Если обновляется документация в Wiki — выполнить `npm run gen:wiki-docs` для синхронизации `docs/wiki`.

### 2.5. Критерии приёмки (Часть 2)
- [ ] Персонаж виден постоянно при переключении между любыми панелями системы.
- [ ] Его можно перетащить, свернуть или скрыть; выбор сохраняется после перезагрузки страницы.
- [ ] Клик открывает компактный popover статуса и быстрый переход в `AssistantPanel`.
- [ ] `PresenceAvatarRenderer` поддерживает `svg` (работает сразу) + готовую точку расширения под `rive` и `video` с честным fallback.
- [ ] Все 16 состояний `PresenceStore` корректно маппятся в анимационные кластеры.
- [ ] Нет новых TS-ошибок, нет новых таблиц БД, существующие тесты Presence зелёные.

---

## Часть 3. Готовый промт для ChatGPT + GitHub plugin / Codex / OpenCode

Скопируй и вставь целиком:

```text
Работай в репозитории egilyad/ai-os-new, строго в ветке feat/component-registry-core (PR #57, не в main).

Выполни две задачи с минимальным, аккуратным диффом и без новых таблиц БД:

1) Почини баг перезаписи scheduler.list:
- Проверь src/components/Assistant/assistant-wiring.ts, src/kernel/services/assistant/assistant-action-registry.ts, src/kernel/services/assistant/assistant-actions.ts и места регистрации в src/kernel/instances/services-core.ts / services-extras.ts.
- Сейчас attachUiActions({ keys, mcp, skills }) не передаёт scheduler, но upsertAll(createAssistantUiActions(deps)) безусловно регистрирует scheduler.list с fail('scheduler service is not available'), перетирая рабочую реализацию из assistant-ops-actions.ts.
- Убери коллизию (выбери каноническую регистрацию scheduler.list), проверь заодно keys.*, mcp.*, skills.* на аналогичные перезаписи и добавь unit-тест, подтверждающий, что после ensureAssistantWiring() scheduler.list работает.

2) Реализуй глобального плавающего анимированного персонажа Assistant (в стиле Muse), используя существующий 16-состояний PresenceStore:
- Вынеси отображение в src/components/Assistant/FloatingAssistantCompanion.tsx и смонтируй его в корневом layout поверх роутера, чтобы персонаж был виден на всех панелях (с drag & drop, snap-to-edge, сохранением позиции и collapsed/hidden в localStorage, скрытием при активном маршруте assistant, aria-label и уважением prefers-reduced-motion).
- Клик по персонажу должен открывать компактный popover со статусом, последней причиной смены состояния, последним вызовом инструмента (из EVENTS.ASSISTANT_TOOL_CALL / VETO_TRIGGERED / ASSISTANT_DONE без утечки секретов) и кнопкой перехода в AssistantPanel.
- Расширь PresenceAvatarRenderer.tsx до подключаемого адаптера (engine: 'svg' | 'rive' | 'video') с чистым маппером mapPresenceStateToAnimationCluster для всех 16 состояний. Сохрани текущий SVG как мгновенный fallback при reducedMotion или отсутствии/ошибке загрузки ассета .riv/.webm/.webp. Для rive используй ленивую загрузку (dynamic import) без раздувания основного бандла.
- Добавь опциональный проброс lookTarget (throttled cursor gaze) и audioLevel (0..1 из use-speech.ts, без фейковых значений).
- Не меняй 6-ключевой allowlist в settings.update.
- Покрой новую логику unit-тестами, сохрани все 4 существующих теста Presence зелёными в test:stable и test:coverage, и проверь, что не добавлено новых ошибок TypeScript сверх базовых 27 диагностик.

В ответе кратко перечисли изменённые файлы, как проверил фикс scheduler.list и какие тесты прошли.
```
