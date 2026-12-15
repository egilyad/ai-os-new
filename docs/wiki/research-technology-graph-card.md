<!-- АВТОСГЕНЕРАЦИЯ: файл создан scripts/gen-wiki-docs.mjs из корпуса Wiki (src/components/WikiPanel). Не редактировать вручную. -->

# Herdr — Technology Graph Card

> Раздел: **Исследования и технологии** · Статус: documented · Теги: исследования, herdr, integration, superagents-os

Источники: `docs/research/sources/TECHNOLOGY_GRAPH_CARD.md`

# Herdr — Technology Graph Card

- **Technology ID:** herdr-core
- **Category:** Agent Runtime / Terminal & Process Infrastructure
- **Repository:** https://github.com/herdrdev/herdr-core (core), https://github.com/herdrdev/herdr-app (GUI-клиент)
- **Documentation:** https://herdr.dev/ ; API: herdr-core/schema/hc.openrpc.json (39 методов, protocol generation 1)
- **Version / Commit:** 0.1.23 / e7e842e (core, 2026-12-05); 0.1.20 / a5b0c75 (app, 2026-12-04)
- **Main Capabilities:** персистентные PTY-сессии (holder-архитектура, самовосстановление core);
  JSON-RPC управление (run/read/send/wait/kill/exec/…); статусы агентов OSC 7501; события
  real-time; агент-к-агенту (parent/children/notes); мульти-машины SSH/--via; Home p2p (iroh/QUIC);
  Windows первый класс (ConPTY + свой DLL, Job Objects).
- **Architecture:** три процесса: core-демон (socket/named-pipe JSON-RPC) + holder (владеет PTY,
  переживает краш core) + клиенты (`hc` CLI / herdr-app / любой внешний). UI полностью отделён.
- **Dependencies (нашей стороны):** бинарник `hc` ~8.6 МБ (SHA-256 из latest.json), никаких npm-пакетов.
- **Integration Opportunities:** внешний runtime для SuperAgents OS: терминальные сессии внешних
  coding-агентов (claude/codex/…), статусы → EventBus, AGEMS-задачи с реальным исполнителем;
  вариант A+C+D (adapter). См. 05/06/07 досье.
- **Limitations:** нет локальной аутентификации (доверие = ОС-аккаунт); API 0.x-preview;
  один мейнтейнер; TUI «Herdr 1.x» недоступен и его CLI не существует; Windows не проверена
  нашими экспериментами (Linux-only sandbox).
- **Evidence:** 01_SOURCE_AUDIT.md (пути к коду), experiments/EXPERIMENT_LOG.md (18/19 PASS на
  реальном бинарнике), references/REFERENCES.md.
- **Research Status:** завершено 2026-12-05 (Stage I–VII).
- **Final Recommendation:** **ИНТЕГРИРОВАТЬ частично — вариант A+C+D**: herdr-core как внешний
  runtime + Herdr Adapter в kernel ai-os + первичный use-case «инфраструктура coding-агентов».
  Не встраивать как crate (B) и не реимплементировать (E). Опционально: заимствовать идеи
  (holder-паттерн, OSC-статусы, additive-only API-дисциплина). Отдельная фаза 0 (vendor бинарника)
  и этапы 1–7 — в 08_IMPLEMENTATION_ROADMAP.md.

---

## Связанные материалы

- [Herdr: серия интеграции рантайма](./research-hub-herdr.md)
- [Research Knowledge Map — тематическая карта исследований](./research-knowledge-map.md)

[← Все материалы](./README.md)
