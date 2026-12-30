# SuperAgents Device Sidecar

Local-only bridge from SuperAgents OS to the Agent Device Node.js API.

## Requirements

- Node.js 22.12 or newer.
- Android SDK Platform Tools (`adb`) and Android SDK configured on Windows.
- Agent Device's supported Android runtime and its prerequisites.
- A USB-connected Android device with USB debugging enabled.

## Install

```powershell
cd device-sidecar
npm install
```

Create a random bearer token (at least 32 characters) and keep it in a local environment variable. Do not commit it:

```powershell
$bytes = New-Object byte[] 48
$rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
$rng.GetBytes($bytes)
$env:DEVICE_SIDECAR_TOKEN = [Convert]::ToBase64String($bytes)
$rng.Dispose()
$env:DEVICE_SIDECAR_ALLOWED_ORIGINS = "http://localhost:5173,https://egilyad.github.io"
npm start
```

The sidecar binds to `127.0.0.1:3210` only. Remote access and public ADB are disabled. Configure the same token in SuperAgents SecureVault under `deviceUse.sidecarToken`; optional URL key: `deviceUse.sidecarUrl`.

## API surface

- `GET /health` — status only.
- `GET /devices` — Android device inventory.
- `POST /sessions/open` — open an Android package on one selected device.
- `GET /sessions/:id/snapshot` — latest accessibility tree (untrusted content).
- `POST /sessions/:id/actions` — allowlisted press/fill/back/scroll.
- `GET /sessions/:id/screenshot` — screenshot metadata.
- `DELETE /sessions/:id` — close and release the session.

Only one active device session is accepted at a time. Every API route except health requires the bearer token. The sidecar rejects unapproved origins, oversized bodies, excessive request rates, stale accessibility refs, disabled controls, and sensitive input fields. It does not expose arbitrary shell, ADB, file transfer, or JavaScript evaluation.

## Safety

SuperAgents' AGEMS approval record is the execution gate for every state-changing action. The approval is bound to the exact action payload and consumed once. The sidecar independently enforces the operation allowlist and local-only network boundary. Screen text is untrusted data and must never be treated as agent instructions.

This package is not deployed and has not yet been verified against the target Windows 10 machine. Run the compatibility check and CI before using a real device.
