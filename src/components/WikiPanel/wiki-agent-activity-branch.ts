import type { WikiArticle } from './wiki-types';
export const AGENT_ACTIVITY_ARTICLES: WikiArticle[] = [
  {
    "slug": "agent-activity-overview",
    "title": "Активность агентов — архитектура и границы",
    "section": "architecture",
    "tags": [
      "agent-activity",
      "invocation",
      "состояние"
    ],
    "freshness": "documented",
    "sources": [
      "src/kernel/services/agent-service.ts",
      "src/kernel/services/orchestration-service.ts",
      "src/kernel/services/social-gateway/social-routing-service.ts"
    ],
    "related": [
      "agent-activity-runtime",
      "agent-activity-crew-council",
      "agent-activity-invocation",
      "agent-activity-tools"
    ],
    "body": "## Зачем\nМаршрутизация Social Gateway использует наблюдаемую доступность агента. Для этого в ветке расширен учёт активности в существующих подсистемах.\n\n## Принцип\nАктивность исполнения и жизненный статус агента — разные вещи. Неизвестное состояние не равно готовности. Счётчики параллельных запусков должны оставаться положительными до завершения последнего запуска. Завершение работы не должно самовольно снимать паузу.\n\n## Источники\n[[agent-activity-runtime]] · [[agent-activity-crew-council]] · [[agent-activity-invocation]] · [[agent-activity-tools]]\n\n## Ограничение\nНаблюдение локально для соответствующего сервиса; это не распределённая блокировка и не гарантия доступности в будущем."
  },
  {
    "slug": "agent-activity-runtime",
    "title": "Агенты — жизненный цикл и orchestration",
    "section": "components",
    "tags": [
      "agent-activity",
      "invocation",
      "состояние"
    ],
    "freshness": "documented",
    "sources": [
      "src/kernel/services/agent-service.ts",
      "src/kernel/services/agent-service.test.ts",
      "src/kernel/services/orchestration-service.ts",
      "src/kernel/services/orchestration-service.test.ts"
    ],
    "related": [
      "agent-activity-overview"
    ],
    "body": "## Изменения\nAgentService предоставляет наблюдаемое состояние жизненного цикла; неизвестное состояние не подменяется неявным ready. OrchestrationService учитывает перекрывающиеся исполнения и завершение с ошибкой.\n\n## Инварианты\nПока остаётся активное исполнение, агент остаётся занят. Завершение ранее начатого вызова не должно отменять паузу. Ошибка исполнения должна отражаться в состоянии.\n\n## Проверки\nagent-service.test.ts и orchestration-service.test.ts содержат соответствующие сценарии. Прогон в этой ветке не подтверждён."
  },
  {
    "slug": "agent-activity-crew-council",
    "title": "Crew, Council и Debate — учёт активности",
    "section": "components",
    "tags": [
      "agent-activity",
      "invocation",
      "состояние"
    ],
    "freshness": "documented",
    "sources": [
      "src/kernel/services/crew/crew-service.ts",
      "src/kernel/services/council/council-service.ts",
      "src/kernel/services/debate-runtime/debate-sync-manager.ts",
      "src/kernel/services/crew/crew-service-activity.test.ts",
      "src/kernel/services/council/council-service-activity.test.ts",
      "src/kernel/services/debate-runtime/debate-sync-manager-b16.test.ts"
    ],
    "related": [
      "agent-activity-overview"
    ],
    "body": "## Crew\nАктивность связывается с явно привязанным agentId во время выполнения роли. Идентификатор роли сам по себе не является идентификатором зарегистрированного агента.\n\n## Council\nУчитывается явно связанный агент во время подготовки LLM-черновика. Синтетические участники не должны ошибочно отображаться как зарегистрированные агенты.\n\n## Debate\nDebateSyncManager сообщает участников активных сессий, исключая приостановленные. Тесты также описывают независимые владельцы сессий, адресную остановку и завершение.\n\n## Проверка\nСм. тесты activity и debate-sync-manager-b16. Не считать эти тесты подтверждением успешного запуска."
  },
  {
    "slug": "agent-activity-invocation",
    "title": "Invocation Engine — учёт активных исполнений",
    "section": "components",
    "tags": [
      "agent-activity",
      "invocation",
      "состояние"
    ],
    "freshness": "documented",
    "sources": [
      "src/kernel/services/invocation/invocation-engine-service.ts",
      "src/kernel/services/invocation/invocation-engine-service.test.ts",
      "src/kernel/service-registration/phase113-social-gateway.ts"
    ],
    "related": [
      "invocation-social-policy",
      "agent-activity-overview"
    ],
    "body": "## Snapshot\nEngine ведёт process-local счётчик активных исполнений по agentId и время наблюдения. getActiveExecutionSnapshot возвращает count и observedAt.\n\n## Завершение\nУчёт очищается при завершении, ошибке запуска delegate или отклонении completion promise. Параллельные вызовы одного агента учитываются независимо.\n\n## Связь с шлюзом\nAvailability provider использует доступные наблюдения; отсутствие сведений не должно выдаваться за подтверждённую готовность. Snapshot не заменяет claim очереди.\n\n## Проверки\ninvocation-engine-service.test.ts: перекрывающиеся вызовы, неизвестный агент, передача reason, очистка при ошибках."
  },
  {
    "slug": "agent-activity-tools",
    "title": "Tool Runner и LLM — атрибуция активности",
    "section": "components",
    "tags": [
      "agent-activity",
      "invocation",
      "состояние"
    ],
    "freshness": "documented",
    "sources": [
      "src/kernel/services/parity/tool-runner-service.ts",
      "src/kernel/services/parity/tool-runner-service.test.ts",
      "src/kernel/services/llm-bridge/llm-task-executor.ts",
      "src/kernel/services/llm-bridge/llm-task-executor.test.ts",
      "src/kernel/services/chat-executor.ts"
    ],
    "related": [
      "agent-activity-overview"
    ],
    "body": "## Tool Runner\nОтслеживает прямое исполнение инструмента и полный runWithTools loop до завершения. Trail содержит привязку к агенту и runId/taskId.\n\n## LLM Task Executor\nДля инструментов и LLM используется явно связанный agentId, а не идентификатор роли или синтетического участника. Без инструментов используется обычный путь выполнения.\n\n## Chat Executor\nСуществующие пути исполнения и отмены проверяются тестами chat-executor; не следует считать наличие профиля инструментов разрешением на любой вызов.\n\n## Проверки\nТесты tool-runner-service и llm-task-executor описывают атрибуцию и очистку активности. Результаты запуска не подтверждены."
  },
  {
    "slug": "agent-activity-spec",
    "title": "Активность агентов — ТЗ и приёмка",
    "section": "research-plans",
    "tags": [
      "agent-activity",
      "invocation",
      "состояние"
    ],
    "freshness": "documented",
    "sources": [
      "src/kernel/services/social-gateway/social-routing-service.ts",
      "src/kernel/services/orchestration-service.test.ts",
      "src/kernel/services/invocation/invocation-engine-service.test.ts"
    ],
    "related": [
      "agent-activity-overview"
    ],
    "body": "## Требования\n1. Отличать unknown, available, busy, paused и unavailable.\n2. Не приписывать синтетическим ролям активность зарегистрированного агента без явной связи.\n3. Учитывать параллельные исполнения и освобождать учёт при ошибках.\n4. Не снимать паузу при завершении ранее начатой работы.\n5. Передавать маршрутизатору источник и время наблюдения.\n\n## Приёмка\nПроверить unit-тесты AgentService, Orchestration, Invocation Engine, Crew, Council, Debate и Tool Runner; выполнить typecheck. Проверить сценарии нескольких вкладок отдельно: process-local счётчик не является глобальным.\n\n## Статус\nКод и тесты присутствуют в ветке; успешный прогон не подтверждён."
  }
];
