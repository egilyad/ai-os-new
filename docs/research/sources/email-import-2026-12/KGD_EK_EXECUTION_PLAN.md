# KGD_EK_EXECUTION_PLAN.md — Execution Plan for OpenCode

**Проект:** SuperAgents OS · **Компоненты:** KGD + EK
**Версия комплекта:** 1.1 · **Дата:** 2026-12-17 · **Родитель:** [SRC] v1.0 (§24)
**Согласовано со всеми документами комплекта** (ссылки в тексте каждой фазы)
**[v1.1]** Изменения: пилот E1 расширен протоколом Coverage vs Completeness (`KGD_EK_COVERAGE_AND_COMPLETENESS.md` §9 — корпуса-ловушки, эталонные деревья, ablation, H5–H7); фазы E2/E3 дополнены discovery-сервисами и тестами (T-K14–T-K18); гейты ужесточены (T-K16 — обязательный блокер E2). Изменения помечены [v1.1].

---

## 0. Как пользоваться планом (для coding agent)

1. Фазы выполняются **строго последовательно**: E0 → E1 → E2 → E3 → E4 → E5. Каждая фаза — самодостаточный контекст: для её выполнения достаточно документов, перечисленных во «Входах» фазы (для v1.1-механизмов — плюс `KGD_EK_COVERAGE_AND_COMPLETENESS.md` §3/§8/§9), всё ТЗ целиком удерживать не нужно.
2. Каждая фаза имеет 10 обязательных пунктов описания (цель, предусловия, файлы, шаги, зависимости, тесты, критерии приёмки, условия остановки, запреты, отчёт).
3. **Гейты между фазами** обязательны: переход возможен только при выполнении критериев приёмки и отсутствии стоп-условий. Гейт-решение фиксируется в отчёте фазы.
4. Если в фазе обнаружено расхождение комплекта с реальным кодом ОС — оно фиксируется в `KGD_EK_OPEN_QUESTIONS.md` (новый [AU-Q] или закрытие существующего) и решается по правилам `KGD_EK_REPOSITORY_INTEGRATION.md` §4, без самовольного перепроектирования.

## 1. Сводная таблица фаз

| Фаза | Название | Объём (файлы CREATE/MODIFY) | Ключевой гейт |
|---|---|---|---|
| E0 | Repository Audit | 0 CREATE / 0 MODIFY (только отчёт) | все блокирующие [AU-Q] закрыты или заменены fallback |
| E1 | Pilot Prototype [v1.1: + ловушки/эталоны/ablation] | ~10 CREATE (scripts/kgd_pilot/, вне src/) | H1/H2 подтверждены или приняты компромиссы; [v1.1] confusion-эксперимент пройден; H6 разрешён |
| E2 | KGD Core [v1.1: + discovery-сервисы D/E, cycle-инфраструктура] | ~28 CREATE / 2–3 MODIFY | T-K3 + **T-K16 [v1.1]** зелёные; precision ≥ 0.6 на живой выборке 20 gaps |
| E3 | EK Core [v1.1: + External Discovery интеграция, цикл 2-cycle] | ~14 CREATE / 0–1 MODIFY | T-K9 зелёный; цепочка K-E4 полная; reanalyze без fetch; T-K15 |
| E4 | Trust, Contradictions, Metrics [v1.1: + DiscoveryConfidenceEvaluator финальный] | ~5 CREATE / 0 MODIFY | T-K8; метрики = эталон U-K12; T-K18 |
| E5 | UI-полировка, Export, Debates | ~4 CREATE / 1–3 MODIFY | Acceptance [SRC §25] полный; T-K10 |

Оценка размеров фаз рассчитана на ограниченный контекст coding agent: каждая фаза — от нескольких часов до 1–2 сессий работы. **[v1.1]** Если E1 отклонит H6 (источники C/E не дают ценности), фазы E2/E3 выполняются в сокращённой конфигурации (только A/B/D), а External Discovery/Adversarial переносятся в tech-debt-слот — это решение фиксируется в отчёте E1, архитектура не ломается (источники модульные).

## 2. Фаза E0 — Repository Audit

1. **Цель.** Превратить все [AU] в факты: подтвердить/опровергнуть существование и контракты 16 механизмов ОС (таблица `KGD_EK_REPOSITORY_INTEGRATION.md` §3), зафиксировать реальные пути, версии и конвенции. **Никакого кода KGD/EK не пишется.**
2. **Предусловия.** Доступ к репозиторию SuperAgents OS (ветка main). Комплект KGD_EK_SPEC прочитан (минимум: README, REPOSITORY_INTEGRATION, OPEN_QUESTIONS). Протокол аудита — REPOSITORY_INTEGRATION §2 (чек-лист A1–A8 + 16 механизмов).
3. **Файлы.** CREATE: `docs/knowledge-enrichment/E0_AUDIT_REPORT.md` (шаблон — REPOSITORY_INTEGRATION §2.2). MODIFY: нет. При отсутствии тест-инфраструктуры (A1) — отдельная задача «внедрение Vitest» (по решению владельца репозитория; без неё приёмка последующих фаз невозможна).
4. **Пошаговые задачи.**
   1. Снять фактическое дерево `src/` (уровень 3) и конвенции имён (A2).
   2. Прогнать чек-лист по 16 механизмам (REPOSITORY_INTEGRATION §3): grep-маркеры, пути, экспортируемые символы, сигнатуры, версии Dexie, список событий (A7), DI-токены.
   3. Проверить A4 (генератор ID/хэши), A5 (обёртка LLM для моков), A6 (knowledgeCutoff в профилях), A8 (lint-границы).
   4. Заполнить колонку «Реальный путь» в таблице §3 и все [AU-Q], закрываемые E0 (см. OPEN_QUESTIONS, колонка «Чем закрывается»).
   5. Принять решения по спорным механизмам (REPOSITORY_INTEGRATION §4.1–4.6): claims-экстракция, ContradictionDetector, дедуп, порядок адаптеров, дата среза, экспорт корпусов.
   6. Обновить FILE_TREE: статусы MODIFY с реальными путями; конвенция размещения тестов.
   7. Зафиксировать Go/No-Go по фазам E1–E5.
5. **Зависимости от предыдущих фаз.** Нет (первая фаза).
6. **Тесты.** Не применимы (фаза без кода). Критерий — полнота отчёта.
7. **Критерии приёмки.**
   - Все 16 строк таблицы §3 REPOSITORY_INTEGRATION заполнены (путь + решение) или «не найдено + fallback».
   - Все [AU-Q] со статусом «закрывается E0» закрыты фактами.
   - A1 (тест-стек) подтверждён или план внедрения утверждён.
   - FILE_TREE не содержит гипотетических MODIFY-путей (только реальные).
   - Go/No-Go зафиксирован для каждой фазы.
8. **Условия остановки.** Отсутствие блокирующих механизмов без fallback: LLMRegistry (AU-Q6), Embeddings (AU-Q6), EventBus (AU-Q9), Dexie (AU-Q1) — если хотя бы один отсутствует и невозможен fallback по правилам REPOSITORY_INTEGRATION §3, фазы E2+ не начинаются; вопрос выносится владельцу репозитория. Отчёт E0 всё равно сдаётся (с вердиктом No-Go и перечнем препятствий).
9. **Что нельзя делать в этой фазе.** Писать любой код/типы KGD/EK; менять существующие файлы ОС; принимать архитектурные решения вне правил REPOSITORY_INTEGRATION §4; «удобно предполагать» существование механизмов.
10. **Отчёт OpenCode.** `E0_AUDIT_REPORT.md` (структура §2.2 REPOSITORY_INTEGRATION): сводка решений, контракты (копии сигнатур), расхождения с комплектом, точки регистрации с реальными путями, обновлённые [AU-Q], Go/No-Go по фазам. В reply — краткое резюме + список закрытых [AU-Q].

## 3. Фаза E1 — Pilot Prototype (гейт всей программы; [v1.1] расширен)

1. **Цель.** Проверить гипотезы H0–H4 прототипом минимального конвейера (§22 [SRC]) на реальных запросах — **до инвестиций в компонент**. **[v1.1]** Добавлены гипотезы H5–H7 и confusion-эксперимент «Coverage ≠ Completeness» (протокол — `KGD_EK_COVERAGE_AND_COMPLETENESS.md` §9): проверить, находит ли система отсутствующие направления и не путает ли высокое покрытие с полнотой. Скрипты вне кодовой базы ОС (`scripts/kgd_pilot/`).
2. **Предусловия.** E0 принят (Go); доступ к LLM-провайдеру (мини-класс) и web-поиску (для EK-части и External Discovery пилота); ручной разметчик готов размечать ~120 базовых + ~40 discovery-проверок (5–7 часов суммарно); **[v1.1]** для домена 10 — заранее составленное эталонное дерево (~20 подкритериев из 3 независимых источников) и эталонные контрольные вопросы (15–25).
3. **Файлы.** CREATE: `scripts/kgd_pilot/{README.md, corpus_builder.py, kgd_pipeline.py, ek_pipeline.py, discovery_pipeline.py [v1.1], trap_corpora.py [v1.1], reference_trees.py [v1.1], labeling_template.csv, stats.py, results/}` (~10 позиций, FILE_TREE §1). MODIFY: нет.
4. **Пошаговые задачи.**
   1. `corpus_builder`: 8 доменных запросов (§22.1 [SRC]) + **[v1.1]** домены 9 (мультиагентные системы — известные отсутствующие направления) и 10 (эталонное дерево) × корпус N=10.
   2. `kgd_pipeline`: (а) expected-topics + checklist + research-questions; (б) детекция с symptomRef (18 подтипов); (в) cross-check; (г) one-shot конкурент (H0); **[v1.1]** (д) Dependency-проход; (е) Adversarial-проход (judge ≠ аналитик, 100% кандидатов через cross-check).
   3. `ek_pipeline`: gap→query → search → fetch ≤ 2 → extract → категоризация (5 категорий + Unresolved).
   4. **[v1.1]** `discovery_pipeline`: обзорные discovery-запросы → обзорные страницы → извлечение направлений → θ_new-сопоставление → ST-6-кандидаты (ablation: с C / без C).
   5. **[v1.1]** `trap_corpora`: 2 корпуса-ловушки (мультиагентные системы: 4 раскрытых аспекта + 4+ отсутствующих направления; синтетический домен 10: 6 раскрытых + 6 пустых эталонных) — сконструированы так, что v1.0-механика (A+B) дала бы well_covered.
   6. Условия C1/C2/C3 — paired по 8 запросам (§22.3 [SRC]) — **без изменений** (сопоставимость сохранена); [v1.1]-эксперименты вложены в C1.
   7. `labeling_template`: разметка real/phantom/presentation-only (~120) + **[v1.1]** разметка ST-6-направлений (реально-отсутствующее / незначимое / уже-покрытое) и эталонные проверки (~40).
   8. `stats`: Wilson CI, paired-сравнения, кривая закрытия; **[v1.1]** recall/precision против эталонного дерева и контрольных вопросов; ablation-вклады C/E; Jaccard-стабильность карт.
   9. `results/`: зафиксировать промпты, версии моделей, все материалы, рандомизацию (§22.5).
5. **Зависимости.** E0 (стек скриптов, доступ к корпусам); LLM-бюджет ~$1.5–2.5 ([v1.1]: +discovery-прогоны и 2 дополнительных домена).
6. **Тесты.** P-K1…P-K4 (базовые) + **[v1.1] P-K5…P-K8** (TESTING_SPEC §13): ловушки/эталоны/ablation/воспроизводимость.
7. **Критерии приёмки (гейт E1 → E2).** Обязательные результаты пилота:
   - **(а) H1**: precision ≥ 0.7 (Wilson CI нижняя ≥ 0.55 при ~60 проверках) и recall ≥ 0.5 — либо зафиксирован компромисс (усиленный cross-check + план доработки);
   - **(б) H0**: KGD ≥ one-shot + 15 п.п. реальных пробелов — либо зафиксировано упрощение до one-shot;
   - **(в) H2**: закрытие ≥ 20% (минимальный порог; цель 40%) и costPerClosedGap измерен;
   - **(г)** калибровки порогов (θ_cov, θ_same, θ_synd, **[v1.1] θ_new**, веса priority, пороги CoverageLevel/DiscoveryLevel) зафиксированы для constants/thresholds.ts;
   - **[v1.1] (д)** confusion-эксперимент: 100% прогонов на ловушках — discoveryConfidence ≠ high (инженерный гвард); A+B-слепота подтверждена (recall ≤ 0.2);
   - **[v1.1] (е)** H6 разрешён: C+E находят ≥ 20% направлений, пропущенных A+B, при ≤ 30% бюджета — либо источники C/E переводятся в опции (не блокирует E2);
   - **[v1.1] (ж)** H5/H7 зафиксированы (даже отрицательно — это решение о maxCycles и калибровке критериев high).
   Провал (а) или (в) при < 20% → возврат к пересмотру детекции/аффинити без старта E2. Провал (д) → стоп и пересмотр DiscoveryConfidenceEvaluator до E2 (K-E9 не подлежит компромиссу).
8. **Условия остановки.** Бюджет пилота превышает $4 (пересмотр объёма); разметка невозможна → пилот сокращается до автоматических проверок с явной пометкой деградации (но confusion-эксперимент (д) обязателен в любом объёме — он автоматический); LLM-провайдер недоступен.
9. **Что нельзя делать.** Писать код в `src/`; строить UI; менять структуру ОС; использовать пилотные скрипты как основу production-кода (они только проверяют гипотезы).
10. **Отчёт OpenCode.** `scripts/kgd_pilot/results/PILOT_REPORT.md`: таблицы H0–H4 с CI, калибровки порогов, cost-факты, решение go/no-go по E2, все артефакты воспроизводимости. В reply — вердикт по каждой гипотезе одним абзацем.

## 4. Фаза E2 — KGD Core ([v1.1] расширена discovery-сервисами D/E и цикл-инфраструктурой)

1. **Цель.** Рабочая диагностика без поиска: корпус → CoverageMap (3 измерения, 6 метрик, origin) → верифицированные пробелы (18 подтипов) с приоритетами; **[v1.1]** Dependency/Adversarial-проходы, DiscoveryConfidenceEvaluator, UnansweredQuestion, инфраструктура циклов (lineage, cycle_diff, RepetitionDetector). KGD самостоятельная ценность.
2. **Предусловия.** E0 Go; E1 гейт пройден (включая [v1.1] пункты (д)–(ж)); калибровки порогов (включая θ_new, пороги уровней) доступны; тест-стек работает.
3. **Файлы.** CREATE (FILE_TREE §2): `types/` (5 файлов), `constants/thresholds.ts`, `store/{kgdEkStore,canonicalId,kgdEkRepo}.ts`, `events/kgdEkEvents.ts`, `kgd/{corpusRegistry,importCorpusJson,claimsExtractor,coverageAnalyzer,gapDetector,crossCheckVerifier,gapClassifier,checklists,researchQuestionsBank [v1.1],dependencyAnalyzer [v1.1],adversarialAnalyzer [v1.1],discoveryConfidence [v1.1],unansweredQuestions [v1.1]}.ts`, `orchestrator/{knowledgeEnrichmentOrchestrator,budgetTracker,kgdEkCycle [v1.1]}.ts`, `index.ts`, `ui/{KnowledgeEnrichmentPanel,KgdDashboard,CoverageDiscoveryScreen [v1.1: 3 таба],GapExplorer,GapDetails,useKgdEkState,states}.tsx`, тесты `kgd.unit.test.ts`, `crossCheck.unit.test.ts`, `discovery.unit.test.ts [v1.1]`, `storage.test.ts`, `events.test.ts`, фикстуры ([v1.1] + ловушки, обзорные страницы, эталонные деревья). MODIFY: файл Dexie-схемы ОС (+1 версия, **16 таблиц** [v1.1]); реестр панелей (+1); DI-bootstrap (+registerKnowledgeEnrichment).
4. **Пошаговые задачи.**
   1. `types/` + `constants/` (канон из DATA_MODEL v1.1; калибровки E1).
   2. `store/`: схема v2 (16 таблиц), canonicalId (включая gapFingerprint), репозиторий, каскадное удаление (S-K1…S-K5, S-K9).
   3. `events/`: Zod-схемы kgd:* включая discovery/cycle/unanswered (E-K2/E-K4).
   4. `kgd/corpusRegistry` + importCorpusJson (S-K5, T-K2).
   5. `kgd/claimsExtractor` (U-K1) → `coverageAnalyzer` ([v1.1] шаги 0–4c: working set, research questions, 6 метрик, lineage) → `gapDetector` (U-K3: 18 подтипов) → `crossCheckVerifier` (U-K4) → `gapClassifier` (U-K6) → `checklists` + `researchQuestionsBank`.
   6. **[v1.1]** `kgd/dependencyAnalyzer` (U-K15) → `kgd/adversarialAnalyzer` (U-K14; judge ≠ analyst) → `kgd/discoveryConfidence` (U-K16) → `kgd/unansweredQuestions`.
   7. **[v1.1]** `orchestrator/kgdEkCycle`: гейт цикла, RepetitionDetector, CycleDiffRecord (K-C1…K-C4).
   8. `orchestrator`: state machine KGD-части + цикл (ARCHITECTURE §4/§4a), stageStatus-resume (10 стадий).
   9. UI: экраны 1–4 ([v1.1] экран 2 — три таба) + states (UI-K1…UI-K5, UI-K11).
   10. Интеграционные: T-K1 (KGD-часть), T-K2, T-K3, T-K12, **[v1.1] T-K14 (ST-6-конвейер), T-K16 (честность полноты)**.
5. **Зависимости.** LLMRegistry, Embeddings, Dexie, EventBus, DI, реестр панелей — подтверждённые E0 контракты; fallback importCorpusJson; **[v1.1]** External Discovery (источник C) — только интерфейс и мок-реализация в E2, живая интеграция в E3 (E2 не делает сетевых вызовов).
6. **Тесты.** U-K1…U-K6, **U-K13…U-K16**; S-K1…S-K5, **S-K9**; E-K1–E-K4; T-K1 (до kgd:analysis_completed), T-K2, T-K3 (**блокер**), T-K12, **T-K14, T-K16 (блокер [v1.1])**; UI-K1…UI-K5, UI-K11; R-K1. Производительность — §11 TESTING.
7. **Критерии приёмки.**
   - Все тесты п.6 зелёные; T-K3 и **T-K16** — обязательно.
   - KGD-отчёт по реальному SS-корпусу воспроизводим (K-E6); **[v1.1]** отчёт содержит три измерения раздельно + knownUnknowns; grep по отчёту не находит запрещённых формулировок (K-E9).
   - Живой гейт: precision ≥ 0.6 на быстрой выборке 20 gaps (X-K1).
   - Инварианты K-E1, K-E2, K-E5, K-E6, **K-E8, K-E9, K-C1…K-C4** (R-K1).
8. **Условия остановки.** precision < 0.6 → стоп, возврат к cross-check/калибровкам; **[v1.1]** провал T-K16 (high на ловушке) → стоп, пересмотр критериев DiscoveryConfidenceEvaluator (K-E9 не компромиссуется); падение квот IndexedDB (S-K8).
9. **Что нельзя делать.** Любой EK-код (ek/*), кроме интерфейса ExternalDiscoveryService; поиск/fetch (включая discovery-запросы — только моки); писать в чужие таблицы; менять лимиты без калибровок E1; **[v1.1]** включать источники C/E по умолчанию (default fast/standard).
10. **Отчёт OpenCode.** Файлы; тесты (вывод раннера); живой гейт precision; **[v1.1]** результат T-K16 и пример knownUnknowns-блока из T-K14; отклонения от IMPLEMENTATION_SPEC (с [AU-Q]); инварианты; tech-debt.

## 5. Фаза E3 — EK Core ([v1.1] + External Discovery интеграция и двухцикловой сценарий)

1. **Цель.** Рабочее восполнение: gap → query → retrieval → материалы → находки (5 категорий + Unresolved) с полной provenance и защитой от injection; **[v1.1]** живой External Discovery (источник C) в deep-режиме и полный итеративный цикл KGD↔EK (2 цикла).
2. **Предусловия.** E2 принят; web search / documents-адаптеры спроектированы по контрактам E0; калибровки E1 (θ_new).
3. **Файлы.** CREATE: `ek/{gapQueryBuilder,retrievalOrchestrator,sanitize,enrichmentService,sourceRegistry,reanalyze}.ts`, `ek/adapters/{webSearchAdapter,documentsAdapter}.ts`, `kgd/externalDiscovery.ts [v1.1 — живая реализация: обзорные запросы через адаптеры]`, `ui/{ResearchMonitor,FindingsExplorer,useGapChain,ProvenanceChain}.tsx`, тесты `ek.unit.test.ts` (U-K7–K10), `discovery.integration.test.ts [v1.1]` (T-K15, T-K17), расширение `integration.test.ts` (T-K4–K7, T-K9, T-K13), фикстуры ([v1.1] обзорные survey-страницы). MODIFY: `orchestrator` (EK-переходы + cycle gate wiring), `index.ts` (DI), `types/ek.ts` — при расхождениях контрактов.
4. **Пошаговые задачи.**
   1. `ek/gapQueryBuilder` (U-K7) → `ek/sanitize` (U-K8) → `ek/adapters/` → `ek/retrievalOrchestrator` → `ek/enrichmentService` → `ek/sourceRegistry` → `ek/reanalyze` (как в v1.0).
   2. **[v1.1]** `kgd/externalDiscovery`: discovery-запросы через живые адаптеры (search+fetch+extract таксономий), θ_new-фильтр, ST-6-конвейер, отдельный бюджет (maxDiscoveryQueries), DiscoveryRunRecord (U-K13 на живых моках).
   3. **[v1.1]** Оркестратор: wiring цикла — ek_done → cycle_gate → (утверждение) → kgd_running(cycle+1) с working set из excerpts раундов; RepetitionDetector на живых данных (T-K17).
   4. UI: экраны 5–6 ([v1.1] + гейт-диалог цикла, лента discovery-событий) + ProvenanceChain.
   5. Интеграционные T-K4–K7, **T-K9 (блокер)**, T-K13, **[v1.1] T-K15 (двухцикловой сценарий), T-K17 (повторяющиеся gaps)**.
5. **Зависимости.** E2 (kgd_gap, kgd_vector, discovery-инфраструктура); web search ОС [AU-Q7] или documents-only.
6. **Тесты.** U-K7…U-K10, U-K13 (живые моки); S-K6, S-K7; T-K4, T-K5, T-K6, T-K7, **T-K9**, T-K13, **T-K15, T-K17**; UI-K6, UI-K7; R-K1.
7. **Критерии приёмки.**
   - Все тесты п.6 зелёные; T-K9 зелёный.
   - Полная цепочка K-E4 (включая [v1.1] discoveryRun→direction→aspect — T-K15).
   - reanalyze: 0 fetch / 0 search (T-K7); **[v1.1]** цикл 2 не переfetchивает материалы цикла 1 (мок-счётчики).
   - Живой smoke X-K2 (+ **[v1.1]** discovery-часть: стоимость в пределах maxDiscoveryQueries-бюджета).
8. **Условия остановки.** web-адаптер непригоден → documents-only (как v1.0); **[v1.1]** живой External Discovery стабильно даёт > 50% фантомов после cross-check → перевод C в опцию (решение E1/H6 подтверждается, не блокирует фазу); фантомные Contradictions > 10% → калибровка θ_conflict.
9. **Что нельзя делать.** Trust-уровни/досье (E4); метрики (E4); экспорт (E5); Debates (E5); **[v1.1]** авто-продолжение циклов без гейта (только пользователь).
10. **Отчёт OpenCode.** Файлы; тесты; T-K9 подробно; X-K2 cost-факт; **[v1.1]** T-K15 diff-пример (новые аспекты из находок) и T-K17 диагностика; отклонения; tech-debt.

## 6. Фаза E4 — Trust, Contradictions and Metrics ([v1.1] + финализация DiscoveryConfidence на живых данных)

1. **Цель.** Честность: trust-профили источников, полные досье противоречий, 12+5 метрик, refresh Current Data; **[v1.1]** валидация discoveryConfidence-критериев на живых раундах (H7) и unknowns-конвейер в UI.
2. **Предусловия.** E3 принят; реестр доменов подготовлен; ContradictionDetector-решение из E0.
3. **Файлы.** CREATE: `ek/{trustEvaluator,syndication,contradictionService,refreshService}.ts`, `metrics/metricsCalculator.ts`, `ui/ContradictionViewer.tsx`, `ui/MetricsDashboard.tsx`, тесты (U-K11, U-K12, T-K8, **T-K18 [v1.1]**), `__tests__/fixtures/referenceMetrics.ts` ([v1.1] + discovery-метрики). MODIFY: `ek/enrichmentService`, `ek/retrievalOrchestrator` (marginal-stop), `kgd/discoveryConfidence` ([v1.1] — веса свидетельств по данным эксплуатации), `types/ek.ts`, `index.ts`.
4. **Пошаговые задачи.** 1. trustEvaluator+syndication (U-K10); 2. contradictionService (U-K11; решение E0 по ContradictionDetector); 3. metricsCalculator (12 метрик + **[v1.1] 5 discovery-метрик** §12a ARCHITECTURE; U-K12); 4. refreshService; 5. UI экраны 7–8 (+ **[v1.1]** unknowns-виджеты); 6. **[v1.1]** T-K18 (unknowns-конвейер: конвертация/dismiss/остаются) + X-K5 (живой корпус-ловушка).
5. **Зависимости.** E3; курируемый реестр доменов.
6. **Тесты.** U-K10 (полный), U-K11, U-K12, **U-K16 (финальный)**; T-K8, **T-K18**; UI-K8, UI-K9; R-K1.
7. **Критерии приёмки.** Все тесты зелёные (T-K8, T-K18); досье полное; метрики = эталон (12+5); weights зафиксированы; strong confirmation ≥ 2 кластеров; **[v1.1]** X-K5: на живой ловушке discoveryConfidence ≠ high.
8. **Условия остановки.** Фантомные споры > 10% → калибровка; реестр доменов не поддержан → llm_heuristic-классы с деградацией в Known Limitations; **[v1.1]** H7 провален на живых данных (high на ловушке) → стоп, перекалибровка критериев high (K-E9).
9. **Что нельзя делать.** Экспорт/Debates (E5); менять формулы метрик без эталона; скалярный trust; **[v1.1]** повышать discoveryConfidence без внешних свидетельств.
10. **Отчёт OpenCode.** Файлы; тесты; решение ContradictionDetector; пример досье; метрики vs эталон; **[v1.1]** X-K5-результат; tech-debt.

## 7. Фаза E5 — UI, Export and Debates Integration

1. **Цель.** Завершённость: экспорт raw+result (14 секций), интеграция Debates (если подтверждён E0), refresh-бейджи, нагрузочные тесты, полный регресс.
2. **Предусловия.** E4 принят; MarkdownExporter-контракт из E0; Debates-контракт из E0 (или решение «пропустить без блокировки»).
3. **Файлы.** CREATE: `export/{kgdEkExporter.ts, renderMarkdownFallback.ts (только если E0 отклонил MDE)}`, `ui/*` — финальные штрихи (refresh-бейджи в FindingsExplorer), тесты T-K10, T-K11, regression.test.ts полный. MODIFY: панели SS/RSS/SES — кнопка «Диагностировать этот корпус» (опция, если E0 подтвердил точки входа); реестр Debates — при экспорте спора (E5-опция).
4. **Пошаговые задачи.**
   1. `export/kgdEkExporter`: AST 14 секций → MarkdownExporter (или fallback-рендер).
   2. T-K10 (экспорт: все секции, хэши совпадают), T-K11 (gap-спираль: 4-й раунд блокируется).
   3. Refresh-бейджи + X-K3 (E2E refresh).
   4. Debates-интеграция: экспорт ContradictionRecord → тема дебатов (контракт E0; иначе — пункт пропускается с записью).
   5. Кнопки «Диагностировать» в панелях SS/RSS/SES (deep-link на KgdDashboard).
   6. Нагрузочные: §11 TESTING (производительность на целевом железе); X-K4 (экспорт E2E).
   7. Полный регресс R-K1…R-K3 + Acceptance [SRC §25] чек-листом.
5. **Зависимости.** E4; контракты MarkdownExporter/Debates/панелей из E0.
6. **Тесты.** T-K10 (**блокер**), T-K11; UI-K10 (полная матрица состояний); X-K1…X-K4 (E2E вручную); R-K1…R-K3; производительность §11.
7. **Критерии приёмки.**
   - Acceptance [SRC §25] — все 12 пунктов зелёные (проверяются по чек-листу с ссылками на тесты).
   - Все тесты комплекта зелёные; обязательные блокеры T-K3/T-K9/T-K8/T-K10 — зелёные.
   - Производительность §11 TESTING на целевом железе.
   - Экспорт: raw+result воспроизводимы (повторный экспорт идентичен).
8. **Условия остановки.** Debates-контракт не подтверждён → пункт пропускается (не блокирует); MarkdownExporter несовместим → включается fallback-рендер с tech-debt записью; производительность ниже порога > 2× → пересмотр Web Worker/чанков (задача в tech-debt, не стоп фазы).
9. **Что нельзя делать.** Новые фичи сверх Acceptance; изменения архитектуры; ослабление тестов для «зелёности».
10. **Отчёт OpenCode.** Файлы; полный тест-рапорт; чек-лист Acceptance [SRC §25] пункт-за-пунктом с evidences (ID тестов); результаты нагрузочных; список всех tech-debt; финальное резюме компонента.

## 8. Сквозные правила для всех фаз

- Любой факт о коде ОС, обнаруженный в фазе, но не покрытый E0, — новый [AU-Q] в OPEN_QUESTIONS + решение по правилам REPOSITORY_INTEGRATION §4.
- Каждая фаза заканчивается прогоном регресса R-K (инварианты K-E1…K-E7 не нарушаются изменениями).
- Коммит-дисциплина: одна фаза — ветка `feature/kgd-ek-E<n>`; merge только при зелёных критериях приёмки.
- Расхождение «комплект vs реальность», которое нельзя решить правилами §4 REPOSITORY_INTEGRATION, — стоп и вопрос владельцу (в отчёте фазы), не самовольное решение.
