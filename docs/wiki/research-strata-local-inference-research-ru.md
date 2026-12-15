<!-- АВТОСГЕНЕРАЦИЯ: файл создан scripts/gen-wiki-docs.mjs из корпуса Wiki (src/components/WikiPanel). Не редактировать вручную. -->

# Strata — локальная ИИ-инфраструктура, движок инференса и агентный рантайм

> Раздел: **Исследования и технологии** · Статус: documented · Теги: исследования, agent-orchestration, developer-tools

Источники: `docs/research/sources/Strata_Local_Inference_Research_RU.md`

# Strata — локальная ИИ-инфраструктура, движок инференса и агентный рантайм

**Тема:** техническое исследование платформы Strata (репозиторий github.com/Niko1221/Strata, коммит `53f5815`, 2026-12-13, 263 коммита, ~9 500 файлов) как платформы локального инференса и исполнения агентов, включая оценку интеграции с SuperAgents OS.
**Метод:** аудит исходного кода и официальной документации из клонированного репозитория (v0.2.31, engine 0.1.74, Control 0.1.80); приоритет — код и измерения, не маркетинг. Все ключевые утверждения ссылаются на конкретные файлы.
**Дата:** декабрь 2026.

> **Как читать — метки достоверности.** **[К]** — проверено по коду/документации; **[И]** — измеренные значения из официальных бенчмарков (со ссылкой на железо, на котором измерялось); **[Д]** — задокументированное решение; **[Н]** — заявление, не подтверждённое кодом в этом коммите (или подтверждённое косвенно). Производительность **всегда** привязана к железу, на котором измерялась; перенос на другое железо не предполагается.

---

## Содержание

1. [Резюме](#1-резюме)
2. [Техническая архитектура](#2-техническая-архитектура)
3. [Диаграмма исполнения GPU→RAM→SSD](#3-диаграмма-исполнения-gpu-ram-ssd)
4. [Матрица моделей и совместимости с железом](#4-матрица-моделей-и-совместимости)
5. [Архитектура интеграции агентов](#5-архитектура-интеграции-агентов)
6. [Оценка приватности и безопасности](#6-оценка-приватности-и-безопасности)
7. [Анализ бенчмарков](#7-анализ-бенчмарков)
8. [Сравнение с конкурирующими движками](#8-сравнение-с-конкурирующими-движками)
9. [Предложение интеграции с SuperAgents OS](#9-предложение-интеграции-с-superagents-os)
10. [Практическая дорожная карта proof-of-concept](#10-дорожная-карта-proof-of-concept)
11. [Точные пути к источникам и ссылки](#11-точные-пути-к-источникам)
12. [Проверенные факты против маркетинговых заявлений](#12-проверенные-факты-против-маркетинга)

---

## 1. Резюме

Strata — это не «ещё один локальный ChatGPT-клиент», а специализированный **инференс-движок нового типа**: он спроектирован вокруг одной архитектурной задачи — запустить очень большую MoE-модель (Qwen3.8-Flash-Next, 125 млрд параметров, 24 576 экспертов) на обычном потребительском ПК, распределив её между GPU, RAM и SSD так, чтобы ни один уровень не простаивал. Заявленная идея подтверждается кодом: движок хранит все эксперты в pinned-RAM, держит «горячую» долю в адаптивном кэше VRAM, считает недостающие эксперты на CPU параллельно с GPU, читает n-gram-таблицу с SSD, а MTP-слой модели верифицирует несколько токенов за проход [К — `engine/src/core/expert_cache.cpp`, `docs/HOW_IT_WORKS.md`, `docs/paper/Strata-Paper.pdf`].

Три поставляемые части: **десктоп-приложение** (Tauri + Node-host + веб-UI), **терминал** (`strata` CLI: launch/serve/connect/monitor/doctor) и **движок+сервер** (C++/CUDA/HIP/SYCL/Metal ~700 тыс. строк + Python-сервер с OpenAI/Anthropic/Responses-совместимыми API). Интеграция с агентами — первоклассная и *верифицированная*: `strata connect` генерирует конфиги для 9 инструментов (OpenCode, Codex CLI, Claude Code, Cline, oh-my-pi, pi.dev, Hermes Agent, OpenClaw + встроенный DeepSeek Harness), каждый протестирован против живого сервера на 32K контекста [К — `terminal/strata_cli/launch/harness.py`].

Сильные стороны: приватность уровня «никакой телеметрии» с проверяемыми файлами [К — `docs/SAFETY.md`]; измеренные, честные бенчмарки с указанием железа и ограничений [И]; бесплатность и MIT; продвинутые техники (спекулятивный MTP-декодинг 1,6–1,8×, KV-стриминг, int8/q4_0/k8v4 KV, KVA-аппроксимация, low-RAM режимы).

Ограничения: **узкая модель-специализация** — движок поддерживает только семейство `qwen4exp`-архитектур (Qwen3.8-Flash-Next, Qwen3.6/4-35B-A3B, Hy4-Flash, Inkling 2 Mini); попытка «взять любую GGUF-модель» не сработает — обычные dense-модели (Llama, Mistral) не поддерживаются; минимальные реальные требования — **~37,6 ГБ RAM+VRAM даже для Q2_0** [К — `docs/MODELS.md`]; ЦП-дорожка требует AVX2 в прекомпилированных пакетах [К — `docs/SOURCE_INSTALL.md`; готовые x86-движки требуют AVX2]; старые CPU/интегрированная графика уровня AMD E-350 **не поддерживаются** (вердикт в §4 и §10).

**Вердикт для SuperAgents OS:** Strata подходит как *опциональный* Local Inference Provider для одного класса моделей (большие MoE на «продвинутом» пользовательском железе), подключаемый через существующие OpenAI-совместимые адаптеры LLMRegistry — без замены архитектуры ОС; но он не может быть универсальным локальным провайдером (нет dense-моделей, высокие минимальные требования). Гибрид local/cloud остаётся обязательным (§9).

---

## 2. Техническая архитектура

### 2.1. Три части системы

Из `AGENTS.md` (корень репозитория) [К]:

| Часть | Каталоги | Что это |
|---|---|---|
| **Приложение** | `app/desktop` (Tauri-оболочка, Rust `src-tauri`), `app/host` (Node-хост + веб-UI: `src/`, `server/`) | для пользователей без терминала; установщик Windows/Linux/macOS (Win/Linux без движка внутри — движок докачивается под карту при первом старте) |
| **Терминал** | `terminal/strata.py`, `strata_cli/`, `strata_control/` | команда `strata`: `launch` (управляемый setup+serve), `connect` (конфиги агентов), `serve`, `monitor`, `status`, `doctor`, `models`, `scan`, `downloads`, `bench`, `complete`, `engine calibrate` |
| **Движок и сервер** | `engine/` (C++/CUDA/HIP/SYCL/Metal, ~700 тыс. строк: `src/`, `include/`, `metal/`, `sycl/`), `terminal/serve/` (Python HTTP-сервер) | инференс-движок + сервер с API; `setup.py` — только для source-checkout |

`tools/` — инфраструктура сборки/проверок/бенчмарков (в т.ч. `check_no_ggml.py` — гарантия, что ggml не используется там, где нельзя; `capability_table.py` — генератор матрицы совместимости).

### 2.2. Ответственность подсистем

- **`engine/src/`** (ядро, [К]): `core/` — жизненный цикл: `expert_cache.cpp` (адаптивный кэш экспертов в VRAM, 1 036 строк, с CUDA VMM и NVML-загрузкой на Windows), `remote_experts.cpp`/`peer_experts.cpp` (эксперты второго GPU-«помощника»), `conversation_*` (KV/состояние диалога, spill, snapshot), `arch_defaults.cpp`; `kernels/` (CUDA/HIP/SYCL ядра, `native_mmvq.cu` — interleaved матвек с пер-карточными таблицами); `ngram/` (`ple_reader.cpp` — чтение PLE/n-gram-таблицы с SSD); `spec/` (`controller.cpp`, `draft_policy.cpp`, `suffix_drafter.cpp` — спекулятивный декодинг); `prefill/` (GEMM/GDN ядра); `mgpu/` (топо-зонд PCIe, placement); `tp/` (MPI/NCCL для мульти-GPU); `qwen35/`, `q4lite/`, `hy4flash/`, `inkling2/`, `ling32/` — семейства моделей; `bridge/`, `plan/`, `platform/`, `comm/`, `artifact/`, `image/`, `quant/`, `split/`, `program/`.
- **`terminal/serve/server.py`** (~9 400 строк, [К]): HTTP-сервер на stdlib; эндпоинты `POST /v1/chat/completions` (OpenAI), `POST /v1/messages` (Anthropic), `POST /v1/responses` (OpenAI Responses, под Codex CLI), `/health`, `/metrics`, `/v1/telemetry`, `/v1/models`; слоты/группы конвейера, admission control (`max_queue`, `queue_timeout`), реплики, защиты (DNS-rebinding `host_allowed`, Host-чеки без ключа), `mcp.py` — MCP-хаб для чата (`McpHub`, stdio и Streamable HTTP, имена `<server>__<tool>`), `prometheus.py`, `owner_guard.py`.
- **`terminal/strata_cli/launch/harness.py`** [К]: реестр 9 харнессов (см. §5).
- **`app/host/server/agent/`** [К]: агентный мост веб-приложения — `agent-bridge.mjs` (чат→сессия харнесса, approvals waterfall), `harness-runtime.mjs` (пин DSH-процесса, фильтрация env: `SECRET_NAME = /(KEY|TOKEN|SECRET|PASSWORD|PASSWD|CREDENTIAL|AUTH)/i`, whitelist `KEEP` для PATH/прокси и т.п.), `plugins/strata-gate.mjs` (гейт одобрений), `context-budget.mjs`/`context-fit.mjs`/`context-optimizer.mjs` (бюджет контекста), `model-routes.mjs`, `blocked-folders.mjs`, `browser-view.mjs` и др.
- **`terminal/strata_control/`** [К]: ~40 модулей управления: `acquisition.py` (загрузки), `feed.py`/`signing.py` (подписанный фид обновлений), `cgroup_memory.py`, `cpu_affinity.py`, `autotune.py`, `calibration.py`, `vision_reader.py`, `discovery.py` и т.д.

### 2.3. Загрузка модели, планирование, хранение

- **Дистрибуция моделей**: пакеты с Hugging Face (ISTA-DASLab рекомендован, Unsloth, Gyro, Strata-паки), скачивание параллельным ranged-загрузчиком (коммит 56c227d), фиксированные SHA-256 и размер, стоп при исчезновении пиннутой версии [К — `docs/SAFETY.md`].
- **Подготовка**: GGUF → trunk-view/pack конверсии (`terminal/tools/qwen4_split_gguf.py`, `iq_pack.py` — байт-точные срезы без переквантования; PLE-таблица 11,5 ГБ остаётся в шарде и читается `--ple-gguf`) [К — `docs/QWEN4_35B.md`]. Prepared-файлы пишутся в собственную папку `models/<family>/prepared/<quant>`.
- **Планирование**: сервер — слоты/конвейерные группы, admission control; движок — адаптивный кэш экспертов подстраивается под диалог; `--adapt-every` отслеживает «горячесть» экспертов [К — `docs/DETAILS.md`]. Autotune: quick ~20 мин / thorough ~2 ч [К — `docs/TERMINAL_LAUNCH.md`].
- **Хранение**: модели в папке данных приложения (`%LOCALAPPDATA%\Strata\install` на Windows / `~/.local/share/strata/install`); конфиги `strata-<model>.json`; соединения — owner-private в `%APPDATA%/Strata/connections` [К — `docs/TERMINAL.md`].

### 2.4. Квантование и упаковка

Поддерживаемые форматы [К — `docs/MODELS.md`, `docs/QUANTS.md`]: GGUF-кванты llama.cpp (Q2_0, IQ2_XS, IQ3_XXS, IQ3_S, IQ1_M, UD-Q4_K_XL, UD-Q5/Q6, Q8_0); собственные Strata-паки Compact/Balanced/Ultra (11,49/22,64/28,08 ГБ для Qwen4-35B-A3B); SQ-паки Hy4-Flash; Gyro TQK6/TQK7/TQ2_T; экспериментальные NVFP4; INT8/FP4-эксперты (Intel), q4_lite-геометрия. CPU-кванты исполняются AVX-512 VNNI-полосами (KQ512), AVX2-фолбек (`STRATA_CPU_IQ_ALL_EXACT1`), есть SSE4.2-экспериментальные сборки для старых CPU [К — `docs/DETAILS.md`, `engine/CMakeLists.txt:52-55`].

---
## 3. Диаграмма исполнения GPU→RAM→SSD

### 3.1. Кто что делает (по `docs/HOW_IT_WORKS.md` и `docs/paper/Strata-Paper.pdf`) [К/И]

```mermaid
flowchart TB
    subgraph SSD["SSD (таблица поиска)"]
        N["28,8 ГБ n-gram / PLE-таблица<br/>(per-layer embeddings, IQ4_NL)<br/>читается построчно через кэш ОС;<br/>--ple-io direct / ram / mmap"]
    end
    subgraph RAM["RAM (все 24 576 экспертов)"]
        E["Эксперты: 34-50 ГБ (Q2_0..IQ3_S), pinned<br/>+ CPU-пул: AVX-512/AVX2 ядра<br/>считает эксперты, которых нет на GPU,<br/>параллельно с GPU"]
        KV["KV-кэш при стриминге (от 64K):<br/>~13,7 КБ/токен в RAM (1,7 ГБ при 128K)"]
    end
    subgraph GPU["GPU (VRAM: 'горячее' подмножество)"]
        A["Attention + DeltaNet миксеры, гейты,<br/>роутеры, shared-эксперты, головка вывода,<br/>MTP-слой драфта"]
        C["Адаптивный кэш экспертов:<br/>~700 экспертов на каждый лишний ГБ;<br/>заполняет остаток VRAM, учится на диалоге"]
        KVR["Resident-часть KV (~32K ячеек),<br/>остальное стримится из RAM"]
    end
    GPU -->|"DRAM через PCIe: эксперты следующего<br/>слоя летят на GPU, пока текущий<br/>attention работает"| RAM
    RAM -->|"PLE-строки по запросу токена"| SSD
    MTP["MTP-слой: драфт до 3 токенов<br/>+ prompt-lookup до 5 (до 12 флагами)<br/>одна проверка всех 48 слоёв = 2,4-3,2 ток/проход<br/>итог: 1,6-1,8x быстрее"]
    GPU --- MTP
```

Ключевые технические решения, подтверждённые кодом [К]:

- **Кэш экспертов** — `engine/src/core/expert_cache.cpp`: сегментированный кэш на CUDA VMM (cuMem*), eviction/продвижение по адаптивной температуре; на HIP/Metal — без VMM; на Windows+NVIDIA — опциональный NVML-счётчик свободного VRAM всей карты (`STRATA_VRAM_FREE=device`), потому что WDDM-`cudaMemGetInfo` видит только свой процесс (измерено на RTX 5090: 30 994 MiB «свободно» против 24 348 по NVML).
- **Параллельное CPU/GPU исполнение** — недостающие эксперты считаются CPU-пулом (AVX-512 VNNI/AVX2) одновременно с GPU-кэшем; на одно-GPU конфигурациях «CPU-подмножество» эксперт-пула для коротких чанков (`STRATA_RDNA23_CPU_MOE`).
- **PLE/n-gram с SSD** — `engine/src/ngram/ple_reader.cpp`: небуферизованное чтение (`--ple-io direct`), автопереключение в mmap при медленном диске, `--ple-io ram` когда таблица влезает в RAM; на ротационном HDD — прямой запрет: «rotational disk cannot keep up» [К — `docs/DETAILS.md:1593`].
- **KV-кэш** [К — `docs/DETAILS.md`]: int8 (дефолт), q4_0 (половина памяти, ppl +8–12%), k8v4, `--kv-streaming` (KV в RAM, только читаемая часть в VRAM, от 64K, ~13,7 КБ/токен), `--kv-grow` (KV берёт VRAM по факту роста,expert-кэш возвращает слоты), `--kv-resident 32768`; `STRATA_MTP_ROOM_MIN` — временно использовать 512 decode-only экспертов MTP-слоя (~675 МиБ) как ring-слоты при чтении промпта (+17–23% на 8 ГБ RTX 2060 SUPER [И]).
- **Спекулятивный декодинг** [К/И — `docs/HOW_IT_WORKS.md`, `engine/src/spec/`]: MTP-слой модели драфтит до 3 токенов; верификация одним проходом по 48 слоям — 2,4–3,2 токена/проход в среднем; prompt-lookup до 5 (до 12 через `--lookup-max-t`, CUDA-графы ~20–35 МиБ на размер) — ускоряет редактуры кода на +11–18%, обычную прозу не трогает; **качество не меняется** — драфт только угадывает, модель решает каждое слово.
- **KVA (опт-ин, выкл по умолчанию)** [К — `docs/KVA.md`]: аппроксимация поздних слоёв при чтении длинного промпта (split 36 из 48, хвост 2 048 точный): +11–28% к скорости промпта, −11% к декоду на быстрых GPU; измеренные потери качества задокументированы честно (split 24 валовал задачи — поэтому выкл).
- **VRAM Elastic** [К — `docs/VRAM_ELASTIC.md`]: сервер может отдать/вернуть VRAM-сегменты кэша другим процессам по запросу (shrink до floor 128 слотов).

### 3.2. Память исполнения ≠ долговременная память агента

Важно различать (вопрос задания): **память исполнения модели** — это то, что описано выше (эксперты, KV, PLE — механика инференса, живёт в процессе движка); **долговременная память/знания агента** — Strata сам почти не имеет: у чатов есть история в `app/host` (chat-store), у DSH — своя память сессий, «когнитивная память» упоминается (`cognitive-memory.mjs`), но основной замысел — интеграция с внешними агентами (OpenCode/Hermes/...), которые сами владеют контекстом и инструментами. То есть Strata — **провайдер инференса**, а не система знаний; долговременная память остаётся на стороне SuperAgents OS / внешних харнессов [К — отсутствие memory-подсистемы в коде; `docs/SAFETY.md`].

---

## 4. Матрица моделей и совместимости с железом

### 4.1. Матрица моделей [К — `docs/CAPABILITIES.md`, генерируется `tools/capability_table.py` из `docs/data/capabilities.json`]

| Модель | NVIDIA Win | NVIDIA Linux | DGX Spark | AMD Win | AMD Linux | Intel Arc Linux | Intel Arc Win | Apple Silicon |
|---|---|---|---|---|---|---|---|---|
| **Qwen3.8-Flash-Next** (125B-A6B MoE) | да | да | да | да | да | да | нетест. | да |
| **Qwen3.6-35B-A3B** | да | да | нетест. | да | да | **нет** | **нет** | **нет** |
| **Qwen4-35B-A3B** (q4_lite) | да | да | нетест. | да | да | нет | нет | нет |
| **Tencent Hy4-Flash** | н/п | н/п | н/п | н/п | н/п | н/п | н/п | (собственные SQ-паки 64/96/128 ГБ RAM) |
| **Inkling 2 Mini** | да | да | н/п | да | да | част. | да (только inkling) | нет |

Графические пакеты: `cuda-cuda12` (RTX 20/30), `cuda-cuda13` (RTX 40/50, драйвер 580+), `hip-rdna2/rdna3/rx9070/halo`, `sycl` (только Linux), `metal` (macOS 15+; на macOS 15 промпт ~10× медленнее — фича macOS 26 выключена).

### 4.2. Память: размер модели против фактического потребления [И — `docs/MODELS.md`]

«Фигуры — это веса модели в RAM плюс VRAM; оставьте память ОС и другим приложениям; unified memory считается один раз. Это оценки; конкретный контекст всё равно может не влезть».

**Qwen3.8-Flash-Next (ISTA-DASLab):**

| Квант | RAM+VRAM на модель | Скорость | Качество | Экспертов в шарде 1 |
|---|---|---|---|---|
| Q2_0 | **37,6 ГБ** | быстрая | good | 34 ГБ |
| IQ2_XS | 39,2 ГБ | быстрая | better | 35,5 ГБ |
| IQ3_XXS | 47,0 ГБ | медленнее | great | 43 ГБ |
| IQ3_S | 54,8 ГБ | самая медл. | best (совпадает с полной моделью в опубликованных тестах) | 50 ГБ |
| Coder IQ1_M | ~32 ГБ | н/п | только кодинг | 23 ГБ |

Плюс: MTP-слой ~6 ГБ при первом старте; n-gram-таблица 28,8–29 ГБ на SSD (не считается в RAM); контекст: 8K–512K, KV int8 → 13,7 КБ/токен. Download: 66–76 ГБ для трёх меньших размеров.

**Qwen4-35B-A3B (Strata-паки):** Compact 11,49 ГБ (для 12 ГБ карты), Balanced 22,64 ГБ (24 ГБ), Ultra 28,08 ГБ (32 ГБ); «каждый пак стартует на карте от 6 ГБ или Mac 16 ГБ, быстрее с большей памятью».

### 4.3. Минимальные требования и границы [К]

- **ОС:** Windows 10/11 x64, Linux x86-64, macOS 15+ (Apple Silicon; Intel Mac — не поддерживается) [К — `docs/INSTALL.md`].
- **GPU:** NVIDIA RTX 20xx+ (старые — через CUDA-12 движок, `docs/OLDER_GPUS.md`), AMD RX 6000/7000/9000, Intel Arc (Linux!), Apple M1+; **дискретная GPU не строго обязательна для всех путей** (Arc iGPU LattePanda — community-запуск Qwen4 UD-Q4_K_XL на 61 ГБ shared LPDDR5 [И — bench-results 2026-12-06]), но это экспериментальные зоны.
- **CPU:** прекомпилированные x86-движки требуют **AVX2** (`docs/SOURCE_INSTALL.md:138`); экспериментальные исходные сборки — AVX (Sandy Bridge) или SSE4.2+POPCNT (Nehalem) [К — `engine/CMakeLists.txt:52-55`]. Собственные AVX-512 ядра — по presence-чеку в рантайме.
- **RAM:** минимум ~37,6 ГБ для самой малой поставки Q2_0 Flash-Next; 32 ГБ + 24 ГБ GPU → low-RAM режимы (mapped/resident/budget); 16 ГБ ПК — только маленькие модели (Inkling SQ-10 10,47 ГБ / Gyro).
- **Диск:** SSD обязателен для n-gram-таблицы (random reads); на HDD — принудительно `--ple-io ram` (если таблица влезает в RAM) [К — `docs/DETAILS.md:1593`].
- **Windows 10:** поддерживается [К — `docs/INSTALL.md:21`]; WSL работает с ограничением (KV-стриминг под WSL — нет, драйвер пинит ~1 ГБ [К — `docs/DETAILS.md:202`]); Windows HIP для gfx1151/gfx12 нуждается в `STRATA_VERIFY_ASYNC_LAUNCH` из-за сбоев запуска драйвера (#7915).

### 4.4. Феасибилити-оценка: AMD E-350, 2 ядра, 11,6 ГБ RAM, Windows 10, без дискретной GPU

**Вердикт: НЕ РЕКОМЕНДУЕТСЯ / фактически невозможно.** [К — вывод из документации, не маркетинга]

| Требование Strata | AMD E-350 (Zacate, 2011) | Вердикт |
|---|---|---|
| Дискретная GPU (RTX/Radeon 6000+/Arc) | Radeon 6310 iGPU (2 CUs, VLIW5, ~80 GFLOPS) — не поддерживается ни одним пакетом (HIP-пакеты начинаются с RDNA2 gfx1030) | ❌ |
| Драйвер CUDA 12/13 или ROCm | нет | ❌ |
| AVX2 в прекомпилированных движках | E-350 = SSE3 (нет даже AVX) | ❌ (готовые пакеты не запустятся; исходная сборка SSE4.2 тоже требует POPCNT — есть, но флаг экспериментальный, #394) |
| Минимум RAM ~37,6 ГБ (Q2_0) или ~10,5 ГБ (Inkling SQ-10, минимум) | 11,6 ГБ всего (доступно ~10–11) | ❌ даже для минимального Inkling SQ-10 впритык с ОС; Hy4/Qwen — нет |
| Память под KV/контекст 8K+ | нет запаса | ❌ |
| SSD-таблица | неизвестно, но не главное | н/п |
| 2 ядра 1,6 ГГц для CPU-эксперт-пула (архитектура требует масс-параллелизма CPU-экспертов) | катастрофически мало (бенчмарки движка на Ryzen 5 7600 6 ядер) | ❌ |

Совокупность: ни одно семейство Strata-моделей не имеет пакета для этой машины; CPU-часть архитектуры (эксперты на CPU) на 2 ядрах E-350 без AVX2 не исполняется. Заявление пользователя «не рекомендовать установку, если не поддерживается» выполняется дословно: **не устанавливать**. Альтернатива для такого класса машин — облачные API (или крошечные dense-модели в llama.cpp, вне рамок Strata) [Н — последнее как общий совет, не из репозитория].

---
## 5. Архитектура интеграции агентов

### 5.1. `strata connect` — 9 верифицированных харнессов [К — `terminal/strata_cli/launch/harness.py:293-325`]

| ID | Инструмент | Протокол | Протестированная версия | Файлы конфига | Ключевые пределы (limits) |
|---|---|---|---|---|---|
| `opencode` | OpenCode | chat + tools | opencode 2.2.3 | `~/.config/opencode/opencode.json` (merge) | нужен `limit.input`; картинки включаются, если сервер их отдаёт |
| `codex` | Codex CLI | responses + tools | codex-cli 0.163.0 | `~/.codex/config.toml` + env `STRATA_API_KEY` | н/п |
| `claude-code` | Claude Code | messages + tools | Claude Code 2.1.302 | `~/.claude/settings.json` (merge) + `CLAUDE_CODE_MAX_CONTEXT_TOKENS` | 31 999 budget держится на 8 192 (high) |
| `cline` | Cline | chat + tools | Cline 3.17 | `~/.cline/strata-provider.json` | н/п |
| `omp` | oh-my-pi | chat + tools | omp 18.11.2 | `~/.omp/agent/models.yml`, `config.yml` | н/п |
| `pi` | pi (pi.dev) | chat + tools | pi 0.74.2 | `~/.pi/agent/models.json`, `settings.json` | `PI_SKIP_VERSION_CHECK=1` |
| `hermes` | Hermes Agent | chat + tools | Hermes Agent 2026.9.24 | `~/.hermes/config.yaml` + `OPENAI_API_KEY` | отказывается от окон <64K без конфига |
| `openclaw` | OpenClaw | chat + tools | OpenClaw 2026.10.4 | `~/.openclaw/openclaw.json` (merge) | нужен Node ≥ 24.16 |
| `deepseek-harness` | **DeepSeek Harness** | встроен в приложение | DSH 0.2.1-alpha.3 | ничего писать не надо (`built_in=True`) | «собственный кодинг-харнесс Strata внутри приложения Strata» |

Каждая запись («Each configuration was tested against a Strata server at 32K context: one simple prompt... and one tool call... plus streaming, thinking and compaction at about 15K») — т.е. заявка «протестировано» подтверждается методикой в докстринге [К]. `strata connect <id> --check` реально отправляет один промпт и один tool call как это делает приложение, с exit code 0/1 и JSON-отчётом [К — `docs/TERMINAL_LAUNCH.md`].

Генераторы конфигов умны: `output_cap` динамический (4 096 → 1/8 окна на 128K), `compact_at` — доля input limit (52% для 32K), чтобы summarisation-запрос влезал — это следствия реальных багов, найденных тестированием (OpenCode #5006, PR #4230) [К].

### 5.2. Что Strata предоставляет сам, а что делегирует

**Strata-сервер предоставляет** [К]: инференс + три API-диалекта (`/v1/chat/completions`, `/v1/messages`, `/v1/responses`) с потоками, thinking/reasoning, tools/function-calling (в т.ч. парсинг вызовов инструментов — `test_parser_*` ~30 файлов), images/vision, logit bias, спекулятивный декодинг, слоты/параллелизм (до 8), batch, KV-кэш-режимы, `/v1/telemetry`, `/metrics` Prometheus, web-UI чата.

**Внешним агентам делегируется** [К]: агентные циклы, планирование, инструменты, память, UI (OpenCode, Claude Code, Codex...). Strata не пытается заменить их — кроме **встроенного DeepSeek Harness (DSH)** в приложении: агент, который может читать/писать файлы, запускать команды, искать в web, с approval-моделью (§6).

**MCP в обе стороны** [К — `docs/MCP_SERVER.md`, `terminal/serve/mcp.py`]: (а) `terminal/tools/strata_mcp.py` — MCP-сервер управления Strata (install/start/stop/check) для Claude Code/Cursor/Codex — «ваш ассистент управляет Strata»; (б) `McpHub` в `serve/mcp.py` — модель Strata вызывает инструменты из ваших MCP-серверов (stdio/HTTP-транспорт, чистая stdlib, имена `<server>__<tool>`).

**Разделение ответственности по коду**: `agent-bridge.mjs` — «он никогда не фолбэчит на другую модель: чат выбирает маршрут (локальный инстанс или сохранённое API-соединение), отсутствующий маршрут — типизированная ошибка»; «он никогда не реализует Stop убийством харнесса» — Stop = `session/cancel` ровно одного чата [К].

---

## 6. Оценка приватности и безопасности

По `docs/SAFETY.md` (с указанием файлов для проверки — редкая честность) [К]:

| Аспект | Факт | Файлы |
|---|---|---|
| **Телеметрия** | нет: ни аналитики, ни crash-репортов, ни аккаунтов; `PrivacyNotes.tsx`: "Strata sends no usage telemetry" | `app/host/src/components/PrivacyNotes.tsx` |
| **DSH-телеметрия** | харнесс — отдельный MIT-компонент со своим переключателем; Strata запускает его выключенным | `app/host/server/agent/harness-runtime.mjs` |
| **Сеть** | сервер слушает только локальный ПК; доступ извне требует API-ключ; DNS-rebinding-защита (Host-чек без ключа); соединения хранят имя env-переменной, не секрет | `terminal/serve/server.py` (host_allowed, ~7802-7814) |
| **API-ключи** | ключи в env; агентный shell НЕ получает переменные с KEY/TOKEN/SECRET/PASSWORD/CREDENTIAL/AUTH | `harness-runtime.mjs` (SECRET_NAME) |
| **Агентные права** | режимы: **Manual** (дефолт: любое изменение спрашивает; look-only команды `ls`, `cat`, `git status` — можно; редиректы/цепочки/переменные — спрашивают), **Plan** (ничего менять нельзя), **Bypass** (всё без вопросов); web-поиск — один вопрос на чат; запланированные задачи — Plan по умолчанию, «no» на approval | `app/host/server/agent/plugins/strata-gate.mjs`, `profile.mjs` |
| **Чат-папка** | не тюрьма: «Manual mode does not confine it there. What you approve can touch anything your user account can touch» — честно предупреждает | `docs/SAFETY.md` |
| **Файлы на ПК** | все чаты/промпты/картинки/модели локальны | `docs/SAFETY.md` |
| **Загрузки** | подписанный фид обновлений, фиксированные SHA-256+размер, стоп при исчезновении пиннутой версии | `terminal/strata_control/feed.py`, `signing.py` |
| **Offline** | после загрузки модели Strata работает без интернета; сеть — только по запросу (web-поиск агента, обновления) | `docs/SAFETY.md` |
| **Аудит** | **аудита безопасности не было** — задекларировано прямо | `docs/SAFETY.md` |

Оценка: для локального инструмента — образцовая прозрачность (каждое утверждение → файл). Риски остаточные: no-audit; агент в Bypass без ограничений; Windows ACL для connection-файлов «qualification remains open» [К — `docs/TERMINAL.md`].

---

## 7. Анализ бенчмарков

### 7.1. Официальные измерения [И — `docs/DETAILS.md` «Speed (measured)»]

**Железо:** RTX 5070 12 ГБ, Ryzen 5 7600 (6 ядер), 64 ГБ DDR5-5200, Windows, engine 0.1.26, MTP on, кодинг-промпты, 256 токенов вывода. **Полная таблица (ток/с):**

| Квант | Промпт @1K | @32K | @128K | Вывод @1K | @32K | @128K |
|---|---:|---:|---:|---:|---:|---:|
| Q2_0 | 536 | 2 171 | 2 107 | **87,3** | 81,8 | 73,7 |
| IQ2_XS | 534 | 2 092 | 1 752 | 79,6 | 76,3 | 62,7 |
| IQ3_XXS | 482 | 1 745 | 1 602 | 61,9 | 58,5 | 49,0 |
| IQ3_S | 427 | 1 624 | 1 443 | 52,4 | 48,3 | 45,5 |
| Coder | 656 | 2 177 | 2 208 | 58,9 | 54,9 | 43,0 |

Верные оговорки в доках [К]: «выходная скорость зависит от текста» (спекулятивный декодинг ускоряется при высоком acceptance); TTFT = длина промпта ÷ скорость промпта (~4 с при 4K, ~25 с при 32K, 4,5 мин при 262K для Q2_0); «другие карты, другие CPU и более новые движки отличаются». 262K для IQ3_XXS/IQ3_S не измерялись (64 ГБ ПК упирается в предел).

Paper [И]: «95 токенов в секунду при 4K на Q2_0; 45–95 ток/с по всем трём квантам и контекстам 1K–262K; чтение промптов 285–571 ток/с» — консистентно с таблицей.

### 7.2. Community-бенчмарки [И — `docs/COMMUNITY_BENCHMARKS.md`, bench-results/]

Реальные подтверждённые запуски (декабрь 2026): RX 7900 XTX 24 ГБ + 32 ГБ RAM (Qwen4 UD-Q4_K_XL); RTX 5070 12 ГБ + 126 ГБ (Qwen4 Ultra Loop, 262K); RTX 3090 24 ГБ + 96 ГБ (стандартный бенчмарк); **LattePanda Sigma 2 (Arc B390 iGPU, 61 ГБ shared LPDDR5) — Qwen4 UD-Q4_K_XL на 262K** (интегрированная графика!); RX 9070 XT (4 семейства движков, 122–155 ток/с agent); RX 6900 XT 16 ГБ (кастомный Q6_K, 393K контекст, ~104 ток/с decode, «KFD GPU pauses in most runs»); RTX 5060 Ti + 3080 dual (trunk-40 split, decode 173,9 ток/с, ноль SSD-reads).

Стандартизированный протокол: `strata bench run` (12 sanity-чеков, фиксированные промпты, модель-карта sampling, 2–4 мин) [К — `docs/BENCHMARK_PROTOCOL.md`].

### 7.3. Ограничения и оговорки [К]

- Измерения датированы версиями движка (0.1.14/0.1.22/0.1.26), «не измерены заново» против помечено † в таблицах.
- Дефолтные условия (prefill auto, 8-bit KV >4K, KV-стриминг от 64K, MTP on) — part of заявки.
- Спекулятивные фичи с ML-риском (STRATA_ROUTE_PRIOR=1.5 на 12 ГБ NVIDIA: +15% чат/+37% код, но «copy and code defects» на 2.0 и слабее в длинных агентных сессиях; 0.2.7 включал 1.5 сам, 0.2.8 откатил «owner decision 2026-10-29») — задокументировано с номерами issues.
- KVA — измеренные потери качества (§3.1).

---
## 8. Сравнение с конкурирующими движками

Все конкурентные данные проверены по GitHub/официальным сайтам на 2026-12-14 [К].

| Движок | Лицензия | Звёзды | Суть (архитектура) | Железо | Кванты | Интеграция с агентами | Управление памятью | vs Strata |
|---|---|---|---|---|---|---|---|---|
| **Strata** | MIT | ~63 тыс. | специализированный C++/CUDA/HIP/SYCL/Metal движок **под архитектуру qwen4exp MoE**: адаптивный кэш экспертов, CPU/GPU параллелизм, PLE-таблица с SSD, MTP-спекуляция | NVIDIA RTX 20+, AMD RDNA2+, Intel Arc (Linux), Apple M1+, CPU-дорожка AVX2/AVX-512 | GGUF-подмножество (Q2/IQ2/IQ3/IQ4/UD-*) + собственные SQ/Strata-паки; **только qwen4exp-семейство** | 9 верифицированных харнессов + MCP в обе стороны + встроенный DSH | эксперт-кэш заполняет остаток VRAM; KV int8/q4_0/k8v4/стриминг; low-RAM mmap/resident/budget | см. колонки выше |
| **Ollama** | MIT | ~190 тыс. | Go-сервер-обёртка llama.cpp (+MLX на Mac); модельный реестр; `keep_alive` 5 мин; авто FlashAttention; KV-квант q8_0/q4_0; multi-GPU spread | NVIDIA/AMD/Intel/Metal/CPU | GGUF (+MLX на Mac) | OpenAI-совместимый API из коробки; каталог `openai`/`anthropic`-адаптеров; Claude Code/Codex/Copilot CLI заявлены | mmap (наследие llama.cpp), resident-таймаут, спред по картам | Strata быстрее на больших MoE (эксперт-кэш против статического размещения слоёв), но Ollama универсальна (любые GGUF-модели) и проще |
| **llama.cpp** | MIT | ~139 тыс. | C/C++ движок на ggml, v1.0.0; `llama serve` — OpenAI-совместимый сервер; GBNF-грамматики; бэкенды CUDA/HIP/Vulkan/Metal/SYCL/OpenVINO/CANN/WebGPU/CPU; MoE-оффлоад `--n-cpu-moe N` — **статическое размещение слоёв на CPU**, без трекинга частот | почти всё | GGUF | OpenAI-совместимый сервер | mmap, `-ngl`, KV-квант, MoE-статический оффлоад | ключевое архитектурное различие: у Strata — **динамический** адаптивный кэш экспертов + параллельный CPU-расчёт + SSD-таблица; у llama.cpp — статика слоёв и общая пропускная способность шины. Strata — узкая специализация, llama.cpp — универсум |
| **LM Studio** | проприетарное (free personal) | н/п | GUI-приложение; движки MLX + llama.cpp; локальный сервер OpenAI+Anthropic+Jev, MCP задокументирован, SDK TS/Python | NVIDIA/AMD/Intel/Apple | GGUF+MLX | OpenAI/Anthropic API + MCP-доки | GUI-управление, headless, idle-TTL auto-evict | Strata: открытый код и проверяемая приватность vs закрытость LM Studio; Strata — исследовательский движок, LM Studio — продукт |
| **LocalAI** | MIT | ~51 тыс. | само-хост «AI-движок»-агрегатор: 80+ бэкендов (llama.cpp, transformers, vllm) + 18 своих C/C++ бэкендов без Python на инференсе | NVIDIA/AMD/Intel/Apple/Vulkan/Jetson/CPU | GGUF, safetensors, HF, ollama://, oci:// | OpenAI+Anthropic API, tools, realtime TTS/STT | зависит от бэкенда | Strata: один специализированный движок; LocalAI — агрегатор всего; Strata глубже на одной нише |
| **vLLM** | Apache-2.0 | ~99 тыс. | Python/PyTorch серверный движок для датацентров; **PagedAttention** (KV в блоках как виртуальная память: нет фрагментации, преэмпция, prefix sharing), **continuous batching** (покенно-дозированный адмиссион), спекуляция (n-gram/EAGLE/DFlash) | серверные NVIDIA/AMD/Intel/NPU-плагины | FP8/MXFP4/NVFP4/INT4/GPTQ/AWQ/GGUF/compressed | OpenAI-совместимый сервер, Anthropic Messages, gRPC | PagedAttention | противоположные ниши: vLLM — много-пользовательский serving на мощных GPU; Strata — одна большая MoE на одном слабом ПК |
| **MLX / mlx-lm** | MIT | ~29,5/8 тыс. | фреймворк Apple для Apple Silicon (unified memory, lazy compute); Linux-колёса CUDA/CPU; LoRA/файн-тюнинг | Apple (Metal), Linux CUDA/CPU | MLX-кванты (safetensors 4/8-bit) | `mlx_lm.server` (OpenAI-совместимость не заявлена явно — [Н]) | unified memory, rotating KV, prompt caching | на Mac MLX — естественный выбор для широкого модельного ряда; Strata-пак для Mac тоже есть, но модельная свобода меньше |
| **Jan** | Apache-2.0 | ~47 тыс. | Tauri-приложение (llama.cpp движок, варианты cpu/vulkan/metal/cuda12/cuda13/hip); OpenAI-совместимый локальный сервер | широкое | GGUF | OpenAI-совместимый локальный сервер | выбор варианта движка | альтернатива GUI-пути Strata; проще, универсальнее |
| **GPT4All** | MIT | ~77 тыс. | десктоп + SDK на llama.cpp-сборке Nomic; **фактически не поддерживается** (последний датированный релиз v3.0.0 июль 2024; обсуждение сообщества февраль 2026 называет EOL; официального объявления нет [Н]) | CPU/GPU | GGUF (ограниченный Q4_0/Q4_1/FP16+imatrix) | OpenAI-совместимый сервер | mmap | для новых инсталляций не рекомендуется |

**Архитектурное резюме сравнения.** Все универсальные движки (Ollama/llama.cpp/LM Studio/LocalAI/Jan) решают проблему «запустить любую модель хоть как-нибудь» через статический оффлоад; Strata решает обратную задачу — «выжать максимум из одной архитектуры MoE на потребительском ПК» через: (1) динамический адаптивный кэш экспертов (у llama.cpp `--n-cpu-moe` — статические слои, без частотного трекинга), (2) настоящий CPU/GPU параллелизм (универсальные движки чередуют), (3) SSD-таблицу PLE как третью ступень памяти, (4) MTP-спекуляцию с верификацией (vLLM тоже имеет EAGLE/DFlash — но для датацентров). Плата за это: только qwen4exp-семейство и высокие минимальные требования к RAM [К].

---

## 9. Предложение интеграции с SuperAgents OS

Контекст SuperAgents OS (из предыдущего аудита, коммит 1e96f3d, v4.5.0): React 19/Vite 8/TS 6/Zustand/Dexie; ядро с DI+EventBus; LLMRegistry с 7 адаптерами (в т.ч. openai-совместимый BYOK-шлюз) и 11 декораторами; Assistant; Wiki-Brain; Orama BM25; Debate Engine; Research Cockpit; Agent Registry; sync-сервер. Принцип задания: **не заменять существующую архитектуру ОС**.

### 9.1. Роль Strata в SuperAgents OS: Local Inference Provider (опциональный)

| Компонент SA OS | Как интегрируется Strata | Заметки |
|---|---|---|
| **LLMRegistry** | зарегистрировать Strata как ещё один провайдер типа `openai-compatible` с `baseUrl: http://127.0.0.1:8080/v1`; health-check через `/health` и `/v1/models`; ничего в реестре менять не надо — существующий OpenAI-адаптер уже умеет base URL | модель подставлять `strata` (сервер отдаёт один загруженный инстанс); API-ключ — локальный, можно пустой на loopback [К — `docs/DETAILS.md` Quick start] |
| **Assistant Service** | маршрутизация «local vs cloud» на уровне существующего роутинга моделей; в селекторе модели добавить группу «Local (Strata)» с бейджем доступности | не новый сервис — профиль существующего |
| **Agent Runtime** | агенты SA OS говорят с Strata через тот же OpenAI-совместимый адаптер; tool-calling работает (сервер реализует function calling, `test_parser_*`) [К]; **не** пробрасывать агентов в DSH — DSH замещает агентный слой, SA OS сам им является | чёткое разделение: SA OS — агентный слой, Strata — инференс |
| **Model selection / routing** | правило роутинга: «черновые/локальные/приватные задачи → Strata; тяжёлое качество → облачные LLM»; в декораторах LLMRegistry добавить fallback local→cloud при падении инстанса | гибрид обязателен: Strata один инстанс, одна модель, очереди (`max_queue`) ограничены |
| **Multi-agent task allocation** | многие агенты → один слот-сервер: Strata держит до 8 параллельных запросов (fit-to-card: 1 на 12 ГБ) [К — `docs/TERMINAL_LAUNCH.md`]; аллокатор задач SA OS должен квантить параллелизм и учитывать TTFT (~25 с на 32K промпте) | **узкое место**: не «каждому агенту по модели», а «одна модель — общий пул» |
| **Resource-aware scheduling** | опрос `/v1/telemetry` (slots, VRAM, очередь, скорость) → фидер в планировщик SA OS; `owner_guard`/`cache_drop` позволяют просить движок освободить VRAM (VRAM Elastic) [К — `docs/VRAM_ELASTIC.md`] | редкая и полезная фича для co-хостинга с браузером SA OS |

### 9.2. Решения по слоям

1. **[A] Адаптировать**: LLMRegistry — новый провайдер-профиль (OpenAI-совместимый + health + telemetry-поллинг); UI-селектор моделей — группа Local.
2. **[R] Переиспользовать**: весь существующий стек SA OS (агенты, дебаты, Research Cockpit работают поверх любого LLM-провайдера — так и задумано).
3. **[I] Не переносить**: инференс-слой SuperAgents OS не меняется; DSH-харнесс и Strata-приложение не встраиваются; MCP-хаб Strata не нужен (SA OS имеет свой инструментарий) — только API.
4. **Гибрид local/cloud — обоснованный дефолт**: локально — приватность и нулевая стоимость токенов для массовых черновых операций (эмбеддинги можно оставить на Transformers.js; инференс текста — Strata); облачно — качество и пропускная способность. Ресурс-планировщик должен знать три состояния Strata: `not-installed / running / saturated` (телеметрия даёт все три).

### 9.3. Ограничения интеграции (честные)

- Один загруженный инстанс модели на сервер [К — `strata models list --served` «current server instance's model»]; смена модели — restart с новым конфигом.
- 263-коммитный проект одного автора — bus factor; API стабилен, но привязка версии движка к модели жёсткая (engines 0.1.74 при app 0.2.31).
- Минимальные требования (~37,6 ГБ RAM для Q2_0) исключают большинство старых машин — SA OS должен уметь жить без Strata [К].
- Windows-специфика: WSL-путь не рекомендуется (KV-стриминг под WSL нет, драйвер пинит 1 ГБ) [К].

---

## 10. Дорожная карта proof-of-concept

| Этап | Содержимое | Критерий успеха |
|---|---|---|
| **0. Проверка железа (0,5 дня)** | на целевой машине: `curl /health` после `strata launch --family qwen --model q2_0 --yes --no-tui`; прочитать `strata doctor --components --output json` | сервер жив, `/v1/models` отвечает |
| **1. Провайдер в LLMRegistry (2–3 дня)** | OpenAI-совместимый провайдер с baseUrl loopback; health-чек; список моделей = 1 инстанс; цена = 0; поле `local: true` | Assistant шлёт промпт в Strata и получает поток |
| **2. Телеметрия → планировщик (3–4 дня)** | поллинг `/v1/telemetry` (slots, queue, tok/s); метрики в панель SA OS; правило насыщения: очередь > N → маршрутизировать в облако | панель показывает живое состояние; авто-фолбэк срабатывает |
| **3. Мульти-агентное давление (1 неделя)** | 2–4 агента SA OS в параллель против слотов Strata; измерить TTFT деградацию; квантование параллелизма аллокатором задач | нет таймаутов; SLA на TTFT документирован |
| **4. Приватный контур (1 неделя)** | все «черновые» таски (суммаризация Wiki-Brain, черновые дебаты, компиляция контекста) → Strata; финальное качество → облако; счётчик экономии токенов | измеримая экономия + ноль утечек приватных данных наружу на черновом контуре |
| **5. Решение (0,5 дня)** | go/no-go по критериям: скорость/приватность/экономия vs сложность установки у пользователей | ADR-документ в репо SA OS |

Не делать: встраивание DSH, дублирование MCP, попытки «второй модели» на одном сервере.

---
## 11. Точные пути к источникам и ссылки

### 11.1. Репозиторий

- **Repo:** https://github.com/Niko1221/Strata — клон, коммит `53f5815` (2026-12-13), 263 коммита, ~9 500 файлов; лицензия MIT; версии: app/Terminal 0.2.31, Control 0.1.80, engines 0.1.74 (DeepSeek-движки остаются 0.1.59).

### 11.2. Ключевые файлы (все проверены в этом исследовании)

| Тема | Файл |
|---|---|
| Верхнеуровневая архитектура | `AGENTS.md`; `README.md`; `docs/HOW_IT_WORKS.md`; `docs/paper/Strata-Paper.pdf` (9 стр., сентябрь 2026) |
| Установки для агентов | `docs/AI_SETUP.md`; `docs/AI_REFERENCE.md` |
| Требования/железо | `docs/INSTALL.md` (§ «What you need»); `docs/CAPABILITIES.md` (генерируется `tools/capability_table.py` из `docs/data/capabilities.json`); `docs/SOURCE_INSTALL.md:138` (AVX2); `engine/CMakeLists.txt:48-55` |
| Модели/память | `docs/MODELS.md` (§ «Pick by memory», «Will it fit», low-RAM); `docs/QWEN4_35B.md`; `docs/QWEN36.md`; `docs/UNSLOTH_Q4.md` |
| Движок: кэш экспертов | `engine/src/core/expert_cache.cpp` (1 036 строк, CUDA VMM, NVML); `engine/src/core/remote_experts.cpp`; `peer_experts.cpp` |
| PLE/n-gram с SSD | `engine/src/ngram/ple_reader.cpp`; `docs/MMVQ_IL_TABLE.md`; `docs/DETAILS.md:1233` (ple-io), `:1593` (HDD-запрет) |
| Спекулятивный декодинг | `engine/src/spec/controller.cpp`, `draft_policy.cpp`, `suffix_drafter.cpp`; `docs/HOW_IT_WORKS.md` («Guess, then check») |
| KVA | `docs/KVA.md` |
| KV-кэш/память | `docs/DETAILS.md` (§ «Memory modes»: int8/q4_0/k8v4/streaming/grow); `docs/VRAM_ELASTIC.md`; `docs/INKLING_KV.md` |
| Двух-GPU/мульти-GPU | `docs/SECOND_GPU.md`; `docs/MULTI_GPU.md`; `docs/DISJOINT_EXPERT_CACHE.md` (RTX 3080×2, +15,5% генерации) |
| Сервер/API | `terminal/serve/server.py` (эндпоинты в шапке, строки 6, 8444-8509); `terminal/serve/responses.py` (Responses API для Codex); `terminal/serve/server_parts/anthropic_api.py` |
| MCP (обе стороны) | `terminal/serve/mcp.py` (`McpHub`); `terminal/tools/strata_mcp.py`; `docs/MCP_SERVER.md`; `docs/MCP_IMAGES.md` |
| Харнессы | `terminal/strata_cli/launch/harness.py` (9 харнессов, строки 293–325); `docs/TERMINAL_LAUNCH.md` (§ connect, строки 176–203) |
| Приложение/агентный мост | `app/host/server/agent/harness-runtime.mjs` (env-фильтрация, SECRET_NAME, KEEP); `agent-bridge.mjs`; `plugins/strata-gate.mjs` (approvals); `app/host/src/lib/approvals.ts` (approval-карточки) |
| Приватность/безопасность | `docs/SAFETY.md` (полная карта с файлами); `.github/SECURITY.md`; `terminal/serve/test_security.py`; `test_web_api_key.py` |
| Бенчмарки | `docs/DETAILS.md` (§ Speed measured); `docs/BENCHMARK_PROTOCOL.md`; `docs/COMMUNITY_BENCHMARKS.md`; `docs/bench-results/` (дата-папки) |
| Телеметрия (локальная) | `docs/TERMINAL_TELEMETRY_FIELDS.md` (контракт полей); `terminal/serve/prometheus.py` |
| Известные проблемы AMD/Windows | `docs/DETAILS.md:1229` (STRATA_VERIFY_ASYNC_LAUNCH, #7915); `docs/AMD_HIP.md` |

### 11.3. Внешние ссылки (проверены)

- Hugging Face: `strata-engine/Qwen4-35B-A3B-Strata`, `ISTA-DASLab/Qwen3.8-Flash-Next-GSQ-RCO-GGUF`, `unsloth/Qwen3.8-Flash-Next-GGUF`, `agentionai/Qwen3.8-Flash-Next-Gyro-GGUF`.
- Конкуренты (проверены 2026-12-14): github.com/ollama/ollama; github.com/ggml-org/llama.cpp; lmstudio.ai; github.com/mudler/LocalAI; github.com/vllm-project/vllm; github.com/ml-explore/mlx; github.com/janhq/jan; github.com/nomic-ai/gpt4all.

---

## 12. Проверенные факты против маркетинговых заявлений

### 12.1. Что подтверждается кодом/измерениями [К/И]

| Заявление | Вердикт | Доказательство |
|---|---|---|
| «Big AI models on any consumer hardware» | **частично** | поддерживаемое железо перечислено точно (RTX 20+, RDNA2+, Arc-Linux, M1+); «any» — маркетинг: минимум 37,6 ГБ RAM для базовой модели, AVX2; E-350-класс — нет [К] |
| «24 576 экспертов, 10 на токен» | подтверждено | `docs/HOW_IT_WORKS.md`; paper (125B, A6B) [К] |
| «GPU держит горячих экспертов, RAM — все, SSD — таблица» | подтверждено | `engine/src/core/expert_cache.cpp`; `ple_reader.cpp` [К] |
| «1,6–1,8× от MTP-спекуляции» | подтверждено (с оговоркой) | `docs/HOW_IT_WORKS.md`: «one pass... 2,4–3,2 токена» → 1,6–1,8× [И]; качество неизменно — верификация каждого токена моделью [К] |
| «1000+ ток/с чтение промптов» | подтверждено | таблица 2 107–2 236 ток/с на 32K–128K (RTX 5070) [И] |
| «95 ток/с на 12 ГБ карте» | подтверждено | 87,3 ток/с @1K Q2_0 на RTX 5070 [И] |
| «Нет телеметрии, всё локально» | подтверждено | `docs/SAFETY.md` с файлами; `PrivacyNotes.tsx` [К] |
| «Все 9 интеграций протестированы» | подтверждено методикой | докстринг `harness.py`: каждый конфиг прогнан против живого сервера (промпт + tool call + стриминг + компакция ~15K) [К] |
| Модели: Qwen4-35B-A3B / Qwen3.8-Flash-Next / Hy4 / Qwen3.6 / Ornith / Inkling | подтверждено | `docs/CAPABILITIES.md` + `docs/MODELS.md` [К] |
| Загрузки проверяются | подтверждено | SHA-256+размер, подписанный фид, стоп при исчезновении пина [К] |

### 12.2. Что является маркетингом или требует оговорок [Н/Д]

| Заявление | Оговорка |
|---|---|
| «Free, open source, and yours to run» | лицензии **моделей** — отдельные (Qwen-лицензии, Gyro, GSQ-RCO); код MIT, модельные файлы — нет [К — README «Credits and licenses»] |
| Заявления скорости «на любом железе» | таблицы замерены на RTX 5070/Ryzen 5 7600/64 ГБ DDR5; community-результаты варьируют (RX 6900: «KFD GPU pauses in most runs») [И — все с указанием железа] |
| «Strata inference engine supports all Intel, AMD, Nvidia and Apple hardware» (README 1-я строка) | точная матрица уже́: Intel Arc — только Linux (Windows untested), Qwen3.6 не идёт на Intel/Apple; RX 6000 — experimental [К — CAPABILITIES.md] |
| «One-click install» | Windows-специфика (новый терминал, PowerShell-инсталлер), первый запуск докачивает движок и десятки ГБ модели, подготовка файлов занимает время [К — INSTALL.md] |
| Внешние аудиты безопасности | не проводились (задекларировано) [К] |
| Intel Arc на Windows | пакет есть, «no run of this engine on Windows is documented» [К — CAPABILITIES.md] |
| «Телеметрия DSH выключена» | переключатель принадлежит харнессу; заявление корректно для запуска Strata-приложением [К] |

### 12.3. Итоговая формула честности проекта

Strata — редкий случай, когда маркетинговые формулы «any consumer hardware» и «big AI models» имеют **проверяемую мелким шрифтом конкретику**: каждая скорость привязана к железу, каждая незакрытая область задекларирована (untested, experimental, owner decision 2026-10-29 с номерами issues). Риски для будущего пользователя — не сокрытие, а три реальных ограничения: узкая модельная линейка, высокие RAM-минимумы и bus-factor-1 (один автор).

---

*Конец отчёта. 12 разделов; 1 Mermaid-диаграмма исполнения; 9 таблиц; все ключевые утверждения привязаны к файлам репозитория (коммит 53f5815) либо к проверенным внешним источникам (2026-12-14).*

---

## Связанные материалы

- [Агентные рантаймы и координация команд](./research-hub-agent-runtimes.md)
- [Навыки, инструменты и интеграционные поверхности](./research-hub-tools.md)
- [Research Knowledge Map — тематическая карта исследований](./research-knowledge-map.md)

[← Все материалы](./README.md)
