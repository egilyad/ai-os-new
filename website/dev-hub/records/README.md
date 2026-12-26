# Dev Hub Records

This folder contains durable public research notes, audits, experiments and decisions.

## File naming

Use `YYYY-MM-DD-short-topic.md`, for example `2026-12-26-browser-session-audit.md`.

## Machine-readable index

Every published Markdown record must also have one entry in `index.json`. The public Records page reads this index and the Component Registry JSON. Keep the Markdown file as the full source document; the JSON entry is only its searchable catalogue metadata.

Required fields:

- `recordId`: stable unique ID, e.g. `REC-2026-0001`
- `title`: exact Markdown heading
- `path`: relative Markdown path from this directory, e.g. `2026-12-26-browser-session-audit.md`
- `date`: ISO date (`YYYY-MM-DD`)
- `type`: `audit | research | experiment | decision | bug | idea`
- `status`: `proposed | researching | needs-validation | accepted | rejected | deferred | completed | superseded`
- `componentIds`: array of exact IDs from the Component Registry; use `cross-cutting` or `new-proposal` only when appropriate
- `baseCommit`: repository commit SHA used for the analysis
- `evidenceLevel`: `E0 | E1 | E2 | E3`
- `summary`: short factual description

Optional fields: `confidence`, `sourceUrls`, `issueUrl`, `pullRequestUrl`, `validation`.

Do not add a record to the index until its Markdown artifact exists. Never invent findings, dates, validation or evidence.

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
