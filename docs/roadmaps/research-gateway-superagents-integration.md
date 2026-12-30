# Research Gateway — SuperAgents integration

## Scope
The local Research Engine remains autonomous. The optional cloud gateway supplements local adapters; gateway failure must not discard local results. Cancellation propagates to both paths. This PR is not a deployment of the gateway Worker.

## Integration
- ResearchGatewayClient uses the existing WebMobile Worker origin and validates versioned response envelopes.
- ResearchGatewayCredentialStore uses the existing KeyVault and ExternalSecretsService. Only ciphertext is persisted; locked vaults fail closed.
- DI registers the client and credential store in phase 9; the engine receives the optional gateway port.
- Search combines local and gateway results. Empty results and provider failures are distinct.

## Security and next steps
Use a user-scoped bearer credential, never a public frontend secret. Do not log tokens or pass them to LLM context. Add settings UI for credential management and health/capabilities, reusing the existing vault unlock flow. Keep local search usable without the gateway.

The WebMobile Worker implementation is separate work. Match the camelCase wire contract in src/kernel/contracts/research-gateway.ts. Keep Google Workspace integration unchanged. External content is untrusted; enforce SSRF protection and user-scoped evidence storage.

## Validation
CI run 52606323187 passed on b1b6fd2. PR checks include type-check, lint, unit tests, build and security; full coverage and E2E are deferred by CI policy. Recheck CI after subsequent commits.
