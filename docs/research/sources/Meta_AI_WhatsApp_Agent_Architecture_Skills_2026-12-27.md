# Meta AI WhatsApp — agent architecture, skills and capability composition

**Период источника:** 2026-07-03 — 2026-12-27  
**Статус:** исторический synthesis заметок из переписки. Это не текущая архитектурная спецификация и не аудит исходного кода.

## 1. Агентские топологии

В декабрьской подборке перечислялись:
- Supervisor / orchestrator-worker;
- hierarchical teams;
- swarm / handoff;
- debate / council;
- blackboard;
- staged pipeline Research → Analyze → Write → Review.

Репозитории, приведённые в качестве примеров:
- [langchain-ai/langgraph](https://github.com/langchain-ai/langgraph)
- [crewAIInc/crewAI](https://github.com/crewAIInc/crewAI)
- [openai/openai-agents-python](https://github.com/openai/openai-agents-python)
- [NoHarry/kmp-agent-runtime](https://github.com/NoHarry/kmp-agent-runtime)
- [microsoft/autogen](https://github.com/microsoft/autogen)
- [FoundationAgents/MetaGPT](https://github.com/FoundationAgents/MetaGPT)
- [agno-agi/agno](https://github.com/agno-agi/agno)
- [agentscope-ai/agentscope](https://github.com/agentscope-ai/agentscope)
- [pydantic/pydantic-ai](https://github.com/pydantic/pydantic-ai)
- [mastra-ai/mastra](https://github.com/mastra-ai/mastra)
- [huggingface/smolagents](https://github.com/huggingface/smolagents)
- [langchain-ai/deepagents](https://github.com/langchain-ai/deepagents)
- [microsoft/agent-framework](https://github.com/microsoft/agent-framework)
- [google/adk-python](https://github.com/google/adk-python)
- [JetBrains/koog](https://github.com/JetBrains/koog)

## 2. Tools + Skills + Identity

В августе пользователь обсуждал необходимость, чтобы каждый агент получал подходящие по роли инструменты и навыки. Meta AI предложил разделять:
- Identity/Profile: роль, специализации, provider/model, persona;
- Tools: исполняемые операции;
- Skills: процедуры и методики;
- Orchestration: выбор нужного инструмента и навыка для конкретной задачи;
- Factory/Runtime: сборка и предоставление capabilities агенту.

Важное уточнение из самой переписки: tools и skills уже существовали в системе; открытым вопросом было фактическое связывание их с агентами. Поэтому примеры Tool Registry / Skill Registry / Agent Factory — исторические предложения, которые нельзя считать подтверждённым решением или копировать без сверки с текущими сервисами.

## 3. Каталоги навыков и плагины

### Muse
- [aicodedecode/awesome-muse-skills](https://github.com/aicodedecode/awesome-muse-skills)
- [iamaanahmad/everything-muse](https://github.com/iamaanahmad/everything-muse)
- [win4r/MuseAI-Skills](https://github.com/win4r/MuseAI-Skills)
- [jongouveia/muse-skills](https://github.com/jongouveia/muse-skills)
- [muse-skill-collection/muse-skills-collection](https://github.com/muse-skill-collection/muse-skills-collection)
- [jasonbitsmith/muse-skills](https://github.com/jasonbitsmith/muse-skills)
- [hritik1201/muse-skills](https://github.com/hritik1201/muse-skills)
- [RenaldiRenaldi/skills-muse](https://github.com/RenaldiRenaldi/skills-muse)
- [retpara645/muse-paradox](https://github.com/retpara645/muse-paradox)
- [ikrimabaskoro/muse-mega-skill](https://github.com/ikrimabaskoro/muse-mega-skill)
- [Anil-matcha/awesome-muse-connectors](https://github.com/Anil-matcha/awesome-muse-connectors)
- [cszach/awesome-muse](https://github.com/cszach/awesome-muse)

### Codex / OpenAI / cross-agent
- [openai/skills](https://github.com/openai/skills)
- [openai/plugins](https://github.com/openai/plugins)
- [alpoxdev/awesome-codex-plugins](https://github.com/alpoxdev/awesome-codex-plugins)
- [ComposioHQ/awesome-codex-skills](https://github.com/ComposioHQ/awesome-codex-skills)
- [zhuyansen/awesome-codex-skills](https://github.com/zhuyansen/awesome-codex-skills)
- [Ben-Lau1/codex-skills](https://github.com/Ben-Lau1/codex-skills)
- [mattpocock/skills](https://github.com/mattpocock/skills)
- [sickn33/agentic-awesome-skills](https://github.com/sickn33/agentic-awesome-skills)
- [hotskillsdev/awesome-agent-skills](https://github.com/hotskillsdev/awesome-agent-skills)
- [obra/superpowers](https://github.com/obra/superpowers)
- [affaan-m/ECC](https://github.com/affaan-m/ECC)
- [nextlevelbuilder/ui-ux-pro-max-skill](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill)

Все каталоги — внешние источники. Наличие навыка в каталоге не означает, что он безопасен, совместим или уже установлен в SuperAgents OS.

## 4. Безопасный контур самоулучшения

В беседе обсуждалась лестница изменений:
1. память;
2. процедуры и prompts;
3. skills;
4. код агента;
5. веса модели.

Чем ближе изменение к исполняемому коду или весам, тем выше требования к изоляции и проверке. Полезная общая схема:
- наблюдение и исходное доказательство;
- reflection как гипотеза;
- предложение небольшого изменения;
- тест или внешний feedback;
- review;
- принятие и сохранение версии с возможностью отката.

Референсы:
- [noahshinn/reflexion](https://github.com/noahshinn/reflexion)
- [MineDojo/Voyager](https://github.com/MineDojo/Voyager)
- [jennyzzt/dgm](https://github.com/jennyzzt/dgm)
- [ACE paper](https://arxiv.org/abs/2510.04618)

Самооценка агента не является независимым доказательством. Любое изменение канонической памяти, skills или кода должно иметь evidence, проверку и rollback.

## 5. Связанные материалы

- [Полный каталог GitHub-ссылок](./Meta_AI_WhatsApp_Complete_Source_Index_2026-12-27.md)
- [Memory Evidence Contract](./Memory_Evidence_Contract_2026-12-27.md)
- [ACE source audit](./ACE_Source_Audit_2026-12-27.md)
- [PC Cognitive OS](./Meta_AI_WhatsApp_PC_Cognitive_OS_2026-12-27.md)
