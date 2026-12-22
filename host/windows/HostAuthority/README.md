# Windows Host Authority prototype

This is the first Windows-only native host slice for Browser approval.

## Current scope

- .NET 10 Windows Forms executable.
- One local named pipe: `superagents-host-authority-v1`.
- Pipe uses `PipeOptions.CurrentUserOnly` and accepts one client at a time.
- Length-prefixed UTF-8 JSON protocol with a 64 KiB frame limit.
- Strict request shape, duplicate-property rejection, and URL validation.
- A 256-bit signing key generated once and protected at rest with Windows DPAPI (`CurrentUser` scope).
- Host-owned SQLite ledger using WAL, `synchronous=FULL`, a five-second busy timeout, unique request/operation IDs, one-way decision transitions, expiry checks, and audit events. Only a SHA-256 binding digest is persisted; the raw URL is not copied into the ledger.
- Native Windows confirmation for exactly one `browser.navigate` request, including the exact URL and explicit domain allowlist.
- Host-side rejection of IP-literal, localhost, `.local`, and `.internal` navigation targets.
- A canonical HMAC-SHA256 envelope issuer. It binds the exact Sidecar `/act` payload (`action: goto`, URL, and allowed domains) and uses a 30-second grant lifetime.
- Atomic SQLite transition from `PENDING` to `GRANT_ISSUED`, with a unique grant record and envelope digest in the same transaction. A request cannot issue a second grant.

## Important safety boundary

**This prototype can issue a signed one-use envelope for `browser.navigate`, but the Sidecar does not yet enforce it.** The response is not yet sufficient to authorize execution because `/act` has not been wired to the verifier. Do not treat the envelope as proof that a browser mutation was executed or accepted.

The canonical JSON/HMAC envelope signer has a fixed golden vector shared with the Python Sidecar verifier tests. The exact `/act` navigation payload is now included in the signature. The next stages are a trusted relay endpoint and Sidecar-side verifier enforcement. Sidecar route enforcement remains disabled until those stages and the negative tests are complete.

## Security self-test

The Windows CI job runs a DPAPI + SQLite smoke suite, including key recovery after process restart, atomic one-time grant issuance, expired approvals, duplicate request rejection, persisted grant recovery, and byte-for-byte HMAC parity with the Python verifier:

```powershell
dotnet run --project .\\HostAuthority.csproj -c Release -- --self-test
```

## Build

Requires the .NET 10 SDK on Windows:

```powershell
dotnet build .\HostAuthority.csproj -c Release
dotnet run --project .\HostAuthority.csproj
```

The process listens on the local named pipe and shows a native dialog only for valid protocol requests. Press Ctrl+C to stop.
