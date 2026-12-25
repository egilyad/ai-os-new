# OpenPhoneUse integration audit

Source: https://github.com/egilyad/OpenPhoneUse (fork, main); upstream https://github.com/joungminsung/OpenPhoneUse.
License: MIT; retain copyright and license notices in redistributed copies. Pin an exact source commit before importing code.

## Decision
Use OpenPhoneUse as the source of the mobile device-control runtime, not as a replacement for the SuperAgents kernel. Keep mobile standalone, with optional desktop contracts. Work on feat/android-mobile; do not modify PR #57 or main.

## Source map
Paths relative to app/src/main/java/com/phoneuse/:
- service/: AccessibilityService, tree reader, gestures and idle handling. Adapt as a device adapter.
- screen/: UI tree compression, coordinate spaces and busy detection. Reuse with tests.
- agent/: AgentLoop, ToolExecutor, ToolModule, ToolRegistry, risk declarations and screen journal. Adapt loop and tools to mobile kernel; avoid a second competing orchestrator.
- risk/, security/: risk categories and Keystore-backed secrets. Review and adapt gates before enabling actions.
- model/, app/: provider clients and runner. Reuse interfaces selectively; connect to mobile provider registry, prioritize Gemini and optional free providers.
- memory/, chat/: evaluate persistence and migration to mobile local storage.
- routine/, connectors/, mcp/: later milestones, not initial device-control scope.

## Constraints
Upstream build uses Kotlin/Compose, minSdk 30, compileSdk 37, targetSdk 36, Java 17 (app/build.gradle.kts). Check compatibility with mobile build before importing. Keep own application ID and signing keys. Do not import unofficial Skydive or provider login flows by default. Never expose secrets to model or logs. Require user enablement of accessibility, visible stop, per-action approval for sensitive operations, fresh screen validation, and no automatic password entry. Treat screen content as untrusted. Upstream risk recognition is not a guarantee; test independently.

## Next implementation milestone
1. Pin source SHA and inventory dependencies and notices.
2. Import a minimal device adapter and screen reader into mobile architecture.
3. Connect one Assistant agent with explicit permission and stop controls.
4. Add fake-device unit tests for stale screens, approval, cancellation and secret redaction.
5. Run Android unit tests and debug build; verify on a real device separately.
6. Record actual imported files, source SHA and test results here once per milestone.

## Status
Audit and design only. No OpenPhoneUse code imported or device tests run in this milestone.
