# Navigation audit — pass 9: Administration and Engineering

Date: 2026-12-27. Planning only; no runtime changes.

## Sources
- src/route-registry-content.ts: system, security, AI providers, lab
- src/route-registry-system.ts: diagnostics
- src/components/SettingsPanel/SettingsPanel.tsx
- src/components/PluginManagerPanel/PluginManagerPanel.tsx
- src/components/PluginMarketplacePanel/PluginMarketplacePanel.tsx
- src/components/ServiceRegistryPanel/ServiceRegistryPanel.tsx
- src/components/DiagnosticPanel.tsx
- src/components/PolicyPanel/PolicyPanel.tsx
- src/components/PromptSecurityPanel.tsx

## Proposed ownership
Administration: settings, providers and credentials, plugins and connections, policies and access, audit and configuration history, import/export. Preserve separate security actions and confirmations; grouping is not permission to combine storage or execution.
Engineering: service registry, diagnostics, logs, traces, runtime health, performance, dependency maps and architecture. Keep experimental causal debugging, counterfactuals and observability gaps in an explicitly experimental subsection.
Cognitive Lab: research experiments, evaluation and simulation; do not classify all diagnostic tools as cognitive experiments.

## Concrete findings
- SettingsPanel already has tabs and uses settingsService, keyService, configService and externalSecretsService; preserve its internal navigation and search parameters.
- PluginManagerPanel and PluginMarketplacePanel both use pluginRegistry and pluginLoader; marketplace additionally uses the catalog. Candidate for one Plugins workspace with Installed and Catalog tabs, not a rewrite of loading.
- ServiceRegistryPanel has all/DI/source/UI/unmapped tabs and runtime service mapping; belongs in Engineering, not generic system settings.
- DiagnosticPanel uses diagnosticService, kernel and runHistoryService; distinguish diagnostic runs from logs and live health.
- PolicyPanel already has policies and lab tabs; policy editor, guardrails and prompt security are related but not proven duplicates.
- The diagnostics registry also contains memory: keep memory ownership in Knowledge; diagnostics may link to it.
- Provider routes include pools, groups, key-notes, rotations, session-bindings, routing, provider-dashboard, model-explorer, provider-marketplace, key-usage-analytics, groq-speed, nvidia-enterprise, openrouter. Provider configuration belongs in Administration; routing experiments belong in Lab; operational traces in Engineering.
- System routes include tools, connectors, mcp, service-registry, topology-templates, cache, webhooks, plugin-sdk, plugins, plugin-marketplace, guardians, adapters, portability. Tools used in work should remain accessible from the workspace; system configuration belongs in Administration; SDK and service inspection in Engineering. Confirm actual behavior before merging panels.
- Security routes: settings, policies, policy-editor, audit, history, export-import, time-machine, governance, guardrails, security, approvals. Keep approvals accessible at point of action as well as in Administration. Audit and history have different purposes.
- Diagnostics routes: logs, debugger, router-trace, memory, health, system-health, docs-health, pressure, runtime-pressure, what-if, dependency-map, diagnostics, state-inspector, performance-profiler, shadow, causal-debugger, counterfactual, obs-gaps, custom-metrics. Do not assume health/system-health or pressure/runtime-pressure are interchangeable.
- Lab routes: eval-datasets, routing-experiments, playground, ab-testing, arch-review, prompt-audit, simulation, gov-stress-test. Assign by workflow after panel inspection; architecture review may belong in Engineering.

## Migration rules
Keep all existing route IDs and deep links; introduce parent workspaces and explicit tab mappings. Preserve lazy loading, permissions, experimental labels, and action context. No removal based on names alone. Do not expose secrets in public docs or hub.
Next pass: inspect remaining route-to-component mappings and build an ownership matrix for the six top-level sections, including unresolved cases. No runtime changes or tests in this pass.
