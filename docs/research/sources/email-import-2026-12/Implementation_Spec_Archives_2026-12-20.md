# Implementation specification archives — 20 December 2026

Three ZIP attachments from the self-sent email archive were reviewed and catalogued. Their Markdown payloads are retained in the original Gmail attachments; this index records their scope and prevents accidental treatment as current implementation instructions.

## 1. Light theme and design-system update

Archive: `TZ_Design_Update_Light_Theme_RU.zip`  
Internal file: `TZ_Design_Update_Light_Theme_RU.md`

Scope:
- Light theme as the default.
- CSS token and border fixes.
- Semantic color variables and consistent component styling.
- Audit of contrast and visibility across panels.
- Agent avatar and design-system consistency.

Historical constraints in the document refer to PR #57, a feature branch and a December 2026 baseline. The direction is consistent with the project's light-first visual preference, but exact file/line findings and proposed edits must be rechecked against current `main`.

## 2. Assistant companion and scheduler fix

Archive: `TZ_Assistant_Companion_and_Scheduler_Bug_RU.zip`  
Internal file: `TZ_Assistant_Companion_and_Scheduler_Bug_RU.md`

Scope:
- A global floating Assistant companion.
- Reuse of the existing Presence state machine and avatar renderer.
- Drag/snap/collapse behavior and accessibility.
- A reported `scheduler.list` registration collision and proposed regression test.

This is a historical implementation proposal, not confirmation that the bug still exists or that the proposed component is absent on current `main`. Verify the current wiring before acting.

## 3. Gemini integration update

Archive: `TZ_Google_Gemini_Update_RU.zip`  
Internal file: `TZ_Google_Gemini_Update_RU.md`

Scope:
- Gemini API URL normalization and version consistency.
- Model catalog and default-model alignment.
- SDK migration notes.
- Live API and model integration suggestions.

**Caution:** model identifiers, availability dates, deprecation claims and replacement recommendations in this document are unverified historical claims. Do not copy model names or update provider defaults from this file without checking current official Gemini documentation and the current provider implementation.

## Import policy

The Gemini integration specification and the Assistant companion/scheduler specification have now been extracted in full to [`gemini/TZ_Google_Gemini_Update_RU.md`](gemini/TZ_Google_Gemini_Update_RU.md) and [`agent-presence/TZ_Assistant_Companion_and_Scheduler_Bug_RU.md`](agent-presence/TZ_Assistant_Companion_and_Scheduler_Bug_RU.md). The light-theme/design-system specification remains catalogued by this index with its original ZIP retained in Gmail. None of these documents is copied into `src/`, marked accepted, or treated as implementation authorization. Their Hub records remain in review/analyzing until checked against current code and primary sources.
