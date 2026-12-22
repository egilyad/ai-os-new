# Windows Host Authority prototype

This is the first Windows-only native host slice for Browser approval.

## Current scope

- .NET 10 Windows Forms executable.
- One local named pipe: `superagents-host-authority-v1`.
- Pipe uses `PipeOptions.CurrentUserOnly` and accepts one client at a time.
- Length-prefixed UTF-8 JSON protocol with a 64 KiB frame limit.
- Strict request shape, duplicate-property rejection, and URL validation.
- Native Windows confirmation for exactly one `browser.navigate` request.

## Important safety boundary

**This prototype does not issue signed execution envelopes.** An approval response includes `grantStatus: "not-issued"`. It is impossible to use this response as Sidecar authorization. Do not wire it to `/act`, `/click`, or `/fill`.

The next stages are DPAPI key custody, host-owned SQLite approval/grant transactions, HMAC envelope issuance, cross-language signing vectors, and an untrusted relay endpoint. Sidecar route enforcement remains disabled until those stages and the negative tests are complete.

## Build

Requires the .NET 10 SDK on Windows:

```powershell
dotnet build .\HostAuthority.csproj -c Release
dotnet run --project .\HostAuthority.csproj
```

The process listens on the local named pipe and shows a native dialog only for valid protocol requests. Press Ctrl+C to stop.
