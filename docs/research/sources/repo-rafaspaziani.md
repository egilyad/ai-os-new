# Code-Forensics Dossier: Rafaspaziani/notebooklm-mcp

**Investigation date:** 2026-12-09
**Investigator method:** raw.githubusercontent.com file fetches (HEAD alias), github.com HTML pages via WebFetch. GitHub REST API was rate-limited (HTTP 403 on api.github.com) for the entire session; raw fetches returned HTTP 200.

**Verdict labels used below:**

- **VERIFIED** = read directly in fetched source code / raw files
- **README CLAIM** = stated in README, not confirmed in code in this session
- **UNVERIFIED** = could not confirm

---

## 1. Overview / Metadata

| Field                    | Value                                                                                                                                                                                                                                 | Status                                                                                                                    |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Repo                     | `https://github.com/Rafaspaziani/notebooklm-mcp`                                                                                                                                                                                      | VERIFIED (fetched)                                                                                                        |
| **Nature**               | **A FORK of `jacob-bd/gemini-notebook-mcp-cli`** — README title is "Gemini Notebook (formerly Google NotebookLM) CLI & MCP Server"; README badges/links all point to `jacob-bd/gemini-notebook-mcp-cli` and PyPI `notebooklm-mcp-cli` | VERIFIED (README raw + repo page)                                                                                         |
| Description (fork page)  | "Programmatic access to Gemini Notebook - via CLI, MCP server, and AI agent skills"                                                                                                                                                   | VERIFIED (repo page)                                                                                                      |
| Stars / forks / watchers | 0 / 0 / 0                                                                                                                                                                                                                             | VERIFIED (repo page)                                                                                                      |
| Default branch           | `main`                                                                                                                                                                                                                                | VERIFIED (repo page)                                                                                                      |
| Commits on main          | 756                                                                                                                                                                                                                                   | VERIFIED (repo page)                                                                                                      |
| Last commit              | 2026-08-13 — "release: v0.9.11 Firefox auth and MCP fixes" (4d97016)                                                                                                                                                                  | VERIFIED (commits page)                                                                                                   |
| Recent commit authors    | jacob-bd, insane66613, LucasMazei, sanjarcode, cursoragent. **No commits authored by Rafaspaziani in the visible history** — the fork appears to be a passive, up-to-date mirror of upstream                                          | VERIFIED (commits page, top 10)                                                                                           |
| License                  | MIT (`LICENSE`, 1072 bytes)                                                                                                                                                                                                           | VERIFIED (file fetched)                                                                                                   |
| Language                 | Python (requires-python >=3.11)                                                                                                                                                                                                       | VERIFIED (pyproject.toml)                                                                                                 |
| PyPI package             | `notebooklm-mcp-cli` (upstream's package; the fork publishes nothing itself)                                                                                                                                                          | VERIFIED (pyproject.toml `name = "notebooklm-mcp-cli"`)                                                                   |
| Version                  | 0.9.11                                                                                                                                                                                                                                | VERIFIED (pyproject.toml, `src/notebooklm_tools/__init__.py` `__version__ = "0.9.11"`, CHANGELOG `[0.9.11] - 2026-08-12`) |
| Releases on the fork     | None of its own (README links to upstream's releases for the Claude Desktop `.mcpb` extension)                                                                                                                                        | VERIFIED (repo page)                                                                                                      |

Key insight: **there is no independent "notebooklm-mcp by Rafaspaziani" project here.** It is a zero-star fork mirroring the very active upstream `jacob-bd/gemini-notebook-mcp-cli` (756 commits, releases v0.9.6→v0.9.11 within days of each other in Aug 2026). Any technical assessment below is an assessment of the upstream codebase at fork-point v0.9.11.

---

## 2. Architecture & Source Organization

### 2.1 File tree (VERIFIED via directory pages + raw fetches)

```
/  (root)
├── .github/workflows/          # CI (README credits mention CI actions pinned to SHAs)
├── desktop-extension/          # Claude Desktop .mcpb one-click extension
├── docs/                       # GETTING_STARTED.md, CLI_GUIDE.md, MCP_GUIDE.md,
│                               # AUTHENTICATION.md, REMOTE_MCP.md, API_REFERENCE.md, media/
├── scripts/
├── src/notebooklm_tools/
│   ├── __init__.py             # __version__ = "0.9.11"; exports NotebookLMClient
│   ├── core/                   # API client layer (HTTP/RPC)
│   │   ├── base.py             # BaseClient: batchexecute protocol, RPC IDs, cookies, CSRF
│   │   ├── client.py           # NotebookLMClient = 10 mixins composed
│   │   ├── auth.py             # AuthTokens, AuthManager, profiles, cache paths
│   │   ├── cdp_transport.py    # Experimental browser-backed RPC transport
│   │   ├── conversation.py    # query + streaming response parsing + citations
│   │   ├── sources.py          # add URL/text/Drive/file (resumable upload)
│   │   ├── studio.py           # audio/video/report/flashcards/quiz/infographic/slides/mindmap
│   │   ├── download.py         # artifact downloads (audio/video/... async)
│   │   ├── notebooks.py, notes.py, labels.py, research.py, sharing.py,
│   │   │                        exports.py, alias.py, constants.py, cookie_rotation.py,
│   │   │                        data_types.py, errors.py, exceptions.py, models.py,
│   │   │                        retry.py, utils.py
│   ├── services/               # orchestration layer between tools and core
│   │   ├── auth.py             # AuthHealthChecker (multi-probe), credentials_are_usable
│   │   ├── auth_replay.py      # AuthReplayProbe diagnostics (nlm doctor auth-replay)
│   │   ├── batch.py, chat.py, chats.py, cross_notebook.py, downloads.py, errors.py,
│   │   │                        exports.py, labels.py, notebooks.py, notes.py, pipeline.py,
│   │   │                        research.py, sharing.py, smart_select.py, sources.py,
│   │   │                        studio.py, _compat.py
│   ├── mcp/
│   │   ├── server.py           # FastMCP app + main() CLI (transport flags)
│   │   ├── tool_groups.py      # opt-in selective tool exposure via env vars
│   │   └── tools/              # 20 modules; each tool fn decorated with @logged_tool()
│   │       ├── _utils.py       # registry, get_client(), coerce_list, ESSENTIAL_COOKIES
│   │       ├── auth.py batch.py chat.py chats.py cross_notebook.py downloads.py
│   │       ├── exports.py labels.py notebooks.py notes.py pipeline.py research.py
│   │       ├── server.py sharing.py smart_select.py sources.py studio.py
│   │       └── studio_advanced.py
│   ├── cli/
│   │   ├── main.py, ai_docs.py, formatters.py, utils.py
│   │   └── commands/          # 23 modules: notebook, source, studio, download, chat,
│   │                            # chats, research, batch, cross, pipeline, tag, label,
│   │                            # note, share, export, setup, skill, doctor, repl,
│   │                            # config, alias, verbs
│   ├── utils/
│   │   ├── browser.py          # cookie-file parsing (JSON/Netscape/cURL/header)
│   │   ├── cdp.py              # 67 KB Chrome DevTools Protocol module
│   │   ├── config.py           # ~/.notebooklm-mcp-cli storage, base URL resolution
│   │   └── io_encoding.py
│   └── data/                   # (dir exists per tree page; __init__.py 404s — likely files added)
├── tests/                      # conftest.py + 31 test_*.py at root; subdirs cli/, core/, manual/, services/
├── pyproject.toml  uv.lock  CHANGELOG.md (148 KB)  CLAUDE.md  AGENTS.md  GEMINI.md
├── CONTRIBUTING.md  README.md  LICENSE  .gitignore
```

### 2.2 Layering (VERIFIED)

Three clean layers:

1. `core/` — `BaseClient` implements the raw RPC protocol; domain mixins (`NotebookMixin`, `SourceMixin`, `StudioMixin`, `ConversationMixin`, `ResearchMixin`, `SharingMixin`, `NotesMixin`, `LabelsMixin`, `ExportMixin`, `DownloadMixin`) compose into `NotebookLMClient` (`core/client.py`).
2. `services/` — wraps core with validation, auth health checks, wait/poll logic; raises `ServiceError` with `user_message`/`hint`.
3. `mcp/tools/` — thin FastMCP tool functions calling services, returning `ResultDict` (`{"status": "success"|"error", ...}`). CLI (`cli/commands/`) is a parallel consumer of the same services.

### 2.3 Packaging & entry points (VERIFIED — pyproject.toml)

```toml
[build-system]
requires = ["hatchling"]
[project]
name = "notebooklm-mcp-cli"
version = "0.9.11"
requires-python = ">=3.11"
dependencies = [
    "httpx[socks]>=0.27.0,<1.0", "pydantic>=2.0.0,<3.0", "typer>=0.9.0,<1.0",
    "rich>=13.0.0,<15.0", "websocket-client>=1.6.0,<2.0",  # CDP login
    "platformdirs>=4.0.0,<5.0", "fastmcp>=2.0.0,<4.0", "pyyaml>=6.0,<7.0",
]
[project.scripts]
nlm = "notebooklm_tools.cli.main:cli_main"
notebooklm-mcp = "notebooklm_tools.mcp.server:main"
```

- Build backend hatchling, wheel packages `src/notebooklm_tools`. Install: `uv tool install notebooklm-mcp-cli` / pip / pipx / `uvx --from notebooklm-mcp-cli`.
- Dev deps: pytest, pytest-asyncio, ruff, mypy (strict=true configured but clearly aspirational given "vibe coding" disclaimer).
- Notably **no Playwright/Selenium dependency** — browser automation is hand-rolled CDP over `websocket-client` (see §5).

---

## 3. MCP Server & Tools Inventory

### 3.1 SDK & transports (VERIFIED — mcp/server.py)

- SDK: **FastMCP** (`from fastmcp import FastMCP`), version pin `>=2.0.0,<4.0`. Server name `gemini-notebook-mcp`.
- `mcp = FastMCP(name="gemini-notebook-mcp", instructions=...)` with rich agent-oriented instructions (auth guidance, confirm-param policy, studio polling pattern).
- Custom health route: `@mcp.custom_route("/health", methods=["GET"])` returns version/status.
- Registration: tools are collected in `_tool_registry` by `@logged_tool()` (debug logging of request/response, sensitive-cookie redaction) and attached via `register_all_tools(mcp)` → `mcp.tool()(wrapper)`. Schemas are derived by FastMCP from Python type hints (sync and async functions both supported).
- `tool_groups.py` provides opt-in selective tool exposure via environment variables (README "Selective tool exposure").
- Transports (VERIFIED, `main()`): `--transport stdio` (default; stdout is wrapped to redirect stray prints to stderr to protect the JSON-RPC stream), `http` (streamable-http, default host 127.0.0.1:8000, path /mcp, `stateless_http=True` default to dodge MCP python-sdk#2416 double-response crash), `sse` (legacy). Env vars: `NOTEBOOKLM_MCP_TRANSPORT/HOST/PORT/PATH/STATELESS/DEBUG`, `NOTEBOOKLM_QUERY_TIMEOUT` (120.0 default), `NOTEBOOKLM_RATE_LIMIT_MAX_RETRIES` (3).
- Security guard (VERIFIED): refuses to bind non-loopback without `NOTEBOOKLM_ALLOW_EXTERNAL_BIND=1` — "There is no built-in authentication — binding externally exposes your Google cookies to anyone on the network."
- Windows: stdio UTF-8 configuration (`configure_stdio_utf8_on_windows`); `show_banner=False` to avoid Rich output corrupting JSON-RPC.

### 3.2 Complete tool list — 43 tools (VERIFIED — `mcp/tools/__init__.py` `__all__`)

Group counts from source comments: Downloads 2, Auth 2, Notebooks 6, Sources 7, Sharing 4, Research 3, Studio 4, Chat 7, Exports 1, Notes 1, Labels 1, Server 1, Batch 1, Cross-notebook 1, Pipeline 1, Tag 1 = **43** (matches README "43 tools" — VERIFIED).

| #   | Tool                     | Key params (VERIFIED signatures)                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Verified?                               |
| --- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| 1   | `download_artifact`      | `notebook_id, artifact_type, output_path, artifact_id?, output_format='json', slide_deck_format='pdf', wait=False, wait_timeout=180, poll_interval=5` — audio(MP4/MP3), video(MP4), report(MD), mind_map(JSON), slide_deck(PDF/PPTX), infographic(PNG), data_table(CSV), quiz/flashcards(json\|markdown\|html)                                                                                                                                                                                          | VERIFIED                                |
| 2   | `download_all_artifacts` | bulk download every completed artifact per notebook                                                                                                                                                                                                                                                                                                                                                                                                                                                     | VERIFIED (name)                         |
| 3   | `refresh_auth`           | no params; reload tokens from disk + live validation; explains NOTEBOOKLM_COOKIES env override; refuses false "success" if tokens dead                                                                                                                                                                                                                                                                                                                                                                  | VERIFIED                                |
| 4   | `save_auth_tokens`       | `cookies, csrf_token='', session_id='', request_body='', request_url=''` — fallback paste-Cookie-header method; docstring says "try `nlm login` first"                                                                                                                                                                                                                                                                                                                                                  | VERIFIED                                |
| 5   | `notebook_list`          | `max_results=100`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | VERIFIED                                |
| 6   | `notebook_get`           | `notebook_id` → notebook + sources                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | VERIFIED                                |
| 7   | `notebook_describe`      | `notebook_id` → AI summary + suggested topics                                                                                                                                                                                                                                                                                                                                                                                                                                                           | VERIFIED                                |
| 8   | `notebook_create`        | `title=''`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | VERIFIED                                |
| 9   | `notebook_rename`        | `notebook_id, new_title`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | VERIFIED                                |
| 10  | `notebook_delete`        | `notebook_id, confirm=False` (IRREVERSIBLE gate)                                                                                                                                                                                                                                                                                                                                                                                                                                                        | VERIFIED                                |
| 11  | `source_add`             | `notebook_id, source_type=url\|text\|drive\|file, url?, urls? (bulk), text?, title?, file_path?, document_id?, doc_type='doc', wait=False, wait_timeout=120` — 43 official file extensions; YouTube via URL                                                                                                                                                                                                                                                                                             | VERIFIED                                |
| 12  | `source_list_drive`      | `notebook_id, skip_freshness=False` (types + Drive freshness)                                                                                                                                                                                                                                                                                                                                                                                                                                           | VERIFIED                                |
| 13  | `source_sync_drive`      | `source_ids, confirm=False`                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | VERIFIED                                |
| 14  | `source_delete`          | `notebook_id, source_id, confirm=False`                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | VERIFIED                                |
| 15  | `source_describe`        | `source_id` (AI guide)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | VERIFIED                                |
| 16  | `source_get_content`     | full text of a source                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | VERIFIED (name; upstream PR #81 credit) |
| 17  | `source_rename`          | `notebook_id, source_id, new_title`                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | VERIFIED                                |
| 18  | `notebook_share_status`  | `notebook_id`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | VERIFIED                                |
| 19  | `notebook_share_public`  | `notebook_id, is_public=True`                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | VERIFIED                                |
| 20  | `notebook_share_invite`  | `notebook_id, email, role='viewer'` (viewer/editor)                                                                                                                                                                                                                                                                                                                                                                                                                                                     | VERIFIED                                |
| 21  | `notebook_share_batch`   | `notebook_id, ...`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | VERIFIED (name)                         |
| 22  | `research_start`         | `query, source='web'\|'drive', mode='fast'\|'deep', notebook_id?, title?` — fast ~30s/~10 sources, deep ~5min/~40 sources web only                                                                                                                                                                                                                                                                                                                                                                      | VERIFIED                                |
| 23  | `research_status`        | poll research job                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | VERIFIED (name)                         |
| 24  | `research_import`        | import found sources into notebook                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | VERIFIED (name)                         |
| 25  | `studio_create`          | `notebook_id, artifact_type, source_ids?, confirm=False` + per-type: audio_format(deep_dive\|brief\|critique\|debate), audio_length, video_format(explainer\|brief\|cinematic\|short), visual_style(classic\|whiteboard\|kawaii\|anime\|watercolor\|retro_print\|heritage\|paper_craft\|custom), orientation, detail_level, infographic_style, slide_format/length, report_format(Briefing Doc\|Study Guide\|Blog Post\|custom), question_count, difficulty, language, focus_prompt, title, description | VERIFIED                                |
| 26  | `studio_status`          | `notebook_id` poll all studio content                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | VERIFIED                                |
| 27  | `studio_delete`          | delete artifact                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | VERIFIED (name)                         |
| 28  | `studio_revise`          | per-slide revision instructions (slide decks)                                                                                                                                                                                                                                                                                                                                                                                                                                                           | VERIFIED (name + RPC KmcKPe)            |
| 29  | `notebook_query`         | async; `notebook_id, query, source_ids?, conversation_id?, timeout?` → answer, conversation_id, sources_used, citations, references (with cited_text), turn_number, is_follow_up                                                                                                                                                                                                                                                                                                                        | VERIFIED                                |
| 30  | `notebook_query_start`   | async start for 50+ source notebooks → query_id                                                                                                                                                                                                                                                                                                                                                                                                                                                         | VERIFIED                                |
| 31  | `notebook_query_status`  | `query_id` poll                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | VERIFIED                                |
| 32  | `chat_configure`         | `notebook_id, goal=default\|learning_guide\|custom, custom_prompt?, response_length=default\|longer\|shorter`                                                                                                                                                                                                                                                                                                                                                                                           | VERIFIED                                |
| 33  | `chat_list`              | `notebook_id, limit=20`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | VERIFIED                                |
| 34  | `chat_get`               | `notebook_id, conversation_id` full transcript                                                                                                                                                                                                                                                                                                                                                                                                                                                          | VERIFIED                                |
| 35  | `chat_export`            | `notebook_id, conversation_id, format='md'` (md/json)                                                                                                                                                                                                                                                                                                                                                                                                                                                   | VERIFIED                                |
| 36  | `export_artifact`        | `notebook_id, artifact_id, export_type` (data tables→Sheets, reports→Docs)                                                                                                                                                                                                                                                                                                                                                                                                                              | VERIFIED                                |
| 37  | `note`                   | `notebook_id, action=create\|list\|update\|delete, note_id?, content?, title?, confirm?`                                                                                                                                                                                                                                                                                                                                                                                                                | VERIFIED                                |
| 38  | `label`                  | `notebook_id, action=auto\|list\|reorganize\|create\|rename\|set_emoji\|move_source\|delete, ...`                                                                                                                                                                                                                                                                                                                                                                                                       | VERIFIED                                |
| 39  | `server_info`            | version, PyPI latest-version check (calls pypi.org/pypi/notebooklm-mcp-cli/json), auth_status via AuthHealthChecker                                                                                                                                                                                                                                                                                                                                                                                     | VERIFIED                                |
| 40  | `batch`                  | `action=query\|add_source\|create\|delete\|studio, notebook_ids?, query?, source_url?, titles?, artifact_type?, confirm?` — multi-notebook ops                                                                                                                                                                                                                                                                                                                                                          | VERIFIED                                |
| 41  | `cross_notebook_query`   | `query, notebook_names? (comma-sep), tags?, all=False` → aggregated answers with per-notebook citations                                                                                                                                                                                                                                                                                                                                                                                                 | VERIFIED                                |
| 42  | `pipeline`               | `action=run\|list, notebook_id?, pipeline_name?` (e.g. "ingest-and-podcast")                                                                                                                                                                                                                                                                                                                                                                                                                            | VERIFIED                                |
| 43  | `tag`                    | `action=add\|remove\|list\|select` — smart-select sources by tag                                                                                                                                                                                                                                                                                                                                                                                                                                        | VERIFIED                                |

All tools return `ResultDict` JSON (FastMCP serializes the dict; there is no formal output schema, just dicts with `status`). Input schemas are auto-generated from type hints. `coerce_list()` (VERIFIED in `_utils.py`) normalizes list params that MCP clients serialize as JSON strings or comma-separated strings.

---

## 4. Authentication Model (Google account handling)

**No OAuth. Pure session-cookie replay of a real browser login.** (VERIFIED)

### 4.1 Login flow (`nlm login`) — VERIFIED (`utils/cdp.py`, header docstring)

```python
"""Chrome DevTools Protocol (CDP) utilities for cookie extraction.
Usage:
    1. Chrome is launched with --remote-debugging-port
    2. We connect via WebSocket and use Network.getCookies
    3. No keychain access required!
"""
```

- The tool launches the user's real browser (Chromium family: Chrome, Arc, Brave, Edge, Chromium, Vivaldi, Opera; **v0.9.11 adds Firefox fallback** when Chromium/CDP unavailable) with `--remote-debugging-port=<port>` (port search starts at 9222) and a dedicated per-profile `--user-data-dir`.
- User logs into Google manually; the tool polls the tab URL via CDP `Runtime.evaluate` (`window.location.href`) until the hostname is a NotebookLM host (and not `accounts.google.com`).
- Cookies extracted via CDP **`Network.getAllCookies`** over WebSocket (`websocket-client`, with proxy disabled for localhost — upstream issue #119).
- CSRF token from page HTML regex `"SNlM0e":"([^"]+)"`; session ID via `"FdrFJe":"(\d+)"` (fallback `f.sid`); build label via `"cfb2h":"([^"]+)"`; account email via `"oPEP7c"` / `data-email` (VERIFIED `utils/cdp.py`).

### 4.2 Alternative auth paths (VERIFIED)

- `nlm login --manual --file cookies.txt`: parses JSON / Netscape cookie.txt / cURL command / raw Cookie header (`utils/browser.py`, all four parsers read).
- `NOTEBOOKLM_COOKIES` env var — overrides all disk auth (called out in `refresh_auth`).
- External CDP provider: `nlm login --provider openclaw --cdp-url http://127.0.0.1:18800` (README; CDP URL normalization code VERIFIED in `cdp.py`).
- MCP fallback tool `save_auth_tokens(cookies="...")` for pasting a Cookie header.

### 4.3 Credential storage on disk (VERIFIED)

- Storage root: **`~/.notebooklm-mcp-cli/`** created with mode `0o700` (`utils/config.py`: `STORAGE_DIR_NAME = ".notebooklm-mcp-cli"`, `safe_mkdir(storage_dir, mode=0o700)`; legacy `~/.notebooklm-mcp/` migration noted).
- Multi-profile: `~/.notebooklm-mcp-cli/profiles/<name>/cookies.json` + metadata file; legacy single `~/.notebooklm-mcp-cli/auth.json` mirrored for the default profile so CLI and MCP share credentials. Per-account isolated Chrome profile dirs.
- `AuthTokens.is_expired(max_age_hours=168)` — 1-week freshness heuristic (VERIFIED `core/auth.py`).
- TOCTOU-safe credential storage and cookie redaction from debug logs (README credit for PRs #205–207 — README CLAIM; redaction plumbing `_sanitize_params` VERIFIED in `_utils.py`).

### 4.4 Session lifecycle / refresh (VERIFIED)

- `AuthHealthChecker` (`services/auth.py`): multi-probe strategy (homepage fetch + API call fallback), 30-second TTL cache, mtime-based bypass when auth files change; verdicts "fresh/semi-stale/stale" (upstream PR #219 fixed false "stale" reports).
- CSRF auto-refresh on request failure inside `_call_rpc()` retry logic; cookie rotation module exists (`core/cookie_rotation.py`).
- Headless re-auth: if the saved browser profile still has a Google login, the server can launch headless Chrome (`--headless=new`) and re-extract cookies automatically (VERIFIED `cdp.py` `launch_chrome_process`, `auth_replay.py` headless probes).
- `nlm doctor auth-replay` runs 4 probes: saved-httpx replay, rotated-cookies replay, in-page CDP RPC (`cdp_in_page`), direct list-notebooks RPC — classifies browser-bound auth-replay failures (VERIFIED `services/auth_replay.py`).
- Essential cookies list (VERIFIED `_utils.py`): `SID, HSID, SSID, APISID, SAPISID, __Secure-1PSID, __Secure-3PSID, __Secure-1PAPISID, __Secure-3PAPISID, OSID, __Secure-OSID, __Secure-1PSIDTS, __Secure-3PSIDTS, SIDCC, __Secure-1PSIDCC, __Secure-3PSIDCC`. Cookies are duplicated to both `.google.com` and `.googleusercontent.com` domains for download redirects (VERIFIED `core/base.py _get_httpx_cookies`).
- README lifecycle table (README CLAIM, plausible given code): cookies ~2–4 weeks, CSRF auto-refresh, session ID per MCP start.

### 4.5 Rebranding note (VERIFIED)

Google's product is now "Gemini Notebook" at `notebook.google.com`; `_is_notebooklm_url` accepts `notebooklm.google.com`, `notebook.google.com`, `notebooklm.cloud.google.com`, `notebook.cloud.google.com`. `NOTEBOOKLM_BASE_URL` env var supports enterprise hosts (upstream PR #114).

---

## 5. Automation Mechanism: Direct Internal API, NOT browser scraping

**For all data operations the client speaks Google's internal `batchexecute` RPC protocol directly over `httpx`.** The browser is used only to log in / extract cookies / (optionally, experimentally) to relay RPCs. No Playwright, Puppeteer, or Selenium anywhere (VERIFIED: no such dependency in pyproject.toml; imports are httpx + websocket-client only).

### 5.1 Endpoints (VERIFIED — `core/base.py`)

```python
BASE_URL = "https://notebooklm.google.com"
BATCHEXECUTE_URL = f"{BASE_URL}/_/LabsTailwindUi/data/batchexecute"
UPLOAD_URL = "https://notebooklm.google.com/upload/_/"
_BL_FALLBACK = "boq_labs-tailwind-frontend_20260108.06_p0"

# Query endpoint (different from batchexecute - streaming gRPC-style)
QUERY_ENDPOINT = "/_/LabsTailwindUi/data/google.internal.labs.tailwind.orchestration.v1.LabsTailwindOrchestrationService/GenerateFreeFormStreamed"
```

Request format (VERIFIED `_build_request_body` / `_build_url`): POST form body `f.req=` URL-encoded JSON `[[[rpc_id, params_json, null, "generic"]]]` plus `at=` CSRF token; URL params `rpcids`, `source-path`, `bl` (build label), `hl`, `rt=c`, `f.sid`. Headers mimic Chrome (`X-Same-Domain: 1`, `X-Goog-Csrf-Token`, generic Chrome UA — Client Hints headers deliberately omitted to be platform-neutral).

Response format (VERIFIED `_parse_response`): `)]}'` anti-XSSI prefix, then `<byte_count>` lines alternating with JSON chunk arrays.

### 5.2 Internal RPC IDs (VERIFIED — `core/base.py` "Known RPC IDs")

| Operation                       | RPC ID              | Operation                              | RPC ID   |
| ------------------------------- | ------------------- | -------------------------------------- | -------- |
| List notebooks                  | `wXbhsf`            | Get notebook                           | `rLM1Ne` |
| Create notebook                 | `CCqFvf`            | Rename notebook                        | `s0tc2d` |
| Delete notebook                 | `WWINqb`            | Add source (legacy)                    | `izAoDd` |
| Add URL source (v2 rollout)     | `ozz5Z`             | Register file upload                   | `o4cbdc` |
| Get source                      | `hizoJc`            | Check Drive freshness                  | `yR9Yof` |
| Sync Drive source               | `FLmJqe`            | Delete source                          | `tGMBJ`  |
| Rename source                   | `b7Wfje`            | Get conversations                      | `hPTbtc` |
| Get conversation turns          | `khqZz`             | Delete chat history                    | `J7Gthc` |
| Preferences / Settings          | `hT54vc` / `ZwVcOc` | Get notebook summary                   | `VfAZjd` |
| Get source guide                | `tr032e`            | Start Fast Research                    | `Ljjv0c` |
| Start Deep Research             | `QA9ei`             | Poll research                          | `e3bVqc` |
| Import research                 | `LBwxtb`            | Create Audio/Video Overview            | `R7cb6c` |
| Poll studio status              | `gArtLc`            | Delete studio artifact                 | `V5N4be` |
| Rename artifact                 | `rc3d8d`            | Get interactive HTML (quiz/flashcards) | `v9rmvd` |
| Revise slide deck               | `KmcKPe`            | Generate mind map                      | `yyryJe` |
| Save mind map / Create note     | `CYK0Xb`            | List mind maps / notes                 | `cFji9`  |
| Delete mind map / note          | `AH0mwd`            | Update note                            | `cYAfTb` |
| Label manage (auto/create/list) | `agX4Bc`            | Label mutate (rename/emoji/move)       | `le8sX`  |
| Label delete                    | `GyzE7e`            | Share notebook                         | `QDyure` |
| Get share status                | `JFMDGd`            | Export to Docs/Sheets                  | `Krh3pd` |

Robustness engineering around the undocumented API (all VERIFIED):

- `NOTEBOOKLM_RPC_OVERRIDES` env var hot-patches rotated RPC IDs at runtime ("Lets users hot-patch rotated batchexecute method IDs without a release") — Google rotates these IDs, and the codebase has an `RPCDriftError` and a `_source_rpc_version` cache because Google is mid-rollout replacing `izAoDd` with `ozz5Z` for URL sources (upstream issue #121).
- Build-label fallback `boq_labs-tailwind-frontend_20260108.06_p0` (auto-extracted from page HTML normally).
- Retry with backoff for HTTP 429 / RPC RESOURCE_EXHAUSTED (`core/retry.py`, cap via `NOTEBOOKLM_RATE_LIMIT_MAX_RETRIES`).
- Experimental **CDP RPC transport** (`core/cdp_transport.py`, `_post_form_via_cdp`): relays batchexecute form posts through the logged-in browser tab when cookie replay is rejected as browser-bound (docs call it "Experimental browser-backed RPC transport").
- File upload uses Google's resumable-upload protocol against `/upload/_/?authuser=0` with `x-goog-upload-protocol: resumable`, streamed (VERIFIED `core/sources.py`, "HTTP resumable upload implementation adapted from notebooklm-py").
- Thread-safety: `threading.Lock` guarding shared client state because "FastMCP dispatches sync tool functions into a thread pool" (VERIFIED `core/base.py`).

---

## 6. Citation Extraction & Provenance (VERIFIED — `core/conversation.py`)

`notebook_query` posts to `GenerateFreeFormStreamed` and parses a chunked streaming response:

- Chunks are `[["wrb.fr", null, "<nested_json>", ...]]`; nested JSON contains answer text, a type code at `first_elem[4][-1]` (**1 = answer, 2 = thinking step**), server-assigned conversation ID at `first_elem[2][0]`.
- Strategy: collect the **longest type-1 chunk** as the answer; fall back to longest overall.
- Citations: source passages at `first_elem[4][3]`, parent source ID at `passage[1][5][0][0][0]`; `_extract_cited_text` walks nested `[start, end, text]` triplets (two structural variants handled defensively) and emits a `<cited_table>` placeholder for table segments.
- Return shape (VERIFIED docstring + call site):

```
answer, conversation_id, sources_used (list of source IDs),
citations ({citation_number: source_id, 1-indexed}),
references ([{source_id, citation_number, cited_text}]),
turn_number, is_follow_up
```

- Robustness: every access is `isinstance`-guarded (won't crash on Google reshaping payloads, just returns less data); errors extracted from chunks as Google API errors; in-process LRU conversation cache (50 turns/500 convs/100k chars per turn caps, env-tunable, upstream issue #213) for follow-ups.
- **Chat persistence to the web UI (VERIFIED):** the client first fetches the server's persistent conversation ID (`get_conversation_id`) and migrates its local cache to the server-assigned ID returned in the response — "This is what makes CLI/MCP chats appear in the web UI's chat history."

Extraction is DOM-free (pure JSON chunk parsing) — no brittle CSS selectors. Fragility is instead structural: positional indexes into Google's nested arrays (e.g. `first_elem[4][3]`, `target[14][2][0][1][0]` for audio URL in `core/download.py`).

---

## 7. Capabilities Matrix

| Capability                                       | Supported?                                                                                                                                                                            | Evidence                                                                 |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| Create/list/rename/delete notebooks              | Yes                                                                                                                                                                                   | VERIFIED tools + RPCs                                                    |
| Add URL sources (incl. YouTube)                  | Yes                                                                                                                                                                                   | VERIFIED (`source_add source_type=url`; README says YouTube via URL)     |
| Add text sources                                 | Yes                                                                                                                                                                                   | VERIFIED                                                                 |
| Add Google Drive sources (doc/slides/sheets/pdf) | Yes                                                                                                                                                                                   | VERIFIED                                                                 |
| Local file upload                                | Yes — 43 extensions (pdf, docx, gdoc formats, images, audio, video…), resumable streaming upload, optional processing wait                                                            | VERIFIED (`constants.OFFICIAL_FILE_EXTENSIONS` quoted in tool docstring) |
| Bulk URL add                                     | Yes (`urls` param)                                                                                                                                                                    | VERIFIED                                                                 |
| Delete/rename/describe sources; source full text | Yes                                                                                                                                                                                   | VERIFIED                                                                 |
| Notebook query with citations + cited_text       | Yes                                                                                                                                                                                   | VERIFIED §6                                                              |
| Async query for large notebooks                  | Yes (`notebook_query_start/status`)                                                                                                                                                   | VERIFIED                                                                 |
| Chat sessions list/get/export (md/json)          | Yes                                                                                                                                                                                   | VERIFIED                                                                 |
| **Audio Overviews (podcast)**                    | Yes — formats deep_dive/brief/critique/debate, lengths short/default/long; **download MP4/MP3** from `lh3.googleusercontent.com`/`lh3.google.com` with cookie duplication for the CDN | VERIFIED (`studio.py`, `download.py`)                                    |
| Video Overviews                                  | Yes — explainer/brief/cinematic/short; 10 visual styles; MP4 download                                                                                                                 | VERIFIED                                                                 |
| Infographics                                     | Yes — orientation × detail × 10 styles; PNG download                                                                                                                                  | VERIFIED                                                                 |
| Slide decks                                      | Yes — detailed_deck/presenter_slides; PDF or PPTX download; **per-slide revision** (`studio_revise`, RPC `KmcKPe`)                                                                    | VERIFIED                                                                 |
| Reports (Briefing Doc/Study Guide/Blog/custom)   | Yes — Markdown download; export to Google Docs                                                                                                                                        | VERIFIED                                                                 |
| Flashcards / Quiz                                | Yes — difficulty, question_count; download json/md/html (RPC `v9rmvd` interactive HTML)                                                                                               | VERIFIED                                                                 |
| Data tables                                      | Yes — CSV download; export to Google Sheets                                                                                                                                           | VERIFIED                                                                 |
| Mind maps                                        | Yes — generate/save/list/delete; JSON download                                                                                                                                        | VERIFIED                                                                 |
| Research (web/Drive discovery)                   | Yes — fast (~30s, ~10 sources) and deep (~5min, ~40 sources) with poll + import workflow                                                                                              | VERIFIED                                                                 |
| Sharing                                          | Yes — public link toggle, invite viewer/editor, batch                                                                                                                                 | VERIFIED                                                                 |
| Labels / tags / smart select                     | Yes                                                                                                                                                                                   | VERIFIED                                                                 |
| Notes CRUD                                       | Yes                                                                                                                                                                                   | VERIFIED                                                                 |
| Batch operations                                 | Yes — `batch` tool: query/add_source/create/delete/studio across notebooks                                                                                                            | VERIFIED                                                                 |
| Cross-notebook search                            | Yes — `cross_notebook_query` by names/tags/all, aggregated answers with per-notebook citations                                                                                        | VERIFIED                                                                 |
| Pipelines                                        | Yes — `pipeline` run/list (e.g. "ingest-and-podcast")                                                                                                                                 | VERIFIED                                                                 |
| Drive source freshness sync                      | Yes                                                                                                                                                                                   | VERIFIED                                                                 |
| Download all artifacts                           | Yes (`download_all_artifacts`)                                                                                                                                                        | VERIFIED                                                                 |
| Audio/video _generation_ limits                  | Rate limits: README "Free tier has ~50 queries/day" (README CLAIM); retry code for 429/RESOURCE_EXHAUSTED VERIFIED                                                                    |
| 100-source notebook cap                          | Not enforced in code — no max-source constant found (Google-side limit; UNVERIFIED as to specific number)                                                                             |

---

## 8. Tests, Maintenance, Limitations

### 8.1 Tests (VERIFIED — tests/ listing)

- 31 `test_*.py` at tests/ root + 4 subdirectories (`cli/`, `core/`, `manual/`, `services/`), `conftest.py`. Coverage areas visible from names: API client, auth browser, auth migration, base host capture, base URL resolution, CDP port map, CDP profile-owned close, CDP proxy bypass, CDP URL check, cookie parsing, download integration, file upload, io encoding windows, MCP auth/studio failures, MCP chat/downloads/e2e/file upload/server capabilities/sources/studio, profile-aware headless auth, profile cache isolation, research polling, snap, tool groups, WSL.
- pytest markers: `e2e` (live auth required) and `integration` (VERIFIED pyproject `markers`).

### 8.2 Maintenance status

- **Upstream (jacob-bd/gemini-notebook-mcp-cli): very active.** v0.9.6→v0.9.11 released within ~Aug 8–13 2026; 756 commits; 20+ credited contributors; detailed 148 KB CHANGELOG; issue numbers referenced in code up to #296.
- **The fork (Rafaspaziani/notebooklm-mcp): passive mirror.** 0 stars/forks/watchers, no own releases, no visible Rafaspaziani-authored commits, last sync Aug 13, 2026 (≈4 months before this investigation). No divergence observed; none of the fetched files contained fork-specific modifications.

### 8.3 Stated limitations (README, "Limitations" + disclaimer — README CLAIM unless noted)

- "Rate limits: Free tier has ~50 queries/day"; "No official support: API may change without notice"; "Cookie expiration: Need to re-extract cookies every few weeks."
- Disclaimer: uses **internal APIs**, "undocumented and may change without notice", "cookie extraction from your browser", "use at your own risk".
- Context window warning: 43 tools — disable when unused (README).
- "Vibe Coding Alert": built by a non-developer with AI assistants; explicitly solicits expert refactoring help.
- Tested with Pro/free and Google AI Ultra ($249/mo) accounts; Enterprise untested (README CLAIM). Enterprise base-URL configurability exists in code (VERIFIED).
- No TODO/FIXME/XXX markers found in the fetched core/mcp/services modules (VERIFIED grep).

---

## 9. Evidence Appendix

**URLs fetched (all HTTP 200 via raw.githubusercontent.com/HEAD unless noted):**

- `README.md`, `pyproject.toml`, `CHANGELOG.md`, `CLAUDE.md`, `LICENSE`, `AGENTS.md`, `GEMINI.md`, `CONTRIBUTING.md`, `.gitignore`
- `src/notebooklm_tools/__init__.py`
- `src/notebooklm_tools/mcp/{__init__.py, server.py, tool_groups.py}` and all 20 `mcp/tools/*.py`
- all 23 `core/*.py`; all 20 `services/*.py`; `cli/{main,ai_docs,formatters,utils}.py`; all 23 `cli/commands/*.py`; `utils/{browser,cdp,config,io_encoding}.py`
- api.github.com returned **HTTP 403 rate-limited** (repo metadata, git/trees); github.com HTML pages used instead (repo root, src tree pages, tests page, commits page).
- `src/notebooklm_tools/data/__init__.py` returned 404 (directory contents differ from listing; non-essential).

**Verbatim quotes (each ≤10 lines):**

1. FastMCP init — `mcp/server.py:42`:

```python
mcp = FastMCP(
    name="gemini-notebook-mcp",
    instructions="""Gemini Notebook MCP - Access Gemini Notebook (notebook.google.com).
...
```

2. Transport security — `mcp/server.py:253`:

```python
print(
    f"SECURITY ERROR: Refusing to bind to non-loopback address '{args.host}'.\n"
    "There is no built-in authentication — binding externally exposes\n"
    "your Google cookies to anyone on the network.\n\n"
    "To override, set: NOTEBOOKLM_ALLOW_EXTERNAL_BIND=1",
```

3. RPC hot-patch — `core/base.py:97`:

```python
def load_rpc_overrides() -> dict[str, str]:
    """Load runtime RPC-ID overrides from NOTEBOOKLM_RPC_OVERRIDES.

    Lets users hot-patch rotated batchexecute method IDs without a release.
```

4. Endpoints — `core/base.py:172-175,348`:

```python
BASE_URL = "https://notebooklm.google.com"
BATCHEXECUTE_URL = f"{BASE_URL}/_/LabsTailwindUi/data/batchexecute"
UPLOAD_URL = "https://notebooklm.google.com/upload/_/"
_BL_FALLBACK = "boq_labs-tailwind-frontend_20260108.06_p0"
QUERY_ENDPOINT = "/_/LabsTailwindUi/data/google.internal.labs.tailwind.orchestration.v1.LabsTailwindOrchestrationService/GenerateFreeFormStreamed"
```

5. CDP cookie extraction — `utils/cdp.py:1246`:

```python
def get_page_cookies(ws_url: str) -> list[dict]:
    """Get all cookies for the page via CDP.

    This is the key function that avoids keychain access!
    Uses Network.getAllCookies CDP command to get cookies for all domains.
    """
    result = execute_cdp_command(ws_url, "Network.getAllCookies")
```

6. Token extraction from HTML — `utils/cdp.py`:

```python
def extract_csrf_token(html: str) -> str:
    match = re.search(r'"SNlM0e":"([^"]+)"', html)
    return match.group(1) if match else ""
```

7. Citation chunk structure — `core/conversation.py:667`:

```python
The chunk structure is:
    [["wrb.fr", null, "<nested_json>", ...]]
type_code: 1 = actual answer, 2 = thinking step
source_passages (at first_elem[4][3]): list of passage entries, each containing
the parent source ID at passage[1][5][0][0][0].
```

8. Chat persistence — `core/conversation.py:473`:

```python
# If the server assigned a conversation ID in the response, use it.
# This is the key mechanism for chat history persistence — the server
# returns its own conversation ID which tracks the chat across sessions.
```

9. Storage mode — `utils/config.py:126`:

```python
safe_mkdir(storage_dir, mode=0o700)
```

10. Resumable upload — `core/sources.py:15,866`:

```python
HTTP resumable upload implementation adapted from notebooklm-py.
...
"x-goog-upload-protocol": "resumable",
```

11. Tool registry — `mcp/tools/_utils.py:233`:

```python
def register_all_tools(mcp: Any) -> None:
    """Register all collected tools with the MCP instance."""
    for _, wrapper in _tool_registry:
        mcp.tool()(wrapper)
```

12. Fork signals — `pyproject.toml`:

```toml
[project.urls]
Homepage = "https://github.com/jacob-bd/gemini-notebook-mcp-cli"
Repository = "https://github.com/jacob-bd/gemini-notebook-mcp-cli"
Issues = "https://github.com/jacob-bd/gemini-notebook-mcp-cli/issues"
```

13. URL-source RPC rollout — `core/base.py:423`:

```python
# RPC version cache for URL source addition (issue #121).
# Google is rolling out a new RPC (ozz5Z) to replace izAoDd for URL sources.
```

14. Thread-safety rationale — `core/base.py:429`:

```python
# FastMCP dispatches sync tool functions into a thread pool, so
# concurrent MCP tool calls share this singleton client instance.
```

---

## 10. Quick Reference: environment variables observed in code

`NOTEBOOKLM_MCP_TRANSPORT/HOST/PORT/PATH/STATELESS/DEBUG`, `NOTEBOOKLM_QUERY_TIMEOUT`, `NOTEBOOKLM_RATE_LIMIT_MAX_RETRIES`, `NOTEBOOKLM_HL`, `NOTEBOOKLM_BL`, `NOTEBOOKLM_BASE_URL`, `NOTEBOOKLM_COOKIES`, `NOTEBOOKLM_RPC_OVERRIDES`, `NOTEBOOKLM_CONVERSATION_MAX_TURNS/MAX_CONVS/MAX_CHARS_PER_TURN`, `NOTEBOOKLM_ALLOW_EXTERNAL_BIND`, `NOTEBOOKLM_CONFIG_HOME` (home-dir override; `Path.cwd() / ".notebooklm-home"` fallback in constrained environments).
