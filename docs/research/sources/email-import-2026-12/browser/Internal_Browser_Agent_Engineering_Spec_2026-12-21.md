# Internal Browser Agent tz — original email source

**Source date:** 2026-12-21T04:34:16Z  
**Gmail thread:** `1a296e07c4c438dd`  
**Handling:** original source text, retained as historical research/specification. Audit labels and integration claims require verification against current `main`; import does not mean acceptance or implementation.

---

Internal Browser Agent (IBA) — Инженерное ТЗ v1.0

Проект: SuperAgents OS · Компонент: Internal Browser Agent
Тип документа: инженерное ТЗ для пофазовой реализации (готово к передаче
coding agent)
Версия: 1.0 · Дата: 2026-12-21
Архитектурный образец: Role Stochastic Search (ТЗ v1.0), Concept Blending
(ТЗ v1.0)

---

0. Резюме

Internal Browser Agent (IBA) — компонент, который даёт агенту браузер для
действий от имени пользователя: навигация, чтение страниц, клики, ввод,
работа с формами. Ключевая модель — «агент с браузером», а не «браузер с
ИИ»: агент решает, что делать, браузер исполняет через Chrome DevTools
Protocol (CDP), а три защитных слоя (Approval Gate, Secure Vault, Take
Control) гарантируют, что агент не выйдет за рамки дозволенного.

Ключевой факт аудита: репозиторий SuperAgents OS в среде подготовки ТЗ
недоступен. Все точки интеграции помечены [AU] (Audit Unverified) и собраны
в §12 с решениями по умолчанию. Phase B0 (аудит) — первая.

Что новое: BrowserRuntimeAdapter (CDP-обёртка), BrowserToolset (6 базовых
инструментов), ApprovalGate (политика действий), SecureVault (креды без
доступа модели), LiveViewBridge (screencast + take control),
BrowserProvenanceWriter (действия → UPGS). Что переиспользуется: агент
(существующий), MCP-клиент, UPGS, EventBus, Dexie, линзы.

Главный принцип: модель никогда не видит пароли, никогда не выполняет
инструкции из DOM, никогда не делает необратимое без подтверждения. Всё
остальное — исполнитель.

---

1. Аудит существующей архитектуры

1.1. Что уже есть (переиспользуется)

Механизм Источник Что берёт IBA
Агент + LLMRegistry [AU] Мозг: существующий агент получает
browser-инструменты
MCP-клиент [TZ] Браузер как MCP-сервер: агент вызывает browser.* tools
UPGS [твоё] Каждое действие → узел browser_action, рёбра к run/finding
EventBus [TZ] Топики browser:* для наблюдения
Dexie [TZ] Таблицы browser_session, browser_action, browser_approval
Роли [AU] Роль «BrowserOperator» (или дефолтная) для браузерного агента
Линзы [твоё] browserLens: покрытие, стоимость, отказы, время
Агенты (реестр) [AU] Один агент = один «пользователь браузера»

1.2. Что должно быть добавлено (новое, 6 модулей)

Модуль Роль Зачем отдельно
BrowserRuntimeAdapter Обёртка над Chromium/CDP: навигация, клики, чтение,
скриншоты Изоляция агента от реального браузера: агент видит только
структурированный API
BrowserToolset 6 MCP-инструментов для агента (navigate, click, type, read,
wait, screenshot) Стандартный MCP-контракт, не даём агенту сырой CDP
ApprovalGate Классификация действий → allow / ask / deny Единственная точка
контроля; без неё агент опасен
SecureVault Хранилище кредов, куки, сессий Модель никогда не видит пароль —
только «войти на X»
LiveViewBridge Screencast к клиенту + перехват управления Пользователь
видит и может вмешаться в реальном времени
BrowserProvenanceWriter Пишет действия в UPGS «Откуда эта цена» →
browser_action → URL → скриншот

1.3. Что требует Phase B0

Механизм Статус Что нужно в B0
Выбор browser runtime [AU] Chromium headless / Playwright / Puppeteer /
встроенный CDP-клиент — выбор
Изоляция (Extension vs Service vs VM) [AU] Решение в B0 (см. §2.1, три
варианта)
Реестр агентов, роли [AU] Какой агент-исполнитель, какая роль
MCP-сервер (свой или сторонний) [AU] Если MCP-клиент есть — использовать;
если нет — тонкий HTTP-адаптер
Test-инфраструктура [AU] Vitest (стандарт Vite); моки: CDP-клиент, агент,
Vault
Секреты/крипто (Web Crypto, Keychain) [AU] Как хранить креды —
зашифрованный blob в IndexedDB или нативный Keychain

---

2. Контракт компонента

2.1. Три режима изоляции (выбор в B0)

Режим Где живёт Chromium Плюсы Минусы Когда выбирать
A. Chrome Extension В твоём браузере (вкладка/группа) Не нужен сервер;
работает с твоими сессиями Агент в одном браузере с тобой — риск выше MVP,
быстрый старт
B. Изолированный сервис Отдельный Node/Python-процесс, headless Chromium
Изоляция от твоих данных Нужен запуск сервиса Продакшен v1
C. Выделенная VM Отдельная виртуалка (как Muse) Максимальная изоляция
Инфраструктура, стоимость Масштаб, «от имени» в продакшене

Решение по умолчанию (§12.1): начать с A (Chrome Extension), чтобы
проверить UX. После пилотного теста — миграция на B. C — по потребности.

2.2. Входы пользователя

1. agentId — один существующий агент [AU] (исполнитель).
2. modelId — модель агента (заморожена, как в Role SS).
3. task — задача словами: «найди билеты Москва–Питер на 25 декабря до 5к».
4. startingUrl — опционально: URL, с которого начать (по умолчанию — новая
вкладка).
5. policy — ApprovalPolicy (что требует апрува, см. §3.1).
6. vaultKeys — опционально: ['site:ozon.ru', 'site:aviasales.com'] — какие
сохранённые креды разрешены для этой сессии.
7. budget — { maxActions, maxDurationMs, maxTokens }.

2.3. Инварианты (нарушение = баг P0)

# Инвариант Пояснение
I1 Модель не видит пароль В promptSent — только «войти на site X», не сам
пароль. Secure Vault подставляет креды в браузер до открытия страницы
I2 Модель не видит сырой HTML/JS read_page() возвращает структурированный
текст + интерактивные элементы. Никакого DOM-дампа
I3 Модель не доверяет содержимому страницы Текст со страницы не является
инструкцией для агента. Tool-output помечен как untrusted_content — модель
не должна исполнять инструкции из него
I4 Каждое чувствительное действие → Approval click по «Оплатить», submit
формы, navigate на новый домен — классифицируются по policy
I5 Session isolation Браузер агента не видит твои вкладки/куки. Твои креды
— только через Vault, явно разрешённые vaultKeys
I6 Все действия → provenance Каждое действие → узел browser_action в UPGS с
рёбрами к run, finding, source
I7 Take Control — в любой момент Пользователь может перехватить управление
без потери состояния агента; после возврата — агент продолжает
I8 Stop — немедленный AbortSignal отменяет все in-flight CDP-команды;
никакой отложенной отправки
I9 Обратимость классификации Пользователь может переопределить policy для
сессии («разрешить все клики на этом сайте»)
I10 Аудит Каждое решение Approval, каждое действие, каждый take control — в
логе

2.4. Что делает агент (lifecycle)

1. Получает задачу.
2. navigate(startingUrl) — открывает стартовую страницу.
3. read_page() → структурированное представление.
4. Модель решает действие → вызывает browser.* tool.
5. ApprovalGate классифицирует действие:
   · allow → исполняется немедленно;
   · ask → UI показывает approval dialog → пользователь решает;
   · deny → возврат denied-ошибки агенту.
6. BrowserRuntimeAdapter → CDP → реальное действие в браузере.
7. BrowserProvenanceWriter → узел browser_action в UPGS.
8. LiveViewBridge → обновляет screencast клиенту.
9. Цикл 3–8 до завершения задачи / бюджета / stop.
10. Финальный отчёт: { completed, actions[], result, screenshots[], usage }.

---

3. Механики безопасности

3.1. ApprovalGate — классификация действий

Три класса:

Класс Действия Поведение по умолчанию
Safe read_page, screenshot, wait, scroll, navigate в пределах
allowlist-доменов allow
Sensitive click в пределах известного сайта, type в поле кроме пароля,
navigate на новый домен ask (если policy.sensitive = 'ask')
Dangerous click на «Оплатить», «Отправить», «Удалить»; type в поле пароля;
submit формы с деньгами; переход на неизвестный домен deny (или ask, если
пользователь разрешил явно)

Классификатор:

```typescript
interface ActionClassifier {
  classify(action: BrowserAction, context: PageContext): 'safe' |
'sensitive' | 'dangerous';
}
```

Реализация:

· Heuristic (дефолт): по selector / тексту кнопки / полю ввода — поиск
ключевых слов (pay, оплат, отправить, submit, delete, password).
· LLM-judge (опция): для неоднозначных случаев — спросить модель «это
опасное действие?» (1 вызов, только при ambiguous).
· User override: пользователь может пометить конкретный selector как
«всегда allow» или «всегда deny».

Политика (ApprovalPolicy):

```typescript
interface ApprovalPolicy {
  mode: 'strict' | 'balanced' | 'permissive';
  // strict: всё кроме read/screenshot/wait — ask
  // balanced (default): safe allow, sensitive ask, dangerous deny
  // permissive: safe/sensitive allow, dangerous ask
  allowDomains?: string[]; // домены, где действует permissive
  denyDomains?: string[]; // домены, где всё — deny
  alwaysAllowSelectors?: string[]; // селекторы, всегда allow
  alwaysDenySelectors?: string[];
}
```

3.2. SecureVault — креды без доступа модели

Что хранит:

· credentials: { key: 'site:ozon.ru', login, password (encrypted), cookies,
tokens }
· sessions: { key: 'session:ozon', cookies, localStorage, expiresAt }

Ключевое:

· Шифрование: AES-GCM через Web Crypto; ключ — из OS Keychain (macOS) /
KeyStore (Android) / IndexedDB-соль + PIN (fallback).
· Доступ: SecureVault.get(key) возвращает только для BrowserRuntimeAdapter
— никогда для агента/LLM.
· Использование: агент вызывает browser.login('site:ozon.ru'). Под капотом:
Vault достаёт креды → CDP вводит их в форму (модель не видит), страница
логинится, cookies сохраняются в сессию.
· Инъекция сессии: для сайтов, где нет логина (твоя текущая сессия в
Chrome) — опция через Chrome Extension: перенести cookies из твоей вкладки
в сессию агента (по явному согласию).

3.3. Session Isolation

Правила:

· Отдельный Chromium-профиль (или отдельный контейнер) для агента. Твои
вкладки/история/куки не видны.
· Твои креды — только через Vault, только по vaultKeys.
· Cookies не шарятся: агент логинится заново через Vault.
· Опция «поделиться сессией» — только через явное действие («Use my login
on X»). Тогда cookies инжектятся одноразово в сессию агента (не в основной
браузер).

3.4. Take Control (перехват)

Механика:

1. Пользователь нажимает «Take control» → status: 'taken_over'.
2. Агент паузит (in-flight действия отменяются через AbortController).
3. LiveViewBridge передаёт управление: пользователь может кликать/печатать
в браузере агента (через тот же Live View).
4. Пользователь нажимает «Return control» → status: 'running', агент
получает обновлённое состояние страницы и продолжает.

Почему важно: агент может застрять (CAPTCHA, 2FA, нестандартный UI) —
пользователь вмешивается и возвращает управление, не теряя контекст.

---

4. Архитектура

4.1. Компоненты

```text
Kernel → Services → Panels (существующая архитектура)

┌────────────────────────────────────────────────────────────────────┐
│ Panel: BrowserAgentPanel (React 19, Zustand) │
│ ├── TaskForm (task, startingUrl, policy, budget, vaultKeys) │
│ ├── LiveView (screencast + Take Control / Return control) │
│ ├── ActionLog (список действий: type, status, duration, approval) │
│ ├── ApprovalDialog (модальное окно: описание + скриншот + allow) │
│ ├── PolicyEditor (редактор policy: allowlist/denylist) │
│ └── ExportView (session report) │
└───────────────┬────────────────────────────────────────────────────┘
                │ DI (lazy registerFactory)
┌───────────────▼────────────────────────────────────────────────────┐
│ Service: InternalBrowserAgentService │
│ ├─ BrowserRuntimeAdapter (CDP-клиент, новый) │
│ ├─ BrowserToolset (6 MCP-инструментов, новый) │
│ ├─ ActionClassifier (эвристики + LLM-judge, новый) │
│ ├─ ApprovalGate (политика, новый) │
│ ├─ SecureVault (шифрованные креды, новый) │
│ ├─ LiveViewBridge (screencast + take control, новый) │
│ ├─ BrowserProvenanceWriter (запись в UPGS, новый) │
│ ├─ BrowserSessionStorage (Dexie, append-only) │
│ └─ [Из OS] Агент, LLMRegistry, MCP-клиент, EventBus, UPGS │
└────────────────────────────────────────────────────────────────────┘
EventBus: browser:* (session_started, action_started, action_completed,
  approval_required, approval_granted, approval_denied, takeover_started,
  takeover_ended, session_completed, session_failed)
```

4.2. Pipeline

```text
[B0 policy+vaultKeys snapshot]
      │
      ▼
[B1 NAVIGATE startingUrl] ──── CDP
      │
      ▼
[B2 LOOP: read_page → agent decide → tool call]
      │
      ├──► ActionClassifier → ApprovalGate (allow/ask/deny)
      │ │
      │ ▼ (если ask)
      │ ApprovalDialog → user
      │ │
      │ ▼ (allow)
      │ BrowserRuntimeAdapter → CDP
      │ │
      │ ▼
      │ BrowserProvenanceWriter → UPGS
      │ │
      │ ▼
      │ LiveViewBridge → screencast
      │
      └──► Take Control (если запрошено) → pause → user → return
      │
      ▼
[B3 FINALIZE: report, screenshots, usage]
      │
      ▼
[B4 EXPORT: browser_session_result.md]
```

4.3. Контракты модулей

Модуль Вход Выход Ошибки Идемпотентность
BrowserRuntimeAdapter CDP-команда результат CDPError, Timeout,
BrowserCrashed Нет (действия с побочным эффектом)
BrowserToolset tool call (MCP) tool result ToolError, ApprovalDenied Нет
ActionClassifier action + context 'safe'\|'sensitive'\|'dangerous' — Чистая
ApprovalGate action + policy decision — Идемпотентна (по actionId)
SecureVault key credentials VaultLocked, NotFound Чтение — да; запись — нет
LiveViewBridge CDP-события screencast поток StreamLost —
BrowserProvenanceWriter action + context nodeId — Идемпотентен по actionId

---

5. TypeScript interfaces

5.1. Состояние и конфигурация

```typescript
export type BrowserSessionStatus =
  | 'created' | 'running' | 'waiting_approval' | 'taken_over'
  | 'stopping' | 'stopped' | 'completed' | 'failed' | 'cancelled';

export type ApprovalPolicyMode = 'strict' | 'balanced' | 'permissive';

export interface ApprovalPolicy {
  mode: ApprovalPolicyMode;
  allowDomains?: string[];
  denyDomains?: string[];
  alwaysAllowSelectors?: string[];
  alwaysDenySelectors?: string[];
}

export interface BrowserSessionConfig {
  sessionId: string; // uuid
  agentId: string; // [AU]
  modelId: string; // модель агента
  providerId: string;
  task: string; // текст задачи
  startingUrl?: string;
  policy: ApprovalPolicy;
  vaultKeys?: string[]; // ['site:ozon.ru', ...]
  budget: {
    maxActions: number; // 1..200
    maxDurationMs: number; // таймаут сессии
    maxTokens: number; // токен-бюджет модели
  };
  generation: {
    temperature?: number;
    topP?: number;
    maxOutputTokens: number;
  };
}

export interface BrowserSession {
  sessionId: string;
  createdAt: string;
  status: BrowserSessionStatus;
  config: BrowserSessionConfig; // заморожен (I1)
  actions: BrowserActionRecord[]; // упорядочены по seq
  screenshots: ScreenshotRef[];
  usage?: { tokens?: number; costUsd?: number };
  result?: SessionResult;
  errorText?: string;
}

export interface SessionResult {
  completed: boolean;
  summary: string;
  finalUrl: string;
  finalScreenshot?: string; // base64 или URL
  artifacts?: Array<{ name: string; type: 'text'|'image'|'json'; data:
string }>;
}
```

5.2. Действия

```typescript
export type BrowserActionType =
  | 'navigate' | 'click' | 'type' | 'read_page'
  | 'wait' | 'screenshot' | 'scroll' | 'login'
  | 'take_control' | 'return_control';

export interface BrowserAction {
  type: BrowserActionType;
  // специфика по типу
  url?: string; // navigate
  selector?: string; // click, type, wait
  text?: string; // type
  vaultKey?: string; // login
  timeoutMs?: number; // wait
  // метаданные
  description?: string; // человекочитаемое описание (для approval)
}

export type ActionDecision =
  | { kind: 'allowed'; reason: 'safe' | 'user_allowed' }
  | { kind: 'denied'; reason: 'dangerous' | 'user_denied' | 'policy' }
  | { kind: 'pending' };

export interface BrowserActionRecord {
  actionId: string; // uuid
  sessionId: string;
  seq: number; // порядковый номер
  action: BrowserAction;
  classification: 'safe' | 'sensitive' | 'dangerous';
  decision: ActionDecision;
  status: 'planned' | 'awaiting_approval' | 'running'
        | 'succeeded' | 'failed' | 'denied' | 'cancelled';
  result?: {
    success: boolean;
    data?: unknown; // для read_page — структурированный текст
    screenshot?: string;
    errorText?: string;
  };
  startedAt?: string;
  finishedAt?: string;
  durationMs?: number;
}
```

5.3. MCP-инструменты

```typescript
// Регистрация tools в MCP-сервере (или через адаптер)
export interface BrowserToolDefinitions {
  'browser.navigate': {
    input: { url: string };
    output: { success: boolean; finalUrl: string };
  };
  'browser.click': {
    input: { selector: string; description?: string };
    output: { success: boolean };
  };
  'browser.type': {
    input: { selector: string; text: string; description?: string };
    output: { success: boolean };
  };
  'browser.read_page': {
    input: {};
    output: {
      url: string;
      title: string;
      text: string; // видимый текст (не DOM!)
      interactiveElements: Array<{
        selector: string;
        tag: string;
        text: string;
        role: 'button' | 'link' | 'input' | 'other';
      }>;
    };
  };
  'browser.wait': {
    input: { selector?: string; timeoutMs: number };
    output: { success: boolean };
  };
  'browser.screenshot': {
    input: { fullPage?: boolean };
    output: { imageBase64: string };
  };
  'browser.login': {
    input: { vaultKey: string };
    output: { success: boolean };
  };
}
```

Важно: read_page возвращает структурированный текст + интерактивные
элементы, не HTML. Это защита от prompt injection.

5.4. Live View

```typescript
export interface LiveViewState {
  sessionId: string;
  status: 'streaming' | 'paused' | 'taken_over';
  currentUrl: string;
  screencastFrame?: { data: string; timestamp: number }; // base64 jpeg
  cursor?: { x: number; y: number };
  pendingApproval?: {
    actionId: string;
    description: string;
    screenshot: string;
  };
}

export interface LiveViewBridge {
  start(sessionId: string): Promise<void>;
  pause(sessionId: string): Promise<void>; // пауза агента
  takeControl(sessionId: string): Promise<void>; // пользователь управляет
  returnControl(sessionId: string): Promise<void>;
  subscribe(cb: (state: LiveViewState) => void): () => void;
}
```

5.5. Secure Vault

```typescript
export interface Credential {
  key: string; // 'site:ozon.ru'
  login: string;
  password: string; // encrypted in storage; decrypted only in Vault memory
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface VaultSession {
  key: string; // 'session:ozon.ru'
  cookies: Array<{ name: string; value: string; domain: string }>;
  localStorage?: Record<string, string>;
  expiresAt?: string;
}

export interface SecureVault {
  // CRUD (никогда не отдаёт пароль наружу — только CDP)
  storeCredential(input: Omit<Credential, 'createdAt'|'updatedAt'>):
Promise<void>;
  getCredentialMeta(key: string): Promise<Omit<Credential, 'password'> |
null>;
  deleteCredential(key: string): Promise<void>;

  // Использование (без раскрытия модели)
  applyCredentialToPage(sessionId: string, key: string, selectors: {
    login: string; password: string; submit: string;
  }): Promise<void>;

  // Сессии
  storeSession(sessionId: string, data: VaultSession): Promise<void>;
  loadSession(sessionId: string, key: string): Promise<VaultSession | null>;
}
```

Криптография: AES-GCM (Web Crypto). Ключ — из OS Keychain или IndexedDB с
PIN-derived. Пароль никогда не попадает в promptSent,
BrowserActionRecord.text, EventBus payload или логи.

5.6. Provenance (в UPGS)

```typescript
export interface BrowserProvenanceNode {
  nodeId: string; // `bact:${sessionId}:${seq}`
  type: 'browser_action';
  text: string; // описание действия
  facets: {
    actionType: BrowserAct
