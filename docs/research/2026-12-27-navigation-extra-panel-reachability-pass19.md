# Extra panel reachability and ownership — pass 19

Date: 2026-12-27. Source audit on `main`; documentation only.

## Scope

Resolved the three extra `PANEL_COMPONENTS` keys from pass 18 by inspecting:
- `src/route-imports.ts`
- `src/routes.tsx`
- `src/route-registry-core.ts`, `src/route-registry-system.ts`, `src/route-registry-content.ts`
- `src/components/DistillationPanel.tsx`
- `src/components/HealthSlaPanel.tsx`
- `src/components/DeployPanel.tsx`
- their contracts and services
- `src/kernel/service-registration/phase6-high-level.ts`
- `src/kernel/instances/services-extras.ts`
- recursive repository tree for matching source and test paths

## 1. Route reachability

All three keys exist in `PANEL_COMPONENTS` and have lazy component imports. None is declared as a normal item in the three static `NAV_SECTIONS` source files. None has a dedicated direct route in `src/routes.tsx`. The ordinary route builder creates routes from nav items; the extra map keys alone do not create URLs.

Therefore, based on the inspected routing layer, these are **registered panel implementations without a declared ordinary navigation entry or dedicated direct route**. This does not prove there is no indirect programmatic invocation elsewhere, but no such route is established by the inspected sources.

## 2. `model-distillation`

**Implementation evidence**
- Panel: `src/components/DistillationPanel.tsx`.
- Contract: `src/kernel/contracts/model-distillation.ts`.
- Service: `src/kernel/services/model-distillation-service.ts`.
- Registered in `src/kernel/service-registration/phase6-high-level.ts` as `distillationService`.
- Exported from `src/kernel/instances/services-extras.ts` as `distillationService`.
- Panel supports job creation, teacher/student selection, knowledge distillation, pruning and quantization methods, job status, start/cancel/remove.
- Service explicitly documents itself as `@deprecated MOCK`; starting a job simulates progress and does not call a real distillation API.
- Repository tree has no dedicated model-distillation service test file.

**Disposition**
- Feature identity: model optimization / model research experiment.
- Proposed workspace: **Cognitive Lab**, under a nested area such as Model Experiments.
- Navigation form: nested tool/tab, not a new top-level workspace.
- Status: existing UI + DI service, simulated execution; do not present as production model training.
- Keep the component and service; the lack of a route is not authorization to delete them.

## 3. `deploy`

**Implementation evidence**
- Panel: `src/components/DeployPanel.tsx`.
- Contract: `src/kernel/contracts/deploy.ts`.
- Service: `src/kernel/services/deploy-service.ts`.
- Registered in `phase6-high-level.ts` as `deployService`; exposed by `services-extras.ts`.
- Panel supports environment tabs, deployment configuration, environment variables, deployment history, logs, cancel and rollback.
- `DeployService` explicitly documents itself as `@deprecated MOCK`; without an API endpoint it simulates deployment and does not build, upload or interact with a server.
- With a configured endpoint it sends a request to `/deploy`, but that does not make the default local mode a real deployment pipeline.
- Separate `DeployBundleService` is registered in Phase 57. It builds a local manifest/start-script bundle and explicitly documents real zip/filesystem/cloud push as blocked or provider-pending. Existing DeployService remains untouched.
- Repository tree contains the bundle service integration test, but no dedicated `DeployService` test file.

**Disposition**
- Feature identity: deployment and release operations.
- Proposed workspace: **Engineering**, under Deployment / Release.
- Navigation form: nested tool/tab inside Engineering, with a clear MOCK/local-bundle status indicator.
- Status: configuration and simulated deployment UI exist; local bundle generation is additive; actual cloud deployment is not established by this audit.
- Preserve both existing services as distinct layers; do not conflate the simulated deployment workflow with the Phase 57 local bundle.

## 4. `health-sla`

**Implementation evidence**
- Panel: `src/components/HealthSlaPanel.tsx`.
- Contract: `src/kernel/contracts/health-sla.ts`.
- Service: `src/kernel/services/health-sla-service.ts`.
- Registered in `phase6-high-level.ts` as `healthSlaService`; exposed by `services-extras.ts`.
- Panel creates/deletes SLA profiles, adds/toggles rules and evaluates a selected profile.
- Metrics include latency, uptime, error rate and throughput.
- Service dependencies include `IProviderTracker`; evaluation reads live tracker metrics using `providerTracker.getMetrics(provider, '')`.
- Profiles are persisted in local storage.
- Service file carries a deprecated MOCK class comment, but the inspected evaluation path reads provider tracker metrics. It is therefore inaccurate to classify the whole feature as purely simulated.
- Dedicated service tests exist at `src/kernel/services/health-sla-service.test.ts`.

**Disposition**
- Feature identity: provider health policy / SLA evaluation.
- Proposed workspace: **Administration**, under Provider Health / Reliability; it may link into Engineering observability but should have one canonical owner.
- Navigation form: nested administration tool/tab, not a top-level workspace.
- Status: persisted profiles + live tracker metric evaluation; confirm the service's deprecated/mock annotation against its current behavior before claiming full production readiness.

## 5. Proposed ownership table

| Panel key | Canonical proposed owner | Nested location | Navigation status |
|---|---|---|---|
| `model-distillation` | Cognitive Lab | Model Experiments | Not currently declared in static nav |
| `deploy` | Engineering | Deployment / Release | Not currently declared in static nav |
| `health-sla` | Administration | Provider Health / SLA | Not currently declared in static nav |

These are proposed ownership assignments for the six-workspace architecture, not runtime changes.

## 6. Registry correction and implementation requirements

The migration manifest must distinguish:
- mapped panel implementation;
- DI service registration;
- visible nav item;
- direct URL route;
- actual execution readiness (real, simulated, local-only, or blocked).

Do not use `PANEL_COMPONENTS` membership as evidence of navigation reachability. Do not use service registration as evidence of real backend capability. Preserve explicit readiness labels in the future UI.

## Next pass — pass 20

Validate the remaining static navigation inventory against actual source and runtime capability signals. Produce a single canonical ownership manifest that joins the 281 IDs, the eight component passports, extra panels, direct/legacy routes, redirects and plugin route rules. Identify any remaining items without a defensible owner or implementation status. No runtime changes are authorized by this audit.
