<!-- АВТОСГЕНЕРАЦИЯ: файл создан scripts/gen-wiki-docs.mjs из корпуса Wiki (src/components/WikiPanel). Не редактировать вручную. -->

# NotebookLM / Gemini Notebook Automation & MCP Ecosystem Dossier

> Раздел: **Исследования и технологии** · Статус: documented · Теги: исследования, memory, knowledge-graph

Источники: `docs/research/sources/ecosystem.md`

# NotebookLM / Gemini Notebook Automation & MCP Ecosystem Dossier

**Date of research:** December 9, 2026 (all web verification performed live on this date)
**Scope:** Official Google APIs for NotebookLM (now "Gemini Notebook"), product limits, the unofficial automation/MCP ecosystem, undocumented API mechanics, ToS risk, and MCP standard notes.
**Confidence marks:** **VERIFIED** = page opened and read; **SEARCH-SNIPPET** = only search-result snippet seen; **UNVERIFIED** = plausible but not confirmed.

---

## 1. Official API Status (as of December 2026)

### 1.1 The name changed: NotebookLM → Gemini Notebook (July 16, 2026)

On **July 16, 2026, Google renamed NotebookLM to Gemini Notebook** (VERIFIED: https://blog.google/innovation-and-ai/products/gemini-notebook/notebooklm-gemini-notebook and https://workspaceupdates.googleblog.com/2026/07/notebooklm-now-gemini-notebook.html). The product "remains a standalone product," gained a "secure cloud computer" (native code execution per notebook, live for AI Ultra subscribers first), and notebooks can be opened inside the Gemini app. Nothing in the rename announcement mentioned an API. Any December 2026 research must use both names: docs, endpoints and the web app moved to `notebook.google.com` (VERIFIED via https://notebook.google.com snippet + rename posts), while Google Cloud enterprise docs still use `notebooklm-enterprise` paths.

Timeline correction to the "Nov 2025 announcement" premise: as of December 2025 there was **no public NotebookLM API for consumers** — only the enterprise edition had one. A Dec 24, 2025 forum thread confirms the Enterprise API docs existed but the forum could not answer whether "Reports" could be generated via API, and Google support redirected the user elsewhere (VERIFIED: https://discuss.ai.google.dev/t/is-there-notebooklm-api-endpoint-support-for-the-reports-feature/113217). NotebookLM Enterprise itself launched earlier as part of Agentspace (SEARCH-SNIPPET: https://www.reddit.com/r/google/comments/1hdfc69/google_debuts_notebooklm_for_enterprises — "launching today in early access" as part of Agentspace).

### 1.2 There are TWO official APIs now — do not conflate them

**(A) Gemini Notebook API (consumer, personal accounts) — Early Access Public Preview, launched early November 2026**

- REST interface for programmatically creating and managing notebooks and sources; base endpoint `https://notebook.googleapis.com/v1`; **free during the preview**; **personal Google Accounts only — Workspace accounts "not yet supported"** (VERIFIED: https://developers.google.com/notebook/docs and https://developers.google.com/notebook/docs/rate-limits).
- Docs first archived **November 4, 2026** (VERIFIED: https://www.nlmtools.com/blog/notebooklm-api, which states "Public Preview since early November 2026 (earliest archived docs: 4 November 2026)", facts re-checked 2026-11-27/28).
- **No API key support**: "The API doesn't accept API keys." OAuth 2.0 Bearer token required, plus `x-goog-user-project: PROJECT_ID` header; tokens expire after one hour; the standard `gcloud auth print-access-token` token lacks the notebook scope (`https://www.googleapis.com/auth/notebook`) and must be re-minted with the scope (VERIFIED: https://developers.google.com/notebook/docs/mcp, https://www.nlmtools.com/blog/notebooklm-api).
- Account must have opened notebook.google.com at least once (else `404 NOT_FOUND (Account not found for user.)`); Workspace accounts get `403 PERMISSION_DENIED (WORKSPACE_ACCOUNT_NOT_SUPPORTED)` (VERIFIED via nlmtools write-up, cross-checked with official docs page language).
- **Supported operations (8 REST methods, 7 mirrored as MCP tools):** create/list/get/update(rename) notebooks; add sources (web page, YouTube, plain text, Markdown); list sources; get source status (`PROCESSING` → `ACTIVE`/`FAILED`). **File upload exists in REST only** (`UploadSource`), not via MCP (VERIFIED: https://developers.google.com/notebook/docs/mcp).
- **What it CANNOT do (roadmap items, no dates):** no chat/query/retrieval ("Retrieving information from a notebook"), no artifact generation (Audio Overviews, reports — "Generating artifacts"), no delete operations, no Drive URLs (rejected as "unsupported URL domain"), no Workspace accounts (VERIFIED: https://developers.google.com/notebook/docs/roadmap).
- **Not in AI Studio, not in Vertex:** it is its own API on `notebook.googleapis.com`, enabled on your own Google Cloud project. An AI Studio Gemini API key will not work (VERIFIED: official docs + nlmtools).
- **Official remote MCP server:** `https://notebook.googleapis.com/mcp`, Streamable HTTP / JSON-RPC 2.0 transport, 7 tools (create_notebook, get_notebook, list_notebooks, update_notebook, create_source, get_source, list_sources); OAuth scope `https://www.googleapis.com/auth/notebook`; config examples given for Claude Code (`claude mcp add ... --transport http`) and Cursor (`mcpServers` JSON with URL + headers) (VERIFIED: https://developers.google.com/notebook/docs/mcp).

**(B) Enterprise API (Google Cloud, "Gemini Notebook for business", formerly NotebookLM Enterprise / Gemini Notebook Enterprise) — Pre-GA preview, built on Discovery Engine**

- Notebook management: `notebooks.create/get/listRecentlyViewed (≤500)/batchDelete/share` under `projects.locations.notebooks`, `v1alpha`, host `ENDPOINT_LOCATION-discoveryengine.googleapis.com` (`us`/`eu`/`global` multi-regions; US-only transit endpoint `discoveryengine.us.rep.googleapis.com`); requires `Cloud NotebookLM User` IAM role (`roles/discoveryengine.notebooklmUser`) and per-user license; sharing supports writer/reader roles (VERIFIED: https://docs.cloud.google.com/gemini/enterprise/notebooklm-enterprise/docs/api-notebooks).
- Sources API companion page for adding/managing sources (VERIFIED exists: https://docs.cloud.google.com/gemini/enterprise/notebooklm-enterprise/docs/api-notebooks-sources).
- **Audio Overview generation IS available on the enterprise side:** `notebooks.audioOverviews.create` (POST with `sourceIds`, `episodeFocus`, `languageCode`) and `.delete`; one audio overview per notebook at a time; generation takes minutes (VERIFIED: https://docs.cloud.google.com/gemini/enterprise/notebooklm-enterprise/docs/api-audio-overview).
- **Standalone podcast API** (no notebook/data store needed, direct source content, "Podcast API User" role) also exists in the Discovery Engine family (VERIFIED for existence via release-notes search snippet + audio-overview page's audio-overview-vs-podcast contrast; full podcast API page not opened — SEARCH-SNIPPET: https://docs.cloud.google.com/gemini/enterprise/docs/release-notes; allowlist discussion Jan 28, 2026: https://discuss.ai.google.dev/t/request-allowlist-access-for-gemini-podcast-api/119469).
- Naming churn: "Gemini Notebook Enterprise" renamed to **"Gemini Notebook for business"** on **November 12, 2026**, "the APIs still use the same endpoints" (VERIFIED: https://docs.cloud.google.com/gemini/enterprise/docs/release-notes).
- Schema fragility on the enterprise side too: Sept 14, 2026 Discovery Engine `v1alpha` breaking change — notebooks resource restored with create/get/batchDelete/listRecentlyViewed; fields marked read-only/immutable; `name`/`parent` now strictly required (VERIFIED: https://google-cloud-radar.com/changes/2026-09-14-discoveryengine).
- **Pricing:** $9 USD per license per month, minimum 15 licenses (=$135/month floor) for the enterprise edition (SEARCH-SNIPPET via nlmtools article summary; verify on Google Cloud pricing page before citing in a report).

### 1.3 Consumer API rate limits and quotas (official numbers)

All VERIFIED at https://developers.google.com/notebook/docs/rate-limits (Google's limits page, reported as updated Nov 20, 2026 by nlmtools):

- **Per Cloud project:** 100 RPM read (GetNotebook, ListNotebooks, GetSource, ListSources); 100 RPM write (CreateNotebook, UpdateNotebook, CreateSource, UploadSource).
- **Per user:** CreateSource 20/min; UploadSource 20 uploads/min; all other methods 60 RPM per method.
- Exceeding → `429 RESOURCE_EXHAUSTED`; retry with exponential backoff + jitter; UploadSource 429s include a `RetryInfo` wait hint.
- **Size limits:** 500,000 words/source; 1 MB inline `text_content`; **200 MiB (209,715,200 bytes) uploaded file**; 500-char `displayName`.
- **Free during Public Preview**; no post-preview pricing announced.
- Data sources: public web pages (no login/paywall), public/unlisted YouTube videos with captions, text/Markdown, uploaded files (PDF, docs, audio, images...). **No Drive URLs yet** (roadmap).

### 1.4 Does the official consumer API support chat and citations?

**No.** As of December 2026 the consumer Gemini Notebook API has **no chat/query method and no citation-returning retrieval method** — "Retrieving information from a notebook" is only a roadmap item (VERIFIED: roadmap + MCP tool list). This is the single biggest capability gap that unofficial clients fill. The enterprise Discovery Engine side exposes notebook/source/audio-overview management; a "Retrieve" API was referenced in release-note search snippets ("For more information, see Retrieve...") but the entry is in a truncated section of the release notes and its current availability/stage could NOT be verified (UNVERIFIED — flag in any report).

---

## 2. Product Limits: Free vs Plus vs Pro vs Ultra

Primary source VERIFIED: https://support.google.com/gemininotebook/answer/16213268 (official plans help page, "Usage Limits (Subject to Change)"):

| Limit | Free | Plus | Pro | Ultra (20 TB) | Ultra (30 TB) |
|---|---|---|---|---|---|
| Notebooks per user | 100 | 200 | 500 | 500 | 500 |
| Sources per notebook (non-notes) | 50 | 100 | 300 | 500 | 600 |
| Notes sources per notebook | 500 | 500 | 500 | 600 | 600 |

- Daily quotas "reset after 24 hours", monthly after 30 days. Auto-generated artifacts (reports, flashcards, infographics, slide decks, audio/video overviews created when sources are added) "do not contribute to limits". Enterprise tiers get "5X or more notebook artifacts".
- The same tier table (Free 100/50, Plus 200/100, Pro 500/300, Ultra 500/600) is what the **official API rate-limits page enforces** for API-created notebooks (VERIFIED: rate-limits page) — i.e., API quota is bounded by your consumer plan tier.
- Free-tier daily generation limits (50 chat questions/day, 3 Audio Overviews/day, 3 Video Overviews/day, usage window refresh ~5 hours) are reported consistently by third parties (SEARCH-SNIPPET: https://medium.com/@mubashirburfat4/notebooklm-free-vs-plus-vs-pro-vs-ultra-which-plan-is-actually-worth-it-in-2026-4b4c4adfe829, https://www.sourclip.com/blog/notebooklm-pricing, https://www.kortex-notebooklm.com/blog/gemini-notebook-usage-limits) but were NOT found on the official plans page I opened; cite as third-party-reported.
- 200 MB/file and 500,000 words/source confirmed as API limits (VERIFIED, official rate-limits page) and echoed by third parties for the web UI (SEARCH-SNIPPET: https://fast.io/resources/notebooklm-limits).
- Pro-level plan = Google One AI Premium lineage: NotebookLM Plus for individuals arrived Feb 2025 via Google One AI Premium (SEARCH-SNIPPET: https://en.wikipedia.org/wiki/Gemini_Notebook + https://workspaceupdates.googleblog.com/2025/02/notebooklm-and-notebooklm-plus-now-workspace-core-service.html).

---

## 3. Unofficial Automation Ecosystem (beyond the three known projects)

The three baseline projects being compared against (jacob-bd/gemini-notebook-mcp-cli, CharlieCardenasToledo/gemini-notebook-mcp, Rafaspaziani/notebooklm-mcp) could NOT be individually re-verified in this session (GitHub API rate-limited on direct repo lookups; `gh` CLI unavailable; search API returned nothing for those exact names on the queried terms) — their stars/push dates remain **UNVERIFIED** here. Projects below are the ones found that **add material capability differences**.

### 3.1 teng-lin/notebooklm-py — the dominant unofficial client (Python)

- **URL:** https://github.com/teng-lin/notebooklm-py · **PyPI:** https://pypi.org/project/notebooklm-py/
- **Maturity:** ~**20,534 stars**, created Jan 7 2026, pushed Dec 8 2026 (VERIFIED via GitHub search API). PyPI `notebooklm-py` v0.8.7; PyPI package `notebooklm` v0.1.1 is a shim that installs it (import name `notebooklm`) (VERIFIED via PyPI registry JSON).
- **Mechanism:** **undocumented web RPC (`batchexecute`) by default** — the internal Google endpoint — plus a second **opt-in "Android backend"** using NotebookLM's mobile **gRPC service with bearer auth** (master token mints short-lived mobile tokens). This dual-backend design is unique (VERIFIED: README fetched raw from GitHub).
- **Material differences vs the three baselines:** (1) full coverage of Studio artifacts — audio overviews, **video overviews, slide decks, quizzes, flashcards, infographics, data tables, mind maps, study guides, reports** — with bulk/batch downloads (MP3/MP4/PDF/PNG/CSV/JSON/Markdown) and export to Docs/Sheets, several of which the web UI doesn't offer; (2) **source-grounded, cited chat** (`ask --json`, `ask --save-as-note`) including Deep Research (`source add-research --mode deep`) with auto-import; (3) ships as **Python library + CLI + MCP server (stdio and self-hosted remote Streamable HTTP behind Cloudflare/Tailscale tunnel so claude.ai/ChatGPT mobile can use it) + local REST server**; (4) multi-profile/multi-account, cron-friendly `auth refresh --quiet`; (5) packaged as an agent **skill** (`SKILL.md`, `npx skills add`, OpenClaw/Codex integration). Explicit "use at your own risk" disclaimer: undocumented APIs, can break, rate limits apply (VERIFIED: README).

### 3.2 PleasePrompto/notebooklm-mcp (archived) — browser-automation MCP server

- **URL:** https://github.com/PleasePrompto/notebooklm-mcp · npm `notebooklm-mcp` (v2.0.0 line; v1 unsupported)
- **Maturity:** ~**3,453 stars**; **ARCHIVED / unmaintained as of September 2026** — "no updates, bug fixes or support... may stop working when the upstream services change. Feel free to fork." (VERIFIED: README fetched raw; archive status corroborated by nlmtools article.)
- **Mechanism:** drives a **real Chrome via Patchright** (stealth + persistent fingerprint) — i.e., hardend browser automation, not raw RPC. One-time `setup_auth` opens a visible login window (xvfb on headless Linux), then persistent Chrome profile.
- **Material differences:** **DOM-level citation extraction** (reads citations from the rendered page), chat against a notebook, source ingestion, audio overview generation; stdio + Streamable HTTP transports; multi-account. The stealth-browser approach is the alternative school to cookie-replay RPC clients — more resilient to DOM changes but heavier and slower (VERIFIED: README).

### 3.3 npm `notebooklm-mcp` — now a different project (name reuse!)

The npm package `notebooklm-mcp` v2.0.0 (published/modified May 2026) is described as "MCP server for Google NotebookLM — chat, source ingestion, audio overviews, citations, stdio + Streamable-HTTP transports" (VERIFIED: registry.npmjs.org JSON). This is distinct from the archived PleasePrompto package lineage and shows the package name now points at a maintained successor — anyone writing "install notebooklm-mcp" instructions must check which project they mean.

### 3.4 Other npm packages with distinct capabilities (VERIFIED via npm registry search)

- **`@roomi-fields/notebooklm-mcp` v4.13.0** — "Google Gemini Notebook (formerly NotebookLM) over MCP **+ a local HTTP REST API**"; versioned `n8n-nodes-gemini-notebook` (v4.13.0) exists for **n8n workflow automation** — the only ecosystem entry targeting n8n.
- **`@m4ykeldev/notebooklm-mcp` v0.5.1** — "27 tools for notebooks, sources, research" — the broadest advertised tool surface.
- **`@pan-sec/notebooklm-mcp` v2026.5.0** — "**Security-hardened** MCP server... compliance-ready architecture" (mirrors GitHub `Pantheon-Security/notebooklm-mcp-secure`, 87 stars, "17 security hardenings", pushed Sept 2026 — VERIFIED via GitHub search API). Material difference: cookie/credential handling hardening, audit posture.
- **`notebooklm-api-client` v0.1.597** — "NotebookLM API via **Cloudflare Containers** — on-demand Python sandbox that sleeps".
- **`@arlinamid/notebooklm-mcp` v3.4.0** — "chat with citations, source..." (chat+citations lineage).
- **`notebooklm` (TS client) v0.1.1, `notebooklm-sdk` v0.3.4, `notebooklm-kit` v2.2.0** — TypeScript SDK/client libraries (not MCP servers).
- **`mcp-nlm` v0.1.14** — "on-demand stdio proxy for the latest NotebookLM MCP server" — auto-tracking wrapper.
- **`@dreamteamer/notebooklm` v0.4.2** — export/sync workspace as notebooks (NotebookLM-as-backend pattern).

### 3.5 Other notable GitHub projects (VERIFIED via GitHub search API, stars/push dates from API)

- **icebear0828/notebooklm-client** — 232★, pushed Oct 2026. "Standalone CLI & library... generate audio podcasts, analyze content" — TypeScript CLI+library, a lighter alternative to notebooklm-py.
- **khengyun/notebooklm-mcp** — 83★, pushed Jun 2026, "Professional Automation for Google NotebookLM".
- **paolodalprato/notebooklm-mcp-structured** — 41★, pushed Aug 2026, "structured prompts and **source fidelity controls**" — prompt-engineering-level differentiation.
- **moodRobotics/notebooklm-mcp-server** — 47★, universal installer/config guide.
- **jackc1111/antigravity-notebooklm-mcp** — 39★, and `duykhanhbv-bit/notebooklm-mcp-antigravity` 27★ — target the Antigravity/opencode IDE clients (client-support differentiation).
- **capitalparser/notebooklm-wiki-pipeline** — 95★, "Google Drive PDFs → Obsidian wiki notes via NotebookLM MCP" — pipeline use case.
- **alfredang/notebooklm-mcp** — 65★, "Full programmatic access to create notebooks, manage s[ources]".
- **joeseesun/qiaomu-anything-to-notebooklm** — 6,655★, pushed Oct 2026 — Claude **Skill** (not MCP) multi-source preprocessor (WeChat articles, web pages, YouTube...) feeding NotebookLM ingestion; material difference: it solves source *collection*, not notebook *control*.
- **PleasePrompto/notebooklm-skill** — 7,810★ — companion Claude-Code skill of the archived MCP project.
- **claude-world/notebooklm-skill** — 514★ — research → synthesis → content pipeline using NotebookLM for research.
- **Not NotebookLM-clients but often confused:** MODSetter/SurfSense (17,451★, self-hosted NotebookLM *alternative*), run-llama/notebookllama (1,986★, open-source alternative), souzatharsis/podcastfy (6,888★, podcast-generation alternative), Goekdeniz-Guelmez/Local-NotebookLM (1,052★, local alternative). These don't automate Google's product and should be excluded from a "NotebookLM automation" taxonomy.

### 3.6 patrickchugh/undocumented-notebooklm-api — status

`https://raw.githubusercontent.com/patrickchugh/undocumented-notebooklm-api/HEAD/README.md` returns **404 Not Found** (VERIFIED) and the user's repo list (terravision etc.) contains no notebooklm repo (VERIFIED via GitHub search API `user:patrickchugh`). The repo appears **deleted/renamed/private** as of Dec 2026. It was historically the canonical write-up of the batchexecute endpoint; surviving knowledge now lives in notebooklm-py's docs and blog posts. Marked VERIFIED-absent.

### 3.7 mgoldsborough/notebooklm — status

Direct fetch 404'd and the GitHub API rate-limited before returning metadata. **UNVERIFIED whether this repo exists in Dec 2026** — do not cite without re-checking.

---

## 4. Undocumented API Mechanics (`batchexecute`), Auth, Fragility

### 4.1 The batchexecute RPC

- NotebookLM's web app talks to Google via the internal **`batchexecute`** RPC endpoint — the same `.../batchexecute?rpcids=...` pattern used across Google web properties (Bard/Gemini web, Search internals). Requests are `f.req`-framed JSON arrays of RPC calls; responses are prefixed with junk lines (e.g. `)]}'`-style separators) requiring buffer surgery to parse. notebooklm-py confirms "the established Web (`batchexecute`) transport" is its default backend and refers to "Web build labels, or Web RPC IDs" as its fragility surface (VERIFIED: notebooklm-py README).
- **Authentication = Google session cookies.** Unofficial clients require the logged-in browser session cookies — the `__Secure-1PSID`, `__Secure-1PAPISID` (and related `__Secure-1PSIDTS`, SAPISID/HAPISID) family — harvested from a logged-in notebook.google.com session. The cookie names and requirement are long-standing ecosystem convention across Google web-app reverse engineering (NotebookLM, Gemini web); the exact cookie list per client is documented in each project's README (this session: cookie specifics VERIFIED only indirectly — PleasePrompto does interactive Chrome login instead of manual cookie export; notebooklm-py offers browser login + token profiles. The `__Secure-1PSID` cookie names: UNVERIFIED in this session, widely reported).
- Reverse-engineering write-ups: the canonical `patrickchugh/undocumented-notebooklm-api` write-up is now 404 (see 3.6); living documentation is now primarily the notebooklm-py repo docs (`docs/`, troubleshooting, android backend guide) plus historical blog posts. Fragility drivers visible in notebooklm-py's design: **web build labels, RPC IDs, cookie session validity, and Google rate limits** (VERIFIED: README).
- **The Android/gRPC backend is the fragility hedge:** mobile bearer auth avoids "browser-cookie session, Web build labels, or Web RPC IDs" entirely (VERIFIED: README). This is the most interesting technical development in the unofficial ecosystem in late 2026 — but the library itself warns the **master token is "a powerful full-account credential"** and recommends a dedicated account.

### 4.2 Evidence of Google breaking / limiting unofficial clients

- **PleasePrompto/notebooklm-mcp archived Sept 2026**, README explicitly warns "It may stop working when the upstream services change" (VERIFIED: README). Third-party coverage (nlmtools, Nov 28 2026) lists breakage/disclaimer language as the norm for cookie/internal-API clients (VERIFIED).
- notebooklm-py ships a **dedicated troubleshooting doc** and warns "APIs may break — Google can change internal endpoints anytime; Rate limits apply — Heavy usage may be throttled" (VERIFIED: README).
- The official API rate-limits page explicitly documents **429 RESOURCE_EXHAUSTED** with backoff for the *official* API (VERIFIED) — and r/notebooklm community threads describe the API preview itself as "completely unreliable" (SEARCH-SNIPPET: https://www.reddit.com/r/notebooklm — "Notebook is completely unreliable. early access preview, personal google accounts only...").
- I could NOT retrieve specific "stopped working"/"429" GitHub issues this session (issue search API returned empty under rate limiting) — the existence of concrete breakage incidents beyond the archived-project warning is **UNVERIFIED**. Recommended citation for fragility: the archived PleasePrompto warning + notebooklm-py disclaimers + Google's Sept 14 2026 enterprise schema tightening (VERIFIED: google-cloud-radar).
- Structured signal: Google renaming endpoints/domains (Nov 6, 2026 URL breaking change for the enterprise web app: "go/ added; lm removed starting Nov 16, 2026" — VERIFIED via release-notes fetch) shows the churn rate that unofficial clients face.

---

## 5. Google ToS Considerations for Automating NotebookLM

- **Personal Google Account automation against the web app / batchexecute endpoint:** uses undocumented interfaces, not a granted API. Under Google's Terms of Service, users agree not to access services via "automated means" outside official interfaces; the specific ToS clauses were not opened this session (**UNVERIFIED — general principle, cite https://policies.google.com/terms and https://www.google.com/accounts/tos after opening**). Practical risk levels observed in the ecosystem: warnings in every unofficial README ("use at your own risk", "not affiliated with Google"), recommendation to use **dedicated accounts** (notebooklm-py for the Android master token), and the realistic worst case of **session invalidation / account flagging** rather than published enforcement cases. No verified case of Google banning an account purely for NotebookLM automation was found (**UNVERIFIED / none found**).
- **Google may also break unofficial clients deliberately or incidentally** at any time (see 4.2); the July 2026 rename and Nov 2026 URL changes are concrete churn examples (VERIFIED).
- **The official consumer API is the compliant path** for personal accounts: OAuth-scoped, documented rate limits, free during preview (VERIFIED: developers.google.com/notebook). Workspace users currently have NO official consumer-API path (403), only the licensed enterprise edition (VERIFIED).
- Data-privacy angle for ToS/enterprise context: Google positions Gemini Notebook for business with VPC-SC, CMEK, IAM (VERIFIED: support plans page + release notes) — automating via cookie-scraping on personal accounts forfeits all of that.

---

## 6. MCP Standard Notes (for accurate citation)

- **Current spec version:** **2025-06-18** is the latest versioned specification whose full docs are live (VERIFIED: https://modelcontextprotocol.io/specification/2025-06-18/basic/index — JSON-RPC 2.0 base protocol, lifecycle, authorization framework, schema at github.com/modelcontextprotocol/specification/blob/main/schema/2025-06-18/schema.ts). Newer dated protocol-version strings circulate in the wild (Google's own MCP docs used protocol version **"2026-07-28"** in request `_meta` — VERIFIED from the Gemini Notebook MCP page's curl example), indicating a newer spec revision exists or is in draft; treat "2025-06-18" as the last fully published spec and mention newer protocol-version strings cautiously. (UNVERIFIED whether a 2026-07-28 spec page is published.)
- **Transports:** **stdio** (local subprocess; credentials from environment; SHOULD NOT use the HTTP authorization framework) and **Streamable HTTP** (HTTP-based, SHOULD conform to the authorization framework; JSON-RPC 2.0 over POST). WebSocket transport was removed from newer spec versions (it existed pre-2025-06-18) — cite stdio + Streamable HTTP as the two current transports (VERIFIED: spec index + Gemini Notebook MCP page).
- **Tools in the spec:** a Tool definition has **`name`, `description`, and `inputSchema`** (a JSON Schema object; the schema source of truth is the TypeScript schema). Tools are one of three server features (resources, prompts, tools); tool listing via `tools/list`, invocation via `tools/call`. (VERIFIED: https://modelcontextprotocol.io/specification/2025-06-18/basic/index for protocol structure; tool field names confirmed by the Gemini Notebook MCP docs' 7-tool listing with per-tool arguments and by ecosystem package descriptions. For a formal report, quote the schema directly: https://github.com/modelcontextprotocol/specification/blob/main/schema/2025-06-18/schema.ts.)
- MCP emerged Nov 2024 (Anthropic), donated to a Linux Foundation-hosted neutral home (collaborators incl. Anthropic, Microsoft, Google adopted MCP April 2025; 2,900+ contributors by Nov 2025 per third-party write-up — SEARCH-SNIPPET: https://www.kortex-notebooklm.com/blog/notebooklm-mcp).

---

## 7. Source List

**Official (all VERIFIED unless noted):**
1. Gemini Notebook API docs — https://developers.google.com/notebook/docs
2. API rate limits & quotas — https://developers.google.com/notebook/docs/rate-limits
3. Official MCP server docs — https://developers.google.com/notebook/docs/mcp
4. API roadmap — https://developers.google.com/notebook/docs/roadmap
5. Rename announcement (blog.google, Jul 16 2026) — https://blog.google/innovation-and-ai/products/gemini-notebook/notebooklm-gemini-notebook
6. Workspace updates rename post — https://workspaceupdates.googleblog.com/2026/07/notebooklm-now-gemini-notebook.html
7. Enterprise notebooks API — https://docs.cloud.google.com/gemini/enterprise/notebooklm-enterprise/docs/api-notebooks
8. Enterprise sources API — https://docs.cloud.google.com/gemini/enterprise/notebooklm-enterprise/docs/api-notebooks-sources
9. Enterprise audio overview API — https://docs.cloud.google.com/gemini/enterprise/notebooklm-enterprise/docs/api-audio-overview
10. Gemini Enterprise release notes — https://docs.cloud.google.com/gemini/enterprise/docs/release-notes
11. Plans & limits help page — https://support.google.com/gemininotebook/answer/16213268
12. Gemini Notebook home — https://notebook.google.com · plans — https://notebook.google/plans

**Ecosystem (VERIFIED via registry/API unless noted):**
13. notebooklm-py repo — https://github.com/teng-lin/notebooklm-py · PyPI — https://pypi.org/project/notebooklm-py/ · PyPI shim — https://pypi.org/project/notebooklm/
14. PleasePrompto/notebooklm-mcp (archived) — https://github.com/PleasePrompto/notebooklm-mcp · npm — https://www.npmjs.com/package/notebooklm-mcp
15. npm registry search results (notebooklm-mcp, @roomi-fields, @pan-sec, @m4ykeldev, @arlinamid, n8n-nodes-gemini-notebook, notebooklm-sdk, notebooklm-kit, mcp-nlm, notebooklm-api-client) — https://www.npmjs.com/search?q=notebooklm
16. GitHub repos verified via search API: icebear0828/notebooklm-client, khengyun/notebooklm-mcp, paolodalprato/notebooklm-mcp-structured, moodRobotics/notebooklm-mcp-server, Pantheon-Security/notebooklm-mcp-secure, capitalparser/notebooklm-wiki-pipeline, alfredang/notebooklm-mcp, joeseesun/qiaomu-anything-to-notebooklm, PleasePrompto/notebooklm-skill, claude-world/notebooklm-skill, jackc1111/antigravity-notebooklm-mcp, duykhanhbv-bit/notebooklm-mcp-antigravity, zstmfhy/zlibrary-to-notebooklm, MODSetter/SurfSense, run-llama/notebookllama, souzatharsis/podcastfy, Goekdeniz-Guelmez/Local-NotebookLM (all at https://github.com/<owner>/<repo>)
17. patrickchugh repo 404 check — https://raw.githubusercontent.com/patrickchugh/undocumented-notebooklm-api/HEAD/README.md

**Analysis / third-party:**
18. nlmtools API analysis (Nov 28 2026, very detailed, matched official docs on every cross-checked point) — https://www.nlmtools.com/blog/notebooklm-api
19. Enterprise v1alpha schema change (Sept 14 2026) — https://google-cloud-radar.com/changes/2026-09-14-discoveryengine
20. Forum thread re enterprise API & Reports (Dec 2025) — https://discuss.ai.google.dev/t/is-there-notebooklm-api-endpoint-support-for-the-reports-feature/113217
21. Kortex ecosystem write-ups (SEARCH-SNIPPET) — https://www.kortex-notebooklm.com/blog/gemini-notebook-api · /blog/notebooklm-mcp · /blog/gemini-notebook-usage-limits
22. fast.io limits guide (SEARCH-SNIPPET) — https://fast.io/resources/notebooklm-limits
23. Reddit r/notebooklm threads (SEARCH-SNIPPET) — https://www.reddit.com/r/notebooklm/comments/1os69gj/what_happened_to_the_api_access · /comments/1scada8/...
24. Wikipedia Gemini Notebook (SEARCH-SNIPPET) — https://en.wikipedia.org/wiki/Gemini_Notebook
25. MCP spec 2025-06-18 — https://modelcontextprotocol.io/specification/2025-06-18/basic/index · schema — https://github.com/modelcontextprotocol/specification/blob/main/schema/2025-06-18/schema.ts

---

## 8. Open Items / What Could Not Be Verified in This Pass

1. Stars/push-dates for the three baseline repos (jacob-bd, CharlieCardenasToledo, Rafaspaziani) — GitHub API rate-limited; re-run with authentication or `raw.githubusercontent.com` README fetches.
2. `mgoldsborough/notebooklm` existence.
3. Enterprise pricing "$9/license/month, min 15 licenses" — one third-party source only.
4. Free-tier daily generation numbers (50 chats/day, 3 audio overviews/day) — consistent third-party reports, absent from the official page opened.
5. A published MCP spec revision matching the "2026-07-28" protocol-version string Google's docs use.
6. The enterprise "Retrieve"/chat API release-note entry (release notes truncated before that section in both fetches).
7. Specific GitHub "stopped working/429" issues on unofficial clients (issue search returned empty under rate limiting).
8. Google ToS clause text (policies.google.com not opened this session).

---

## Связанные материалы

- [Память, second brain и графы знаний](./research-hub-memory-systems.md)
- [Research Knowledge Map — тематическая карта исследований](./research-knowledge-map.md)

[← Все материалы](./README.md)
