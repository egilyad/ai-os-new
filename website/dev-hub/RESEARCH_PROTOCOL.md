# Public Research & Experiment Record

This directory is the shared record format for AI research, technical audits, hypotheses and experiments in SuperAgents OS.

## Research entry template

Create one Markdown file per substantial research item.

```md
# Research: <topic>

- Date:
- Status: proposed | researching | reviewed | accepted | rejected | superseded
- Owner/runtime:
- Related component:
- Sources:
- Repository evidence:

## Question
What are we trying to understand?

## Findings
Separate confirmed facts from interpretation.

## Options
List viable approaches and trade-offs.

## Recommendation
State the recommended next step and why.

## Validation
What code inspection, test, benchmark or prototype would prove it?

## Decision
accepted | rejected | deferred, with date and rationale.
```

## Experiment entry template

```md
# Experiment: <hypothesis>

- Date:
- Status: planned | running | completed | inconclusive | cancelled
- Related component:
- Variables:
- Baseline:
- Success criteria:

## Hypothesis

## Method

## Results
Include raw measurements or links to reproducible artifacts.

## Interpretation

## Decision and follow-up
```

## Evidence rules

- Mark facts as **confirmed** only when supported by code, tests, CI output or a primary source.
- Mark model-generated suggestions as **hypotheses** until checked.
- Record negative results; do not silently discard failed approaches.
- Keep source URLs, commit SHAs, workflow run IDs and test commands.
- Do not publish credentials, access tokens or personal data.

## Публикация результатов

Для первичной отправки используй [Contribution Protocol](./CONTRIBUTION_PROTOCOL.md) и [форму GitHub Issue](https://github.com/egilyad/ai-os-new/issues/new?template=dev-hub-contribution.yml). Для долговременного результата создай Markdown-файл в [records](./records/README.md) и свяжи его с Issue, PR и CI-run.
