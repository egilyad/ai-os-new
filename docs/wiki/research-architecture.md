<!-- АВТОСГЕНЕРАЦИЯ: файл создан scripts/gen-wiki-docs.mjs из корпуса Wiki (src/components/WikiPanel). Не редактировать вручную. -->

# Diagrams (Mermaid)

> Раздел: **Планы и спецификации исследований** · Статус: documented · Теги: исследования, herdr, integration, superagents-os

Источники: `docs/research/sources/ARCHITECTURE.md`

# Diagrams (Mermaid)

## Текущее состояние и предложение
```mermaid
flowchart LR
  subgraph SAO["SuperAgents OS (браузер + node)"]
    P[Panels UI] --> K[Kernel: DI + EventBus]
    K --> AS[AgentRuntime/Orchestrator — LLM-агенты]
    K --> TB[ToolService + approval]
  end
  subgraph HERDR["Предлагаемо: Herdr Adapter (новая фаза)"]
    HC[HerdrClientService] -->|spawn hc connect| CORE
    EB[HerdrEventBridge] -->|events.subscribe| CORE
  end
  K -.->|новая фаза регистрации| HERDR
  CORE[herdr-core демон] --> HOLD[holder процесс] --> PTY1[claude CLI]
  HOLD --> PTY2[codex CLI]
  HOLD --> PTY3[shell]
  EB -->|herdr:* события| K
  TB -->|t-herdr-* инструменты + approval| HC
```

## Жизненный цикл сессии (проверено экспериментально)
```mermaid
sequenceDiagram
  participant OS as SuperAgents OS (адаптер)
  participant HC as hc (JSON-RPC)
  participant T as терминал-сессия (агент)
  OS->>HC: terminal.run {argv:[claude], name, bg:true}
  HC-->>T: spawn PTY + env HC_TERMINAL_ID
  T-->>HC: OSC 7501 state=idle
  OS->>HC: events.subscribe (стрим)
  OS->>HC: terminal.send "задача"
  T-->>HC: OSC 7501 working → done (+текст результата)
  HC-->>OS: события status/turn; terminal.read → текст
  OS->>HC: terminal.kill (после approval)
  HC-->>OS: finished {reason:killed}
```

---

## Связанные материалы

- [Herdr: серия интеграции рантайма](./research-hub-herdr.md)
- [Research Knowledge Map — тематическая карта исследований](./research-knowledge-map.md)

[← Все материалы](./README.md)
