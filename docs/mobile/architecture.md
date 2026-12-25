# SuperAgents Mobile — Android architecture

## Decision
Build a standalone native Android application in this repository under `android/`. Use Kotlin and Jetpack Compose, with Material 3 and a light-first design. Use Google Now in Android (Apache 2.0) as an architectural reference, not a wholesale fork. Preserve applicable notices if code is reused.

The desktop/browser OS remains the primary implementation. Mobile has its own runtime and only shares explicit, versioned data contracts; do not port all engines or introduce a mandatory server.

## Layout (planned)
- `android/app/`: application entry point, navigation, composition root.
- `android/core/`: kernel, events, storage, design system, contracts and permissions.
- `android/features/`: assistant, agents, settings and component catalog.
- `docs/mobile/`: architecture and milestone notes.
- `shared/contracts/`: versioned platform-neutral schemas when needed; no shared runtime dependency.

Start with a small Gradle project; split modules only when useful. Keep Android build and CI independent of the existing web build.

## Runtime
Mobile Kernel owns service registration, lifecycle, typed events and permissions. Component Registry describes available features and desktop-only entries. Assistant uses a provider interface and a local conversation store. Keep credentials out of logs and source control; protect secrets with Android Keystore. Network access is explicit and optional. No paid API is required for the first launch.

Use Room for local data, Kotlin coroutines/Flow for asynchronous state, and a network client only when needed. Keep desktop connectivity behind a gateway interface; authentication, transport and synchronization are separate later decisions. Never assume desktop data is accessible automatically.

## MVP
1. Launchable Android app with light theme and navigation.
2. Component catalog and desktop-only placeholders: "Этот раздел работает только на ПК".
3. Assistant screen, agent identity, local conversation history and settings.
4. Provider interface with an offline demo implementation; real provider integration follows separately.
5. Unit tests for registry and conversation state, Android build and basic UI smoke test.

Heavy cognitive engines, Browser Operator and large local models stay on desktop. Character appearance and shared protocols evolve incrementally.

## Delivery
Work on `feat/android-mobile` independently of PR #57. Do not change main or merge PR #57. No mandatory generated Wiki synchronization; document significant decisions once. Verify Android build separately from web CI. This document is a plan, not a claim that the app is implemented.
