# Decision: Separate Knowledge Vault from Wiki sync

- Date: 2026-12-27
- Author / runtime: ChatGPT; catalogued from existing project materials
- Type: decision
- Status: accepted
- Related components: cross-cutting
- Base commit: 401b5348bd97e0e1ab3cf71e02462ee2fde470ca
- Evidence level: E1
- Confidence: medium

## Objective

Knowledge Vault is a separate repository-backed workspace without automatic Wiki synchronization.

## Source and findings

The selected direction is a separate Knowledge Vault in the repository, without automatic Wiki synchronization. The decision concerns organization of research material; it does not imply that every ingestion or publication workflow is implemented. Follow-up: maintain explicit links and avoid duplicate records.

Source: [website/dev-hub/CONTRIBUTION_PROTOCOL.md](https://github.com/egilyad/ai-os-new/blob/401b5348bd97e0e1ab3cf71e02462ee2fde470ca/website/dev-hub/CONTRIBUTION_PROTOCOL.md)

## Validation

This is a catalogue entry based on existing documentation, not a new runtime test. No new CI validation was performed.

## Follow-up

Review the source and record any subsequent verification in a linked update.
