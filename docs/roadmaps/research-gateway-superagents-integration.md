# Research Gateway — SuperAgents integration

## Scope
The local Research Engine remains autonomous. The optional cloud gateway supplements local adapters; gateway failure must not discard local results. Cancellation propagates to both paths. This PR is not a deployment of the gateway Worker.

## Integration
- ResearchGatewayClient uses the existing WebMobile Worker origin and validates versioned response envelopes.
- ResearchGatewayCredentialStore uses the existing KeyVault and ExternalSecretsService. Only ciphertext is persisted; locked vaults fail closed.
- DI registers the client and credential store in phase 9; the engine receives the optional gateway port.
- Search combines local and gateway results. Empty results and provider failures are distinct.

## Agent integration
- Phase 121 registers the existing ResearchAgent `web_search` tool against `ResearchEngineService`; the engine combines the local adapters with the optional WebMobile Gateway.
- `research.read` reads public HTTPS sources through the authenticated gateway and requests user-scoped evidence capture.
- `research.evidence` retrieves saved evidence by ID, scoped to the authenticated WebMobile user.
- ResearchAgent persona tool list now includes `research.read` and `research.evidence` alongside `web_search`.
- Search/read/evidence outputs are bounded and explicitly treated as untrusted external content.

## WebMobile Worker status
- The authenticated Worker implementation and token-management UI are tracked separately in `egilyad/webmobile-ai-os` Draft PR #8.
- The Worker PR is not deployed; real Exa/Jina requests and cross-project pairing remain pending.

## Security and next steps
Use a user-scoped bearer credential, never a public frontend secret. Do not log tokens or pass them to LLM context. Add settings UI for credential management and health/capabilities, reusing the existing vault unlock flow. Keep local search usable without the gateway.

The WebMobile Worker implementation is tracked in PR #8. Match the camelCase wire contract in src/kernel/contracts/research-gateway.ts. Keep Google Workspace integration unchanged. External content is untrusted; enforce SSRF protection and user-scoped evidence storage.

## Validation
Prior gateway client/engine CI run 52606323187 passed on b1b6fd2. Phase 121 is proposed in Draft PR #68; CI and end-to-end pairing must be checked after the new commits. Worker runtime and live provider checks remain outstanding.
