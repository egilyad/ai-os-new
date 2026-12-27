---
{
  "schema": "superagents-inbox-v1",
  "id": "meta-ai-2026-12-27-letta",
  "title": "Letta — stateful runtime и управляемая агентом память",
  "author": "Meta AI",
  "type": "github",
  "source": "https://github.com/letta-ai/letta",
  "direction": "Agent Runtime & Memory",
  "summary": "В сообщении Meta AI Letta (ранее MemGPT) описан не просто как библиотека памяти, а как stateful runtime, где агент управляет собственной памятью и контекстом. Это описание требует сверки с текущей документацией проекта.",
  "value": "Сопоставить агентный runtime и lifecycle памяти с Kernel → Services → Panels и LLMRegistry. Проверить, какие идеи можно использовать без переноса всего runtime и без отказа от local-first.",
  "date": "2026-12-27",
  "state": "review",
  "lifecycleStatus": "analyzing",
  "contribution": {
    "kind": "research",
    "outcome": "proposed",
    "evidence": [
      "https://github.com/letta-ai/letta"
    ]
  }
}
---
# Letta — stateful runtime и управляемая агентом память

## Содержание
В сообщении Meta AI Letta (ранее MemGPT) описан не просто как библиотека памяти, а как stateful runtime, где агент управляет собственной памятью и контекстом. Это описание требует сверки с текущей документацией проекта.

## Польза для SuperAgents OS
Сопоставить агентный runtime и lifecycle памяти с Kernel → Services → Panels и LLMRegistry. Проверить, какие идеи можно использовать без переноса всего runtime и без отказа от local-first.

## Происхождение и проверка
Найдено в экспорте WhatsApp-переписки с Meta AI (период экспорта: 03.07.2026–27.12.2026). Эта карточка фиксирует исследовательскую наводку, а не подтверждённый технический факт. Описание Meta AI, актуальность репозитория, лицензия, активность, возможности и метрики должны быть проверены отдельно перед принятием решения.
