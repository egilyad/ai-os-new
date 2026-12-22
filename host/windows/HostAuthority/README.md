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
- Native Windows confirmation for exactly one `browser.navigate` request.

## Important safety boundary

**This prototype does not issue signed execution envelopes.** An approval response includes `grantStatus: "not-issued"`. It is impossible to use this response as Sidecar authorization. Do not wire it to `/act`, `/click`, or `/fill`.

The next stages are atomic approval-to-grant issuance, HMAC envelope signing, cross-language signing vectors, and an untrusted relay endpoint. Sidecar route enforcement remains disabled until those stages and the negative tests are complete.

## Security self-test

The Windows CI job runs a DPAPI + SQLite smoke suite, including key recovery after process restart, one-time approval decisions, expired approvals, and duplicate request rejection:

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
