# Unified object status dimensions and lifecycle model — pass 25

Date: 2026-12-27. Source audit and architecture proposal only; no runtime code changed.

## Core decision

**One object can have several independent statuses at once.** A document can be seen, still be a draft, under analysis, not validated and available. A single status field cannot represent this safely.

Do not replace domain-specific enums with one universal enum. Keep native state machines authoritative and build a shared, read-only status projection for navigation, global search, cards and filters.

## Existing implementation audit

| Area | Existing model | Consequence |
|---|---|---|
| Component Registry | Separate documentation, repository audit, implementation and menu statuses | Best existing pattern; reuse independence principle |
| AGEMS tasks | 10-state workflow and explicit transition graph; status history | Preserve native transitions |
| Project tasks/runs | Separate project/task/run status enums | Do not flatten into AGEMS tasks |
| Agents | Definition status differs from execution status | Presence is another dimension |
| Crystals | semi/crystal/superseded/refuted plus confidence, evidence, validation and human approval | Never infer approval or truth from one badge |
| Generic status vocabulary | Broad status-to-color mapping | Presentation helper, not semantic authority |
| Provider runtime | active/dead/backoff/idle snapshots | Transient health, not configuration lifecycle |
| Presence | Event/TTL-derived state machine | Separate from agent lifecycle |
| Skills | ACTIVE/STALE/ARCHIVED | Staleness policy needs care |
| Contradictions | Projection from append-only resolution history | Good read-model pattern |

## Shared status dimensions

Each dimension is optional. Missing means “not tracked/not applicable”, never an invented default.

1. **Attention:** unseen, seen, reviewed, watching.
2. **Workflow:** inbox, queued, in progress, waiting, blocked, in review, completed, cancelled.
3. **Lifecycle:** draft, proposed, active, paused, deprecated, superseded, archived.
4. **Validation:** not checked, checking, passed, failed, needs revision, not applicable.
5. **Approval:** not required, pending, approved, rejected, revoked.
6. **Epistemic state:** unknown, candidate, supported, contested, refuted.
7. **Availability:** available, degraded, unavailable, missing, permission denied.
8. **Freshness:** current, stale, expired, superseded.
9. **Implementation readiness:** not started, planned, in progress, partially implemented, implemented, verified.

These are cross-domain display/filter projections. They do not replace native state values.

## Non-negotiable semantics

- Seen/reviewed does not mean completed or approved.
- Passed validation does not mean human-approved.
- Active does not mean true.
- Stale does not mean false.
- Unavailable does not mean archived.
- Agent error/presence does not rewrite agent definition lifecycle.
- Verified implementation requires actual evidence; menu visibility says nothing about implementation readiness.
- Unknown future enum values remain visible as raw values with neutral fallback.

Every projection records source domain, source field, mapping version and observation time. Mutations go through the owning domain service/state machine, never through a generic status editor.

## Object-specific mapping

- **Documents/research:** attention, workflow, document lifecycle, validation, optional approval and claim-level epistemic status. A document itself is not true/false; its claims and evidence are.
- **Tasks:** keep AGEMS task transitions and ProjectTask statuses separate. Map review/testing/verified/approval only where semantics match.
- **Agents:** separate agent definition lifecycle, execution/run workflow, runtime availability and presence.
- **Knowledge/Crystal:** keep native Crystal lifecycle. Expose evidence, review outcome, explicit humanApproved, confidence and applicability/freshness independently.
- **Components:** preserve component lifecycle, documentation, repository audit, implementation and menu visibility.
- **Providers/plugins:** separate configured/enabled lifecycle from runtime health and connection availability. Permissions and approval gates are separate.

## UI behavior

- Cards show one type-appropriate primary status plus compact secondary indicators.
- Detail views expose every applicable dimension, native raw status, last transition, actor/reason and evidence.
- Global filters: Needs attention, Unseen, In progress, Waiting/blocked, Under review, Validated, Awaiting approval, Active/current, Stale/expired, Failed/unavailable, Archived/superseded.
- Reuse the existing color map only for presentation; unknown states get neutral styling. Never rely on color alone.
- “Mark seen/reviewed” is an attention action only. Workflow, lifecycle and approval changes use the owning domain service and its guards.

## Reversible rollout

1. Inventory status fields, enums, transitions, history and owning services.
2. Define status envelope and projection mappings without changing stored values.
3. Add exhaustive mapping tests and unknown-value fallbacks.
4. Expose cross-workspace cards and filters in read-only mode.
5. Show history only where reliable transition events exist; do not invent history from snapshots.
6. After explicit approval, add per-user attention metadata in a separate table keyed by stable object reference.
7. Add no generic write API until transition guards and permissions are mapped.

## Acceptance criteria

- A seen document can still be draft, in progress and unverified.
- Native enums and transition guards remain unchanged.
- Agent definition, execution and presence are independent.
- ProjectTask and AGEMS task workflows remain distinct.
- Knowledge evidence, validation, approval, confidence and freshness remain distinct.
- Component documentation, audit, implementation and menu visibility remain independent.
- Provider runtime health is not provider configuration lifecycle.
- Every projection identifies its source field and mapping version.
- Unknown values never become success states.
- Attention actions cannot mutate workflow/lifecycle/approval.
- No history is fabricated from snapshots.
- Cross-workspace filters produce consistent results.

## Open decisions

1. Is attention state (seen/reviewed) global per user/object, or can it be tracked per workspace?
2. Is “in review” only a common projection, or should each object expose its native review substate?
3. Is staleness an automatically computed projection or a domain-owned transition requiring explicit action?

Machine-readable specification: docs/research/2026-12-27-navigation-object-lifecycle-status-pass25.json.
