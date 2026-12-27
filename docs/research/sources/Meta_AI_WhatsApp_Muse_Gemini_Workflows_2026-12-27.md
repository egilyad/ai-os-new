# Meta AI WhatsApp — Muse Agent and Gemini Tasks workflows

**Source period:** 2026-12-17–2026-12-27  
**Status:** workflow notes extracted from conversation; product behavior and connector availability are not independently verified here.

## 1. What the conversation covered

The user began experimenting with Muse Agent on Android and Gemini scheduled tasks. The conversation explored how to use agents beyond chat: research, recurring monitoring, email/document workflows, scheduled actions, and publishing or organizing results.

The durable intended workflow for SuperAgents OS research was:
1. collect project/news findings with direct links;
2. export or transfer the research into the Dev Hub;
3. keep incoming material in Knowledge Inbox for review;
4. have an agent prepare structured records and supporting evidence;
5. publish or promote only after the configured review path.

This is an intended workflow, not proof that Muse or Gemini is connected to the Dev Hub. The current Agent Intake contract is a paste/file import format, not a live HTTP endpoint or direct push API.

## 2. Muse Agent topics from the export

The conversation mentioned:
- mobile-first agent interaction and operating apps through connectors;
- scheduled/recurring research and digest workflows;
- Gmail, Calendar, Drive and Docs as possible connector categories;
- skill catalogs and connector catalogs;
- approval requirements for side-effecting actions;
- using an agent to create structured research records rather than dumping unstructured chat logs.

The transcript includes advice to begin with a small connector set and read-only operations before enabling sending, purchasing or deletion. This is preserved as a proposed safety posture, not a verified description of current Muse settings.

### Muse skill and connector catalogs

See the separate [Agent Architecture and Skills research map](./Meta_AI_WhatsApp_Agent_Architecture_Skills_2026-12-27.md) for the GitHub skill/connector repositories. Catalog contents, safety ratings and install instructions need primary-source review.

## 3. Gemini Tasks topics from the export

The conversation discussed scheduled actions and possible Gmail/Calendar/Drive/Docs integrations. It also raised the need to inspect the full saved prompt after editing a scheduled task, so that a change in wording does not silently broaden the action.

This is a historical operational note. Current Gemini Tasks capabilities, connector permissions, scheduling limits and available actions must be checked in official documentation before relying on them.

## 4. Proposed safety checklist for agent workflows

Use this as a review checklist, not as an assertion about any vendor's current UI:

- Start with read-only access where possible.
- Separate reading/searching from sending, publishing, deleting, purchasing and permission changes.
- Require explicit approval for side effects.
- Keep the scheduled prompt visible and versioned.
- Log task identity, trigger, input sources, output, evidence and actions taken.
- Store research as structured Inbox records, not as unreviewed canonical knowledge.
- Detect duplicate source URLs and duplicate project IDs.
- Preserve the original source and attribution.
- Never pass a personal access token to a third-party agent.
- Do not represent a planned connector or workflow as connected until an actual end-to-end test succeeds.

## 5. Dev Hub integration boundary

The current public Dev Hub has:
- Knowledge Inbox with local drafts and explicit review states;
- Agent Intake JSON Schema and paste/file import;
- Agent Registry, Agent Activity, Work Queue and Agent Reports;
- Contribution Ledger and Agent Review.

The Agent Intake contract is not a live ingestion API. Direct automated submission would require a separately secured integration with least-privilege credentials, audit logging, rate limiting, identity verification and duplicate handling. Until such an integration exists, agents should produce contract-conforming JSON/Markdown for controlled import.

## 6. Related materials

- [Complete GitHub source index](./Meta_AI_WhatsApp_Complete_Source_Index_2026-12-27.md)
- [Agent architecture and skills](./Meta_AI_WhatsApp_Agent_Architecture_Skills_2026-12-27.md)
- [Technical chronology](./Meta_AI_WhatsApp_Technical_Chronology_2026-12-27.md)
- [Model and AI news snapshots](./Meta_AI_WhatsApp_Model_News_Snapshots_2026-12-27.md)
