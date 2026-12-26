# Dev Hub Records

This folder contains durable public research notes, audits, experiments and decisions.

## File naming

Use `YYYY-MM-DD-short-topic.md`, for example `2026-12-26-browser-session-audit.md`.

## Record template

```md
# <Type>: <Title>

- Date: YYYY-MM-DD
- Author / runtime:
- Type: audit | research | experiment | idea | decision | bug
- Status: proposed | researching | needs-validation | accepted | rejected | deferred | completed | superseded
- Related components:
- Base commit:
- Evidence level: E0 | E1 | E2 | E3
- Confidence: low | medium | high

## Objective

## Confirmed facts

## Interpretation and hypotheses

## Evidence
- Source:
- Repository path / lines:
- Test or CI run:

## Validation performed

## Gaps / risks

## Recommendation

## Decision and follow-up
```

Use [Contribution Protocol](../CONTRIBUTION_PROTOCOL.md) for definitions and evidence rules. Link the corresponding GitHub issue and follow-up commits. Never store secrets or private credentials here.
