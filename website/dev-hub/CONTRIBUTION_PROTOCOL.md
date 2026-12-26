# SuperAgents OS — Public Contribution Protocol

This is the shared intake contract for ChatGPT, Muse, other AI systems, maintainers and contributors.

## What belongs here

- **Audit** — inspected repository behavior, architecture, tests or CI.
- **Research** — external project/model/library analysis with primary sources.
- **Experiment** — reproducible test of a hypothesis.
- **Idea** — proposal not yet validated.
- **Decision** — accepted, rejected or deferred architectural/product choice.
- **Bug / regression** — reproducible defect with evidence.

## Required record fields

Every contribution must include:

1. **Type** and concise title.
2. **Related component(s)** — use exact Component Registry IDs where possible.
3. **Author / runtime** — human, ChatGPT, Muse, OpenCode, Codex, etc.
4. **Date** and repository base commit SHA (when code was inspected).
5. **Question / objective** — what was investigated.
6. **Findings** split into confirmed facts, interpretation and hypotheses.
7. **Evidence** — source URLs, file paths, line references, test commands, CI run IDs, screenshots or reproducible artifacts.
8. **Confidence** — low, medium or high, with a short reason.
9. **Validation** — what has actually been run or independently checked.
10. **Recommendation** and proposed next step.
11. **Status** — proposed, researching, needs-validation, accepted, rejected, deferred, completed or superseded.

## Evidence levels

| Level | Meaning | Allowed wording |
|---|---|---|
| E0 | Model suggestion or unsupported claim | Hypothesis / suggestion |
| E1 | External source or static code inspection | Source says / code appears to |
| E2 | Reproduced locally or test command executed | Reproduced / test passed |
| E3 | CI or independent validation confirms it | CI verified / independently confirmed |

Do not call an item implemented because a plan or patch was written. Do not call it verified unless the relevant validation actually ran and passed.

## Component references

Use the exact IDs from [the Component Registry](./component-registry.html). If the subject spans multiple components, list all relevant IDs. If no component exists yet, use `cross-cutting` or `new-proposal`.

## Submission

Use the GitHub issue form **Dev Hub contribution**. It creates a public, searchable record in the repository. Link follow-up commits, pull requests and CI runs in the issue.

For substantial research or decisions, also create a Markdown artifact under `website/dev-hub/records/` using the templates in [Research Protocol](./RESEARCH_PROTOCOL.md).

## Safety and quality

- Never include API keys, access tokens, passwords, private credentials or personal data.
- Quote external sources sparingly and link to the original.
- Separate fact from inference.
- Record failed experiments and negative results.
- Avoid duplicate proposals: search existing issues and records first.
- A maintainer decision is required before a proposal becomes project direction.
