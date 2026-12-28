# Public Demo memory, research and session boundary audit — Pass 130

Date: 2026-12-28  
Audited base: `442b5e85aba595c9ac76218c7ede5c6f11f55f93`

## Scope

Reviewed the operational chat, session, agent journal, memory, federated memory, memory transfer, research cockpit, Gemini research and time-machine panels.

## Findings

### Chat and sessions

- `ChatPanel` imports the Kernel storage adapter, settings service, orchestrator, key service and event bus. It also reads key state, session stores, lens state and model configuration.
- `ChatSessionsManagerPanel` reads the chat store and runtime session-manager service.
- These are live conversation and runtime surfaces, not Demo-safe components. Public Demo must not invoke models, access user sessions, enumerate provider keys or write conversation history.

### Agent history and journal

- `AgentJournalPanel` reads and mutates the live agent journal service and subscribes to journal events.
- Agent history and activity streams may contain user-specific operational data.
- Demo may show curated descriptions and explicitly synthetic agent examples only.

### Memory and knowledge

- `MemoryCenterPanel` uses `memoryService`, `wikiBrainService` and `crystalVault`.
- `MemoryPanel` reads and mutates live memory, imports records, clears collections, and updates memory configuration.
- `FederatedMemoryPanel` manages remote memory nodes and sync operations.
- `MemoryTransferPanel` exports, previews and imports memory data.
- `MemoryGraph` and memory statistics must not be populated from the user's local knowledge base in public Demo.
- Public Demo memory pages must use static explanatory content or a small Demo-owned synthetic dataset. No localStorage, Dexie, Crystal Vault, sync endpoint or user memory may be accessed.

### Research

- `ResearchCockpit` reads live research engine, router, budget, memory and API-key services.
- `GeminiResearchPanel` delegates to the live Gemini research service and provides search, fact-check, summary and review workflows.
- Research routes in Demo must not issue provider requests, spend budgets, expose key state or read personal research sessions. Show static workflow descriptions and synthetic evidence samples only.

### Time Machine and configuration history

- `TimeMachinePanel` reads, creates, compares, restores and deletes snapshots through the live time-machine service.
- `ConfigHistoryView` reads snapshots and restores configuration through the snapshot service.
- These are privileged local recovery functions. Demo must explain them without listing or restoring actual snapshots.

### Export surfaces

- `ChatExportPanel` exports chat data and uses browser clipboard/download capabilities.
- Even when an export utility does not import Kernel directly, it can expose private conversation content. Do not mount it in public Demo.

## Public Demo policy

| Area | Allowed presentation |
|---|---|
| Chat / sessions | Empty informational preview; no model or session access |
| Agent journal / history | Synthetic examples only, clearly labeled |
| Memory center / palace | Static explanation or synthetic sample records |
| Federated memory | Explain topology; no remote nodes or sync |
| Memory transfer | Explain supported formats; no import/export |
| Research cockpit / Gemini research | Static workflow and synthetic evidence; no provider calls |
| Time Machine / config history | Explain snapshots; no real snapshot access or restore |
| Chat export | Explain formats; no conversation data or download |

## Architecture rule

Demo must not import these operational panels or their Kernel-backed services. Any interactive examples must be implemented as Demo-owned components with in-memory synthetic data, no persistence and no network calls.

All navigation entries remain visible. The local desktop application retains its existing capabilities and navigation. This audit does not remove or alter the old Sidebar.

## Verification

Source audit and policy documentation only. No claim is made about browser runtime tests, production deployment or end-to-end Demo behavior.
