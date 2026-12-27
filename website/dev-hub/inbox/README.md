# Knowledge Inbox records

Published intake records are stored in this directory. Entries remain in the Inbox until they are reviewed and explicitly accepted or rejected. Accepted entries can then be transferred to Knowledge Vault.

## First research batch — Meta AI WhatsApp export (2026-12-27)

26 individual research leads were extracted from the WhatsApp export covering 2026-07-03 through 2026-12-27. The original private chat archive is retained outside the public repository; only curated project/research leads and concise summaries are published here.

All 26 records use:
- Inbox moderation state: `review`
- Document lifecycle: `analyzing`
- Author attribution: `Meta AI`
- Contribution outcome: `proposed`
- Provenance: WhatsApp conversation export; source links point to the referenced public project or paper.

### Topics

- Memory and context: Hindsight, Mem0, MemPalace, OpenViking, Cognee, Graphiti, Supermemory, Letta, claude-mem.
- Reflection and self-evolving agents: Reflexion, Voyager, Darwin Gödel Machine, ACE.
- Android and on-device agents: OpenPhoneUse, Mika, Buddy Android, Ampere, Knotwork, KMP Agent Runtime, Google ADK Kotlin, Koog.
- Cognitive OS and desktop/voice references: Cognitive OS, JARVIS-OS, SOMA, Wingmode, Nyx.

### Trust and review policy

These are research leads, not verified project audits. Descriptions originating from Meta AI are explicitly treated as unverified. Popularity figures, benchmarks, licensing, maintenance, feature claims, compatibility, and security properties must be checked against primary sources before a record is accepted or used as an architectural decision.

The raw WhatsApp archive is not published because it contains private conversation content. The public records contain only selected technical findings and public source links.

See [Document Status](../document-status.html), [Knowledge Inbox](../inbox.html), and [Agent Intake contract](../agent-intake.md).

## First verification report

The first-pass primary-source check of the nine memory/context projects is documented in [`docs/research/sources/Memory_Projects_First_Pass_2026-12-27.md`](../../../docs/research/sources/Memory_Projects_First_Pass_2026-12-27.md). This is a README/repository-metadata pass, not a code audit; the nine Inbox records remain in review/analyzing status.

## Second verification report — self-evolving agents

The first-pass source check of ACE, Reflexion, Voyager and Darwin Gödel Machine is documented in [`docs/research/sources/Self_Evolving_Projects_First_Pass_2026-12-27.md`](../../../docs/research/sources/Self_Evolving_Projects_First_Pass_2026-12-27.md). ACE is the next deep-audit candidate; DGM remains research-only. All related Inbox cards remain in review/analyzing status.

## Deep source audit — ACE

The selected ACE source-code audit is documented in [`docs/research/sources/ACE_Source_Audit_2026-12-27.md`](../../../docs/research/sources/ACE_Source_Audit_2026-12-27.md). Important correction: the inspected implementation applies ADD operations only; general UPDATE/MERGE/DELETE are TODO. ACE is a design reference, not a drop-in runtime.

## Memory systems — deeper source audit

The source-level comparison of Hindsight, MemPalace and Cognee is documented in [`docs/research/sources/Memory_Projects_Deep_Audit_2026-12-27.md`](../../../docs/research/sources/Memory_Projects_Deep_Audit_2026-12-27.md). Important correction: Cognee defaults to SQLite + Ladybug + LanceDB, not PostgreSQL; Hindsight's embedded mode starts a PostgreSQL daemon. Neither is proposed as a core dependency.

## OS-native Memory Evidence Contract

A design proposal grounded in existing Dexie/MemoryEntry/SessionMemory contracts is documented in [`docs/research/sources/Memory_Evidence_Contract_2026-12-27.md`](../../../docs/research/sources/Memory_Evidence_Contract_2026-12-27.md). It proposes immutable source episodes, evidence pointers, temporal facts, reviewable proposals and derived-index lifecycle. No code or Dexie migration has been implemented in this design phase.


## Complete Meta AI WhatsApp archive import — 2026-12-27

The two Gmail ZIP exports have now been organized into eight research documents and eight Inbox intake cards. The latest export contains 878 messages (518 Meta AI, 360 user messages) across 2026-07-03–2026-12-27. The combined source inventory contains **179 unique GitHub repository URLs**. This is a source inventory, not a verified ranking or technical audit.

### New archive documents
- [Complete GitHub source index — all 179 repositories](../../../docs/research/sources/Meta_AI_WhatsApp_Complete_Source_Index_2026-12-27.md)
- [PC Cognitive OS and Windows agents](../../../docs/research/sources/Meta_AI_WhatsApp_PC_Cognitive_OS_2026-12-27.md)
- [Android agents, phone-use and Compose UI](../../../docs/research/sources/Meta_AI_WhatsApp_Android_Research_2026-12-27.md)
- [Android remote control and approval plane](../../../docs/research/sources/Meta_AI_WhatsApp_Remote_Control_Research_2026-12-27.md)
- [Agent architecture, skills and capability composition](../../../docs/research/sources/Meta_AI_WhatsApp_Agent_Architecture_Skills_2026-12-27.md)

### Import policy
- Existing 26 project cards were retained; no duplicate cards were created for those projects.
- Eight new intake cards point to the complete archive index, thematic research documents, technical chronology, model/news snapshots and Muse/Gemini workflow notes.
- All eight new cards are `state: review` and `lifecycleStatus: analyzing`; nothing was automatically accepted or moved to Knowledge Vault.
- Historical model/news digests are treated as dated snapshots, not current facts.
- Personal/private conversation, raw WhatsApp ZIPs, credentials and unrelated details are not published.
- Claims and repository descriptions from Meta AI remain unverified unless a separate primary-source audit is linked.

- [Technical chronology and project context](../../../docs/research/sources/Meta_AI_WhatsApp_Technical_Chronology_2026-12-27.md)
- [Model and AI news snapshots, 17–27 December](../../../docs/research/sources/Meta_AI_WhatsApp_Model_News_Snapshots_2026-12-27.md)
- [Muse Agent and Gemini Tasks workflows](../../../docs/research/sources/Meta_AI_WhatsApp_Muse_Gemini_Workflows_2026-12-27.md)

The chronology distinguishes user-confirmed historical intent from Meta AI's generated interpretations and dated news claims. It is context, not a current implementation specification.


## Self-sent Gmail archive import — 27 December 2026

A curated set of materials from 71 unique self-sent Gmail threads dated within the previous 30 days has been added. The complete scope, duplicate handling, existing-library matches and exclusions are documented in [the email archive import index](../../../docs/research/sources/email-import-2026-12/Self_Sent_Email_Archive_Import_Index_2026-12-27.md).

### Eleven new intake records

- [Cognitive components and research systems](email-2026-12-27-cognitive-components.md)
- [Android, desktop and agent platforms](email-2026-12-27-agent-platforms.md)
- [Muse, agent presence and Big AGI](email-2026-12-27-muse-bigagi.md)
- [Project audits and architecture reviews](email-2026-12-27-project-audits.md)
- [Gemini code and implementation-spec archives](email-2026-12-27-reference-archives.md)
- [Complete import and deduplication index](email-2026-12-27-import-index.md)
- [Historical catalogue and Stochastic Search deliverables](email-2026-12-27-historical-and-stochastic-search.md)
- [VisualMind — AI MindMap research](email-2026-12-27-visualmind.md)
- [Cognitive component specifications batch](email-2026-12-27-cognitive-specs-batch.md)
- [Project Control Center and historical menu](email-2026-12-27-project-control-dashboard.md)
- [Telegram publishing workflow reference](email-2026-12-27-telegram-publishing-workflow.md)

All eleven records use Inbox moderation state `review`, document lifecycle `analyzing`, author attribution `Email archive`, and contribution outcome `proposed`. They are grouped intake records, not six claims of agent activity. No material was automatically accepted or transferred to Knowledge Vault.

### Deduplication and privacy

- Existing research-library materials (including the 11 December z.ai/GPT batch and the 15 December research map) were linked/referenced, not copied again.
- Repeated Big AGI, Muse recommendations, Agent Presence and Meta AI WhatsApp attachments were reduced to canonical copies.
- Personal messages, See Guru-only promotional material, referral codes, raw WhatsApp exports, operational terminal logs and the PR bundle link were excluded from the public OS Hub.
- Archived ZIP packages are catalogued as historical sources. Generated code inside them was not copied into `src/` or treated as integrated implementation.


## Attachment recovery register — 27 December 2026

Temporary conversation copies that had expired were recovered from the original Gmail attachments. No SuperAgents OS-relevant attachment is currently confirmed inaccessible. See the [attachment access register](../../../docs/research/sources/email-import-2026-12/EMAIL_ATTACHMENT_ACCESS_REGISTER_2026-12-27.md) for recovered files, deliberate exclusions and the empty pending queue.
