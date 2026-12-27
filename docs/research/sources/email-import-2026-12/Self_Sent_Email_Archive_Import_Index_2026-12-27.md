# Self-sent email archive — curated import index

**Import window:** 27 November–27 December 2026 (last 30 days at the time of import).  
**Mailbox query result:** 71 unique self-sent Gmail threads matched the primary address; the separate query to the secondary self-address returned 16 threads, all overlapping the primary result.  
**Repository:** `egilyad/ai-os-new`, branch `main`.  
**Import date:** 27 December 2026.

This is a curated project-material import, not a mirror of the mailbox. The goal is to preserve relevant research, specs, audits and decisions in Dev Hub without duplicating the existing research library or publishing personal material.

## 1. Canonical source groups added

### Cognitive components and research systems
Full source documents imported from the 17 December email batch include:
- Stochastic Exclusion Search research and engineering specification.
- Role Stochastic Search engineering specification.
- Concept Blending research, repository audit and implementation specification.
- Knowledge Gap Discovery / Enriched Knowledge research and engineering specification.
- KGD/EK coverage, architecture, data model, events/contracts, UI, execution plan, file tree, repository integration, testing and open questions.
- Topic Profiler repository audit.
- Topic Research System pre-specification.
- Question Grid coverage research.
- Agent Presence System research.

Additional email-body materials:
- AI Graph Builder specification v1.1.
- Internal Browser Agent specification v1.0.
- Failure Mode Catalog design notes.

### Agent platforms, desktop and Android
Imported:
- OpenAlly / Android agent comparison.
- Android multi-agent project list (26 December) and phone-agent landscape (23 December).
- Windows computer-use project list.
- Agent orchestration and Android-MCP snapshot.
- Agent memory and Android-server news snapshot.
- Persistent Agents / LangSmith research.
- Droidance research note.
- AgentPark research note.
- GitHub repository inspector/discovery-agent note.
- Perplexity MCP and search-connector notes.

These are dated research leads. Project existence, licenses, stars, feature claims, model support, device compatibility and security claims were not re-audited during this import.

### Muse and agent presence
Imported:
- Muse from Meta research and applicable OS ideas.
- Muse Agent research.
- OpenMuse / Hermes autonomous-systems research.
- Muse Realtime Avatar and agent-presence notes.
- SuperAgents OS recommendations derived from prior project research.

The second Muse recommendations attachment and the second Agent Presence research attachment were treated as duplicates of canonical copies and were not imported again. See Guru-only promotion content was excluded from this OS-focused archive.

### Big AGI
Seven unique source attachments were imported under `big-agi/`:
- `00_anchors.md`
- `ba_llms_routing.md`
- `ba_voice_multimodal.md`
- `ba_tools_agentic.md`
- `ba_aix_server.md`
- `ba_attachments_context.md`
- `Deep Research Big Agi Architecture Ru.md`

The same Big AGI architecture report was attached again in a second email; only one canonical copy was retained.

### Audits and architecture research
Imported:
- Claude audit of ai-os-new (26 December).
- SuperAgents OS architecture review (15 December).
- Abacus.AI ecosystem technical research (15 December).
- Modular AI Operating System architecture research (12 December).

### Archived specification/code packages
Catalogued:
- Gemini Components package: eight component folders, 39 files; reference code only, not integrated.
- Gemini research Markdown package: five OS-relevant documents indexed; five YouTube/promotion/See Guru documents excluded from the OS Hub.
- SuperAgents OS full-audit ZIP (24 December): 28-file inventory indexed as one dated audit snapshot to avoid duplicating the component specifications.
- Three 20 December specification ZIPs: light-theme/design-system, Assistant companion/scheduler, and Gemini integration.

## 2. Materials already present — no second copy created

The 11 December z.ai/GPT research email and 15 December follow-up attachments largely repeat the existing research library and its attachments. Existing canonical material includes the KOMPL and MegaMemory series, GBrain, Business OS research, cognitive components, OpenNotebook, Agentdesktop, Archify, BrainOutside, Orca, SubQ Savant, Second Brain, Goldratt, SaaS feasibility, OpenReach, Mnemosyne, repository dossiers, and associated PDF/DOCX/HTML/PNG files.

The 15 December Research Knowledge Map and library-index emails point to existing Wiki/research files. Their content was not copied into new documents.

The two Meta AI WhatsApp ZIP exports from 27 December are already covered by the eight curated archive documents and eight Inbox cards created earlier. The larger export is canonical; the earlier export was a subset. Neither raw personal chat ZIP is published.

## 3. Deduplication rules applied

1. Exact duplicate attachments: retain one canonical copy.
2. Same report attached to multiple emails: keep one source file and record the duplicate relationship here.
3. Existing research-library file: link to the existing canonical file; do not create another copy.
4. Different dated snapshots on the same topic: preserve separately when the content or claims differ materially.
5. Large ZIP archives: catalogue their internal file inventory and role; do not silently merge generated code into runtime source.
6. AI-generated claims remain dated and unverified unless a separate primary-source audit exists.

## 4. Excluded from the public OS Hub

- Personal messages, contact/address details, shopping lists and unrelated personal content.
- See Guru-only promotion, lead-generation and channel-marketing materials.
- Referral/invitation codes and account-specific links.
- Raw WhatsApp exports and private conversation transcripts.
- Operational terminal transcripts, one-off Git push commands and the PR bundle link; these are execution artifacts, not reusable research documents.
- Duplicate versions of already imported reports and attachments.

## 5. Status and limits

Newly imported research documents are tracked as `analyzing`; their Inbox cards use moderation state `review`. Nothing was automatically accepted into Knowledge Vault. No new runtime code, dependency or database migration was added. Historical branch/commit references in the imported specifications are not current-state assertions.

This index is the canonical map from the self-sent email batch to the material now stored in the repository.


## 6. Attachment access reconciliation — 27 December 2026

The temporary copies of several attachments had expired, but the original Gmail attachments were successfully re-read. The [attachment access register](EMAIL_ATTACHMENT_ACCESS_REGISTER_2026-12-27.md) records the recovered Droidance and Claude audit notes, the 28-file full-audit ZIP, the 39-file Gemini component package, Gemini research and specification ZIPs, AgentPark exports, and duplicate handling. **No SuperAgents OS-relevant attachment is currently confirmed inaccessible.** Raw/private or See Guru-only material remains deliberately excluded; this is not an unavailable queue.


## 7. Additional recovered material — 27 December 2026

The second completeness pass found four canonical source documents that were not listed in the first index version:

- [Discussion history summary, 2 November–5 December](architecture/Discussion_History_Summary_2026-11-02_to_12-05.md) — historical project context and recovered discussion topics; not a current-state report.
- [AI projects and tools catalog, 5 November–5 December](architecture/AI_Projects_and_Tools_Catalog_2026-11-05_to_12-05.md) — catalogue of discussed systems and tools; not a verified inventory.
- [Stochastic Search deep technical research](stochastic-search/STOCHASTIC_SEARCH_DEEP_TECHNICAL_RESEARCH_RU.md) — full final report section recovered from the 15 December email body.
- [Stochastic Search architecture and implementation specification v2.0](stochastic-search/STOCHASTIC_SEARCH_ARCHITECTURE_AND_IMPLEMENTATION_SPEC_RU.md) — full final specification section recovered from the same email body.

The two Stochastic Search deliverables were absent as standalone files in the existing email-import folder despite related SES/Role Stochastic documents being present. They are now retained separately to avoid conflating distinct artifacts. One grouped Inbox record was added; all four sources remain review/analyzing.


## 8. VisualMind and AI Graph Builder competitor source — 27 December 2026

The 20 December attachment from Gmail thread `1a293abf91900b64` was recovered and preserved in [VisualMind AI MindMap research](visualmind/VisualMind_AI_MindMap_Research_2026-12-20.md). It contains the original product review, competitor comparison, multi-agent map architecture, incremental node expansion, and scale/cost notes. It is distinct from the AI Graph Builder specification already imported; the two should be cross-referenced, not merged. A separate Inbox record was added. Product metrics and external claims remain unverified.


## 10. Cognitive component engineering specifications — 27 December 2026

Four complete self-sent email bodies were preserved as standalone source documents:

- [Knowledge Gap Discovery + Enriched Knowledge](cognitive-specs/Knowledge_Gap_Discovery_and_Enriched_Knowledge_Engineering_Spec_2026-12-17.md) — 17 December, Gmail thread `1a28328e6cd0ad40`.
- [Stochastic Exclusion Search](stochastic-search/Stochastic_Exclusion_Search_Research_and_Spec_2026-12-17.md) — 17 December, thread `1a2830508e9a9bb6`.
- [Failure Mode Catalog](cognitive-specs/Failure_Mode_Catalog_Engineering_Spec_2026-12-22.md) — 22 December, thread `1a29f366129f4ff9`.
- [Internal Browser Agent](browser/Internal_Browser_Agent_Engineering_Spec_2026-12-21.md) — 21 December, thread `1a296e07c4c438dd`.

The source specifications explicitly contain audit-unverified assumptions. They are retained as source history, not implementation claims. Existing Concept Blending, DeepSeek/UPGS, Persistent Agents and Abacus AI source documents were verified in the library and not duplicated.


## 11. Final completeness pass — dashboard, menu and Telegram workflow

The 26 December Dashboard and project-menu emails were confirmed against existing canonical source files and were not duplicated:
- [Development Intelligence Dashboard concept](development-notes/Development_Intelligence_Dashboard_Concept_2026-12-26.md) — Gmail thread `1a2b363dcc16fb9c`; describes a proposed Project Control Center, not a completed interface.
- [Historical project menu inventory](development-notes/Historical_Project_Menu_Inventory_2026-12-26.md) — Gmail thread `1a2afd25763a978c`; a static comparison of main and PR #57, not a current navigation guarantee.

A previously unindexed but relevant 21 December workflow email was added as a full source document:
- [Telegram Publishing Workflow Reference](agent-tools/Telegram_Publishing_Workflow_Reference_2026-12-21.md) — Gmail thread `1a298b578de4960b`; preserves the Telegram Poster workflow and the proposal for a native Telegram Bot API publishing workflow. The source said 1Social tools were unavailable; no connection or implementation is claimed.

Two grouped Inbox records were added for these topics. Both remain `review` / `analyzing`, with contribution outcome `proposed`.
