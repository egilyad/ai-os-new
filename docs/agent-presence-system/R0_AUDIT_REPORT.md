# Agent Presence System — R0 Repository Audit Report

**Date:** 2026-12-20  
**Repository:** `egilyad/ai-os-new`  
**Branch:** `feat/component-registry-core`  
**Source:** `AGENT_PRESENCE_SYSTEM_RESEARCH_RU.md` (2026-12-18, retrieved from original Gmail attachment).  
**Audit basis:** current `main` and feature-branch code comparison. Both currently show the same relevant avatar/presence paths, main DB schema v45, no presence module.  
**Status:** R0 audit completed. No Presence runtime code was created or modified.

## 1. Executive conclusion

**A unified Agent Presence System is not implemented.** The repository has real identity, avatar, lifecycle, activity and assistant-face foundations, but no `AgentPresenceService`, `AnimationStateManager`, `CharacterIdentityRegistry`, `CharacterSceneManager`, `AvatarRenderer`, `presenceStore`, Presence event group, or Presence panel.

The foundations are stronger than a blank-slate audit:
- AgentService owns canonical topology-based agent identity and an eight-state runtime lifecycle.
- EventBus already carries lifecycle, task, crew, debate, research, assistant and tool-approval events.
- AgentAvatarService and AgentAvatar provide deterministic avatar appearance; custom avatar data can also be supplied through topology identity.
- AssistantPanel already has a five-state animated CSS face and speech recognition/synthesis.
- LiveActivityStream already visualizes real agent lifecycle and execution events.

**Recommended architecture:** add a Presence layer as a read-only subscriber to existing system events. It derives presentation states from real lifecycle/activity; it must not change agent execution or emit fake work. Keep the existing AgentService/AgentIdentity as the canonical source of agent identity. A new CharacterIdentityRegistry, if retained, should store *appearance profiles* and map them to canonical agent IDs; it must not become a second agent identity registry.

**R0 decision: GO for a bounded SVG/CSS prototype.** Keep v1 dependency-light (SVG + CSS + existing framer-motion). Defer three-vrm/3D and voice-expression/lip-sync to later versions. Presence UI should not be allowed to overload the EventBus with hot streaming events.

## 2. Verified existing foundations

### 2.1 Canonical agent identity

- Contract: `src/kernel/contracts/conversation/agent-resolver.ts:13-55` — `ResolvedAgent`, optional avatar override and `IAgentResolver`.
- Canonical UI resolver: `src/kernel/services/agent-identity.ts:1-154` — topology/AgentService is explicitly the single source of agent identity; resolves display name, base role, specializations, lenses, model/provider and avatar.
- Runtime owner: `src/kernel/services/agent-service.ts:84-108, 544-636` — AgentService implements IAgentResolver and resolves node configuration, role, model and avatar.
- Topology contract: `src/kernel/contracts/topology.ts:12-40` — AgentLifecycleState and topology node lifecycle.

**Boundary:** do not duplicate display name, role, provider, model, lens or agent identity in Presence. Presence stores only derived visual state and optional appearance-profile references.

### 2.2 Existing avatar implementations

- `src/kernel/services/agent-avatar-service.ts:10-58, 105-205, 221-266` — deterministic emoji/color/shape avatar generator, preview and custom avatar Map capped at 200 entries.
- `src/components/AgentsPanel/AgentAvatar.tsx:1-158` — deterministic fallback, optional canonical emoji/color/image URL and status dot; Clawd SVG state icon selection; status mapping currently only active/paused/error.
- `src/components/RolesPanel/ProceduralAvatar.tsx:1-130` — seeded procedural SVG identity pattern, not an animated character.
- `src/kernel/services/agent-identity.ts:81-88` — fallback currently constructs `new AgentAvatarService()` inside the resolver. Its customAvatars Map is instance-local; this path does not provide a persistent shared character registry. Persistent URL/emoji/color overrides instead come from the resolved topology avatar config.

### 2.3 Assistant face and voice

- `src/components/Assistant/AssistantPanel.tsx:32-47` — local `AssistantFace` component; five states: idle, listening, thinking, speaking, error.
- `.../AssistantPanel.tsx:213-263` — state derives from speech.speaking/listening, busy and error; current face is rendered at the existing assistant header.
- `src/styles/panels.css:4415-4705` — existing CSS face with blinking, talking mouth, thinking ring and error state.
- `src/components/Assistant/use-speech.ts` — Web Speech API recognition/synthesis; existing voice channel, but no dedicated phoneme/lip-sync service.
- `src/stores/assistant-store.ts:19-65, 230-288` — assistant state and action traces; the store subscribes to assistant chunk/tool-call/done events.

**Decision:** the existing AssistantFace is the first visual integration point for an AgentCharacter component. Keep a text/status fallback and reduced-motion path.

### 2.4 Runtime lifecycle and activity events

- `src/kernel/contracts/topology.ts:12-24` — eight lifecycle states: initializing, ready, busy, idle, paused, degraded, errored, terminated.
- `src/kernel/services/agent-service.ts:90, 399-486, 751-778, 1012-1034` — in-memory lifecycle state map, listeners for cognitive step/stream/lifecycle/health, transition method and `AGENT_LIFECYCLE_CHANGE` emission.
- `src/kernel/services/crew/crew-service.ts:265-448` — crew/task lifecycle and real events for start, complete, fail, abort and human-input pause.
- `src/components/AgentsPanel/LiveActivityStream.tsx:21-200` — existing UI subscribes to cognitive-step, stream-end, lifecycle, spawn/remove/restart/handoff and builds an activity timeline.
- Other available event producers include Debate runtime, Research Engine, Synthesis Engine, AssistantService and ToolApprovalService.

**Decision:** Presence should subscribe to coarse-grained domain events and derive logical states such as working, researching, reading, observing_debate, awaiting_approval and idle. Do not equate lifecycle `busy` with a specific activity unless the corresponding task/research/debate event supplies that context.

### 2.5 EventBus, DI, storage and UI registration

- `src/kernel/events/event-registry.ts:1-59` — ten typed registry groups, merged into runtime EVENTS and Zod validators; group 10 is Stochastic Search. No Presence group exists.
- `src/kernel/events/event-bus.ts:55-105, 351-370, 402-447, 549` — strict EventBus, `subscribeAll`, `onSafe`, and dedicated hot-event handling. Hot events include chat stream chunks and cognitive traces/steps.
- `src/kernel/service-registration/index.ts:90-120` — latest registered service phase is 112 (Stochastic Search); no Presence phase.
- `src/kernel/services/dexie/schema-versions.ts` — current main Dexie schema is v45, not v47. Do not copy a version number from the older research proposal; follow the current schema-version helper at implementation time.
- `src/route-registry-core.ts` and `src/route-imports.ts` — existing Assistant and Agents panels are registered. No Presence route/panel exists.
- `package.json` — framer-motion is already present; three.js / three-vrm are not present in the v1 dependency set.

### 2.6 Similar-named component that is not Presence

`src/kernel/services/rivals2/character-service.ts:1-65` imports Eliza-style character documents into the persona/voice stack and manages Discord/Telegram/web/custom client adapters. It is not an avatar identity registry, animation manager, scene manager or agent presence service.

## 3. Gaps against the research proposal

| Proposed capability | Current state | R0 decision |
|---|---|---|
| AgentPresenceService | No presence directory/service; AgentService lifecycle is lower-level runtime state. | New subscriber/state-machine service. |
| EventAnimationMap | No event→presence-state mapping. | Data/config with Zod validation; subscribe to coarse events. |
| AnimationStateManager | No visual animation state machine or clip blending. | New but small v1 state manager; SVG/CSS first. |
| CharacterIdentityRegistry | AgentIdentity already provides canonical identity; avatar overrides are on topology. | If added, store appearance profiles only; reference canonical agent IDs. |
| CharacterSceneManager | No desk/library/arena/workshop scene manager. | Defer elaborate scenes; v1 can use one desk composition. |
| AvatarRenderer | Existing AgentAvatar and AssistantFace are static/small UI renderers. | Add isolated SVG renderer behind a small interface; keep text fallback. |
| VoiceExpressionService | Web Speech exists; no phoneme/viseme/lip-sync pipeline. | v2, not a v1 dependency. |
| PresencePanel | No Presence route or panel. | Add a separate management panel/route only when identity/scene settings are ready. |
| Presence persistence | Avatar custom Map is in-memory; topology avatar overrides are the existing persistent identity input. | Decide appearance profile storage in the engineering spec; avoid new DB until persistence needs are concrete. |

## 4. Critical implementation constraints

1. Presence is a subscriber, not an execution producer. Do not modify task, debate, research or agent producers to drive animation.
2. Do not subscribe the renderer to every `assistant:chunk` or hot cognitive event. Coalesce/throttle high-frequency signals and react to summarized state transitions.
3. Keep logical PresenceState separate from visual AnimationState. One logical state may map to different SVG poses or later 3D clips.
4. AgentIdentity remains canonical. Appearance profiles are optional overlays; do not fork agent names, roles, model/provider, permissions or persona.
5. The proposed source document's schema-v47 suggestion is stale relative to current main (v45); compute the next version through the repository's migration convention.
6. v1 should not add three.js/Rive/VRM dependencies. Use SVG, CSS, framer-motion already in the project, responsive layout and prefers-reduced-motion.
7. Full-screen/management Presence UI is a separate panel/menu entry; replacing AssistantFace is a component integration inside the existing Assistant panel, not a replacement of the Assistant menu entry.

## 5. R0 outcome and next gates

- **R0 — completed.** Current code confirms reusable identity, lifecycle, event, voice and avatar foundations.
- **R1 — GO:** implement contracts and pure state-machine tests first: PresenceState, event→state mapping, priorities, interrupts, min-hold, stale-event handling, per-agent isolation and restore semantics.
- **R2 — GO after R1:** connect to EventBus via onSafe and existing AgentService/assistant/crew/research/debate events; do not emit new work or mutate producers.
- **R3 — GO after R2:** create one original SVG character and replace AssistantFace behind a feature flag/fallback; test compact/mobile/reduced-motion.
- **R4 — conditional:** add scene presets and persistent appearance profiles after the basic state flow is stable.
- **R5+ — deferred:** 3D/VRM, Rive authoring pipeline and voice lip-sync only after measured value and performance testing.

## 6. Recommended minimal architecture

- `AgentPresenceService`: event subscriptions, per-agent logical state, priority/interrupt rules, stale-event expiry, derived snapshot.
- `PresenceEventMap`: validated data mapping existing event names/payload predicates to logical states.
- `AnimationStateManager`: logical→visual state mapping, cross-fade and idle micro-motion.
- `CharacterAppearanceProfile`: appearance overlay keyed by canonical agentId (not a second identity registry).
- `SvgCharacterRenderer`: v1 rendering strategy with mount/update/resize/dispose and text fallback.
- `presenceStore`: UI snapshot only; service owns state transitions.
- Optional later: `CharacterSceneManager` and separate PresencePanel for editing profiles/scenes.

