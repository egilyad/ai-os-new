# TRS R1-C implementation checkpoint — Coverage Matrix

**Date:** 2026-12-21  
**Branch:** `feat/component-registry-core`  
**Scope:** Pure, deterministic nine-dimension Coverage Matrix. This is an implementation checkpoint, not a release acceptance decision.

## Implemented

- Replaces the prototype scalar summary contract with a versioned `CoverageMatrixSnapshot`.
- Emits one cell for each `profileNodeId × dimension` across nine dimensions:
  `topic`, `question`, `evidence`, `source`, `depth`, `perspective`, `temporal`, `implementation`, `uncertainty`.
- Each cell records a qualitative state, explanation, question IDs, answer revision IDs, claim IDs, source reference IDs and known unknowns.
- Snapshot includes session/cycle/profile/grid versions, calculation version and explicit `knownUnknowns`.
- There is no aggregate coverage ratio or overall completeness field.
- Source independence is counted only from explicit origin/syndication clusters. Multiple URLs without origin-cluster evidence do not establish independent sources.
- Evidence support requires explicit claim-to-source links and a recorded cross-check.
- Temporal evaluation requires an explicit snapshot timestamp and freshness window. Missing/invalid dates remain unknown; old sources are marked stale.
- Uncertainty is not inferred from silence: no uncertainty record yields `unknown`, while recorded known unknowns or unresolved contradictions remain visible.
- Inputs are validated for session/version policy, profile-node references, question IDs, claim/source links and depth bounds.

## Tests authored

- Nine cells per profile node and deterministic output.
- Per-cell provenance and known-unknown aggregation.
- No aggregate completeness scalar.
- Independent origin clusters versus duplicate URLs from one publisher.
- Explicit claim-to-source provenance.
- Stale and undated sources.
- Unresolved contradiction state.
- Unknown profile node and invalid freshness policy rejection.

## Limitations / next gate

- The matrix is only as complete as the persisted evidence records supplied to it; it does not discover missing profile directions by itself.
- Profile provenance, answer revisions and source-reference persistence are still pending R1-D.
- The `CoverageEvidenceRecord` is currently a calculation input contract; adapter from persisted Answer/SourceRef records is not yet implemented.
- Tests have been authored but **not executed in this environment**. No CI run has been confirmed for the latest TRS commits.
- R1-C is not accepted until the repository test suite and typecheck pass on the exact commit and persisted-record replay tests are added in R1-D.
