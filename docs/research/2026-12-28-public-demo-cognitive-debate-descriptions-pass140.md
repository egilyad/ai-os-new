# Public Demo cognitive and debate feature descriptions — Pass 140

Date: 2026-12-28  
Base commit: `d32adfd17f24ce345d2aab34c9f9d56572bb6c2d`

## Scope

Reviewed a further 25 navigation entries across debate work and reasoning/evaluation. The review used the canonical workspace placement IDs and route registry identifiers. Copy remains deliberately descriptive and does not claim that the public Demo executes these tools.

## Added reviewed descriptions

Debate and synthesis:
- Synthesis, Debate Rooms, Debate Tournament, Audience, Argument Graph, Strategy Builder.
- Debate Analysis, Debate History, Debates Manager, Debate Topics, Debate Templates.
- Debate Quality and Quality Impact.

Reasoning and epistemic methods:
- Experimental Methods, Steelman, Bayesian Judge, Blind Evaluation, Credibility.
- Entanglement, Anchoring, Belief Mining, Expert Witness, Rhetoric.
- Bias Profiler and Incentive Detector.

Descriptions distinguish debate organization, argument representation, review/history, evaluation and individual reasoning concepts. Where an item name is method-specific, the copy stays close to the name and avoids claiming unverified algorithmic behavior.

## Totals

The curated feature-specific set now contains 67 IDs. All 282 navigation entries continue to receive a safe label, description and presentation status. Remaining unreviewed items retain the conservative generic fallback.

## Safety and compatibility

No route definitions, placements, workspace order, runtime services or capability decisions changed. Public Demo remains an isolated informational explorer: operational debate engines, reasoning services, provider access and local runtime state are not mounted. Desktop navigation and the legacy Sidebar are untouched.

## Verification

Updated tests to require 67 reviewed IDs, preserve all-item coverage and assert the newly reviewed debate/reasoning subset. Tests were added but not executed during this GitHub API-only pass; CI status for the resulting commit must be checked separately.
