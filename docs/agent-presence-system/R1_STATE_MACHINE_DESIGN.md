# Agent Presence System — R1 State Machine Design

**Date:** 2026-12-20  
**Status:** design baseline for pure contracts/state-machine implementation.  
**Depends on:** `docs/agent-presence-system/R0_AUDIT_REPORT.md`.

## 1. Resolve source-spec inconsistencies

The source calls the state list “16 базовых состояний”, but its literal list contains 20 entries. It also uses overlapping terms (`celebrating` / `milestone_reached`, `confused` / `diagnosing`, `sleeping` / `idle`) and has priority mismatches between §8.1 and §8.2. R1 normalizes these into 16 canonical logical states. Visual variants and transition cues are not additional logical states.

| Canonical logical state | Visual variant / note |
|---|---|
| `offline` | no live runtime/agent availability |
| `waking` | startup transition |
| `idle` | long idle may render as “sleeping” |
| `listening` | user speech input |
| `speaking` | assistant speech output |
| `thinking` | model/cognitive generation |
| `working_laptop` | task/tool execution |
| `researching` | external/internal research |
| `reading_docs` | document ingestion/inspection |
| `observing_debate` | debate activity; `mediating` is a submode |
| `creating_artifact` | document/output creation |
| `building_graph` | graph/map construction |
| `waiting_subagents` | waiting on child agents/tasks |
| `awaiting_approval` | HITL/tool approval |
| `milestone_reached` | “celebrating” is an animation variant |
| `diagnosing` | error/uncertainty; “confused” is an animation variant |

`noticing_user` is a short transition cue, not a persistent state. `artifact_done` and `mission_result` are outcome metadata rendered through `milestone_reached` or `diagnosing`, not extra states.

## 2. Priority baseline

One canonical table resolves the conflicting priority values in the source pack. Higher number wins; 0–9 only.

| State | Priority | Default min-hold |
|---|---:|---:|
| offline | 9 | 0 ms |
| awaiting_approval | 9 | 0 ms |
| diagnosing | 9 | 0 ms |
| milestone_reached | 8 | pulse TTL |
| listening | 8 | 0 ms |
| speaking | 8 | 0 ms |
| thinking | 7 | 500 ms |
| working_laptop | 6 | 2,000 ms |
| creating_artifact | 6 | 2,000 ms |
| building_graph | 6 | 2,000 ms |
| researching | 5 | 2,000 ms |
| reading_docs | 5 | 2,000 ms |
| observing_debate | 5 | 1,000 ms |
| waiting_subagents | 4 | 1,000 ms |
| waking | 3 | 500 ms |
| idle | 1 | 0 ms |

A higher-priority state may interrupt immediately. A completed activity may hold its visual state for the remaining min-hold interval, then return to the highest-priority still-active activity (or idle). One-shot emotional states are pulses with explicit TTL; they do not overwrite the underlying activity.

## 3. Normalized signals, not raw EventBus payloads

The pure state machine consumes normalized signals. A later EventBus adapter maps verified EVENTS constants and payloads into these signals. This keeps event-name/payload churn out of the reducer and allows tests without EventBus, React, timers or browser APIs.

- `start`: start/refresh an activity lease keyed by agentId + activityId.
- `end`: end a matching activity lease; if it was visible and min-hold remains, retain a temporary hold until min-hold expires.
- `pulse`: temporary one-shot state (milestone, waking cue) with explicit TTL.
- `replace`: authoritative replacement (e.g. offline/restore), clearing previous activities.

Every signal carries an event timestamp and source event. Optional eventId supports duplicate suppression. Older signals are ignored. Per-agent state is isolated.

## 4. Event mapping principles

The adapter should map existing EventBus constants, not invent new producer events:

- lifecycle: AGENT_LIFECYCLE_CHANGE, AGENT_HEALTH_CHANGE, SYSTEM_NODE_SPAWN, SYSTEM_NODE_REMOVED, AGENT_RESTARTED;
- task/crew: TASK_STARTED, TASK_COMPLETED, TASK_FAILED, TASK_HITL, CREW_STARTED, CREW_COMPLETED, CREW_FAILED, CREW_ABORTED;
- research/debate/synthesis: RESEARCH_SESSION_UPDATED, debate runtime session/round/agent events, SYNTHESIS_STARTED, SYNTHESIS_COMPLETED;
- assistant/tools: ASSISTANT_TOOL_CALL, ASSISTANT_DONE, tool approval requested/resolved; speech listening/speaking can be bridged from the existing Assistant speech state.

Do not turn every assistant chunk or cognitive trace into a state transition. If a stream signal is needed, coalesce it to one activity start/end pair and keep the renderer off the hot path. Exact payload fields must be checked against EventValidators before implementing the adapter.

## 5. Transition semantics

1. Candidate selection: highest priority active activity/pulse; ties resolve to the most recently started signal.
2. Interrupt: higher priority wins immediately. Lower priority never displaces a still-active higher-priority activity.
3. Min-hold: ending the visible activity may create a temporary hold pulse until its min-hold deadline; higher-priority events still interrupt.
4. Return: when a pulse/hold/activity ends, recompute from remaining active leases. Do not blindly return to idle.
5. Stale events: reject signals older than the last accepted signal for that agent.
6. Duplicate events: ignore repeated eventId values (bounded recent-ID cache).
7. Offline/replace: authoritative replacement clears prior leases; runtime hydration later reconstructs state from actual services.
8. Persistence: do not persist animation state as truth. Presence is derived from live OS state/events; only appearance preferences may be persisted later.

## 6. R1 acceptance tests

- canonical state count is exactly 16;
- high-priority approval/error interrupts research/work;
- low-priority activity cannot displace higher-priority active state;
- ending a visible activity respects min-hold;
- pulse expiry returns to the underlying activity, not always idle;
- ending the top activity reveals the next active activity;
- duplicate and stale events are ignored;
- one agent’s events never change another agent’s state;
- authoritative offline/replace clears previous activity leases;
- pure reducer works with explicit timestamps and no timers/browser globals.

## 7. R1 scope boundary

R1 creates only contracts and the pure state machine with tests. No EventBus subscription, store, renderer, panel, animation assets, Dexie tables, new events or producer changes yet. Those are later gates after the pure reducer is stable.
