# Navigation migration — pass 8: Assistant, Agents, Knowledge

Static source inspection, not runtime verification.

## Assistant → Workspace
AssistantPanel uses assistant-store for messages, session selection, provider/model, cancellation and browser-use health. Keep the conversational surface as a primary workspace. AssistantAdminPanel uses the same store for session and model administration; candidate settings subview, not a second chat. Preserve browser takeover/approval controls and session context; do not move browser control to a separate app.

## Agents → Agents
AgentsPanelContainer uses agent, version, tool and role services. AgentDetailPanel uses repository, approvals and chat services. Existing sidebar-tabs already provides profile, identity/routing, tools, memory, hierarchy, approvals, duties, budget, repository, chat, compute, telemetry, safety, handoffs and history. Reuse the detail navigation rather than duplicating these as global sidebar items.

RolesPanel uses role and tool services; keep role library, teams and role configuration distinct from individual agents. RolesConsortia is a candidate teams/consortia subview. AgentJournalPanel uses agentJournalService; keep journal as an agent workspace view with global access. AgentComparisonPanel is a comparison tool, not the agent list. Agent protocol and marketplace remain distinct tools until their operations are audited.

## Knowledge → Knowledge
KnowledgePanel uses memoryService and knowledgeService and has graph editing UI. Keep it distinct from Memory Center and AI Graph Builder: knowledge browsing/editing, memory storage and graph generation are different tasks. Knowledge generator and topic graph are candidates for contextual links, not assumed duplicates.

## Proposed structure
- Workspace / Assistant: chat, sessions, browser controls; admin settings as contextual link.
- Agents / Agents: directory and agent detail; Roles, Teams, Journal, Compare as sibling views.
- Knowledge / Knowledge: graph and knowledge tools; specialized generators as linked views.

## Open checks
Verify route consumers, actual role/team tabs, deep links, state ownership, approval boundaries and mobile behavior before implementation. No routes or code changed. This pass is a spot check, not a complete inventory.
