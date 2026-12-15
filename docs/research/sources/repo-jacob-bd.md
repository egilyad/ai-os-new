# Code-Forensics Dossier: jacob-bd/gemini-notebook-mcp-cli

**Investigator:** automated deep-technical-forensics pass
**Date of investigation:** 2026-12-09
**Repository:** https://github.com/jacob-bd/gemini-notebook-mcp-cli
**Method:** full source snapshot downloaded from `codeload.github.com` tarball (HTTP 200) — every claim below was verified against actual source code unless explicitly labeled otherwise. GitHub REST API was rate-limited (HTTP 403); repo-page/release/issue metadata was taken from rendered github.com pages via WebFetch.

**Verification labels used throughout:**

- **VERIFIED** — I read the code/raw file myself in the extracted snapshot (`research/repo-snapshot/src/...`, branch `main`, v0.17.0).
- **README CLAIM** — stated in README/docs, not independently confirmed in code.
- **UNVERIFIED** — could not confirm.

---

## 1. Overview / Metadata

| Field                    | Value                                                                                                                                                                                 | Source                                                                                         |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Name / PyPI package      | `notebooklm-mcp-cli` (project renamed "Gemini Notebook" after Google rebrand of NotebookLM)                                                                                           | VERIFIED (pyproject.toml, README)                                                              |
| Version (source)         | 0.17.0                                                                                                                                                                                | VERIFIED (`pyproject.toml` line 7; `src/notebooklm_tools/__init__.py: __version__ = "0.17.0"`) |
| Latest GitHub release    | v0.17.0 "Studio comics", released 2026-12-09 (day of investigation)                                                                                                                   | VERIFIED (releases page via WebFetch; CHANGELOG `[0.17.0] - 2026-12-08`)                       |
| Stars / Forks / Watching | 6.7k / 1.0k / 45                                                                                                                                                                      | UNVERIFIED (rendered repo page via WebFetch; API rate-limited 403)                             |
| Commits                  | 1,045 on `main`                                                                                                                                                                       | UNVERIFIED (repo page)                                                                         |
| License                  | MIT                                                                                                                                                                                   | VERIFIED (LICENSE file, pyproject `license = "MIT"`)                                           |
| Language / runtime       | Python, `requires-python = ">=3.11"` (classifiers list 3.11/3.12/3.13)                                                                                                                | VERIFIED (pyproject.toml)                                                                      |
| Open issues              | 0 open issues, 5 open PRs (as of 2026-12-09)                                                                                                                                          | UNVERIFIED (issues page via WebFetch)                                                          |
| Release cadence          | 10+ releases Nov 2 – Dec 9 2026 (v0.15.9 → v0.17.0); releases list spans 18 pages                                                                                                     | VERIFIED (CHANGELOG.md + releases page)                                                        |
| Author                   | Jacob Ben-David (self-described non-developer building with AI assistants — README "Vibe Coding Alert")                                                                               | VERIFIED (README, pyproject authors)                                                           |
| Contributors             | 17+ credited contributors (Le Anh Tuan HTTP transport, Tony Hansmann setup/doctor, Fabiana Furtado batch/cross/pipelines PR #90, security hardening by Amy-Ra-lph PRs #205-207, etc.) | VERIFIED (README credits section; CHANGELOG credit entries with issue/PR numbers)              |
| Repo tree size           | 430 files                                                                                                                                                                             | VERIFIED (tarball listing)                                                                     |
| Tests                    | 201 test files, 2,428 test functions                                                                                                                                                  | VERIFIED (`find tests -name "*.py"` + grep count)                                              |
| Description              | "Programmatic access to Gemini Notebook — via command-line interface (CLI), Model Context Protocol (MCP) server" + AI agent skills                                                    | VERIFIED (README + repo About)                                                                 |
| Buy Me A Coffee          | linked in README (buymeacoffee.com/jacobbd)                                                                                                                                           | VERIFIED (README)                                                                              |

**PyPI badges in README** (img.shields.io/pypi/v/notebooklm-mcp-cli etc.): README CLAIM — I did not query PyPI directly.

### Core positioning statement (verbatim, README lines 167-175)

> This MCP and CLI use **internal APIs** that:
>
> - Are undocumented and may change without notice
> - Require cookie extraction from your browser (I have a tool for that!)
> - May not be aligned with Google's Terms of Service

---

## 2. Architecture & Source Organization

### 2.1 Top-level layout (VERIFIED, from tarball)

```
gemini-notebook-mcp-cli/
├── pyproject.toml              # hatchling build; deps; entry points
├── uv.lock
├── CHANGELOG.md, CLAUDE.md, AGENTS.md, GEMINI.md, CONTRIBUTING.md, SECURITY.md
├── desktop-extension/          # Claude Desktop .mcpb package
│   ├── manifest.json            # MCPB manifest v0.2, 53 tools advertised
│   └── run_server.py            # uvx-resolving launcher for Claude Desktop
├── docs/                        # API_REFERENCE.md (RPC reverse-engineering bible),
│                                # AUTHENTICATION.md, MCP_GUIDE.md, CLI_GUIDE.md,
│                                # KNOWN_ISSUES.md, REMOTE_MCP.md, releases/*.md, ...
├── scripts/                     # build_mcpb.py, inspect/smoke scripts
└── src/notebooklm_tools/
    ├── cli/                     # Typer CLI: main.py (1,619 lines) + commands/ (20 modules)
    ├── core/                    # API client: base.py (1,509), client.py, auth.py (1,269),
    │                            #   constants.py, conversation.py (1,148), sources.py (1,183),
    │                            #   studio.py (2,371), download.py (1,842), credential_store.py (1,085), ...
    ├── services/                # business-logic layer between CLI/MCP and core client
    ├── mcp/                     # server.py (309) + tools/ (22 modules) + tool_groups.py
    ├── utils/                   # cdp.py (Chrome DevTools Protocol), browser.py, firefox.py,
    │                            #   auth_browser.py, config.py, wsl.py, env_sanitize.py
    └── data/                    # bundled AI "skill" (SKILL.md + references) installed into AI tools
└── tests/                       # 201 files, 2,428 test functions; conftest, fixtures
```

### 2.2 Entry points (VERIFIED, `pyproject.toml` lines 57-62)

```toml
[project.scripts]
nlm = "notebooklm_tools.cli.main:cli_main"              # CLI
notebooklm-mcp = "notebooklm_tools.mcp.server:main"      # MCP server
```

One PyPI package ships both binaries. The CLI is a **Typer** app (`cli/main.py:79: app = typer.Typer(...)`) with sub-apps registered at lines 1423-1437: `login` (with nested `profile`), `auth` (nested `storage`), `notebook`, `label`, `note`, `source`, `chats`, `chat`, `studio`, `research`, `alias`, plus command modules for `batch`, `cross`, `pipeline`, `tag`, `share`, `download`, `export`, `usage`, `doctor`, `setup`/`setup_wizard`, `skill`, `repl`, `verbs`, `config`.

### 2.3 Layered design (VERIFIED)

- **`core/`** — `BaseClient` (`core/base.py`) provides HTTP/RPC infrastructure; `NotebookLMClient` (`core/client.py:45`) composes 12 mixins: `ExportMixin, DownloadMixin, StudioMixin, ResearchMixin, ConversationMixin, SourceMixin, SharingMixin, NotebookMixin, NotesMixin, LabelsMixin, CollectionsMixin, UsageMixin`.
- **`services/`** — thin business layer (e.g. `services/cross_notebook.py`, `services/pipeline.py`, `services/batch.py`) used by both CLI and MCP tools; parity enforced by tests (`tests/test_mcp_cli_parity.py`, `tests/cli/test_json_parity.py`, `tests/cli/test_verbs_parity.py`).
- **`mcp/tools/`** — 22 modules of tool functions decorated with `@logged_tool()` / `@unlogged_tool()`; `_utils.py` collects them into `_tool_registry` and `register_all_tools(mcp)` registers them on the FastMCP instance. `unlogged_tool` is used for privacy-sensitive tools (`source_search`).
- **`utils/cdp.py`** — raw Chrome DevTools Protocol implementation over `websocket-client`.

### 2.4 Dependencies (VERIFIED, `pyproject.toml` lines 27-43)

`httpx[socks]>=0.27` (HTTP + SOCKS proxy), `pydantic>=2`, `typer>=0.9`, `rich>=13`, `websocket-client>=1.6` ("CDP login"), `platformdirs>=4`, `fastmcp>=2.0,<5.0`, `pyyaml`, `tomlkit`, `questionary` (wizard UI), `keyring>=24` + `cryptography>=42` (protected credential storage), `filelock>=3.13`. Dev: pytest, pytest-asyncio, ruff, mypy (strict), pexpect, pyte (wizard e2e driver).

**Notable absences:** no Playwright, no Puppeteer, no Selenium, no MCP TS SDK — see §5.

### 2.5 CI/CD (VERIFIED, `.github/workflows/`)

`lint-test.yml`, `publish.yml`, `release-gate.yml`, `version-check.yml`, plus `dependabot.yml`. README credits note CI actions are pinned to full commit SHAs (security hardening PRs #205-207). CHANGELOG v0.17.0 mentions `astral-sh/setup-uv` 10.4.2 and `softprops/action-gh-release` 3.0.5.

---

## 3. MCP Server & Tools Inventory

### 3.1 Server framework & transports (VERIFIED, `mcp/server.py`)

- Framework: **FastMCP** (`from fastmcp import FastMCP`, line 24; constraint `fastmcp>=2.0.0,<5.0`). FastMCP is a Python layer over the official MCP Python SDK — so it uses the MCP SDK indirectly, not `@modelcontextprotocol/sdk` (which is the TS SDK).
- Server name: `gemini-notebook-mcp` (line 45). Executable stays `notebooklm-mcp` for backward compatibility.
- Transports (lines 134-305): **stdio (default)**, `--transport http` → `mcp.run(transport="streamable-http", ...)` on 127.0.0.1:8000 path `/mcp` by default, and legacy `sse`. Env equivalents `NOTEBOOKLM_MCP_TRANSPORT/HOST/PORT/PATH/STATELESS/DEBUG`.
- **Stateless HTTP is the default** to avoid "MCP SDK double-response crash (python-sdk#2416)" (lines 194-205).
- Custom health routes `/health` and `/healthz` (lines 79-89).
- stdio hardening: a `_StdoutToStderrWrapper` redirects stray `print()` output to stderr so the JSON-RPC stdout channel is never corrupted (lines 246-267).
- Security: refuses non-loopback bind unless `NOTEBOOKLM_ALLOW_EXTERNAL_BIND=1`, warning "There is no built-in authentication — binding externally exposes your Google cookies to anyone on the network" (lines 271-289).

### 3.2 Tool schemas

Schemas are generated from Python type hints on the decorated functions (FastMCP auto-derives JSON Schema); there are no hand-written schema files. Example verified signature (`mcp/tools/sources.py:235` region): `source_add(notebook_id: str, source_type: str, url=None, urls=None, text=None, title=None, file_path=..., ...)`. Consolidated action-style tools take an `action: str` discriminator (e.g. `note(action=create|list|update|delete)`, `label`, `alias`, `profile`, `pipeline`, `tag`, `report`, `studio_status`).

### 3.3 Full tool list — 55 tools (VERIFIED by extracting every `@logged_tool()`/`@unlogged_tool()` function across `mcp/tools/*.py`; count matches README's "55 tools")

| #   | Tool                     | Module                  | Key inputs (abridged)                                                                                                                                                     | Verified |
| --- | ------------------------ | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| 1   | `notebook_list`          | notebooks.py            | max_results=100                                                                                                                                                           | VERIFIED |
| 2   | `notebook_get`           | notebooks.py            | notebook_id                                                                                                                                                               | VERIFIED |
| 3   | `notebook_describe`      | notebooks.py            | notebook_id (AI summary + suggested topics)                                                                                                                               | VERIFIED |
| 4   | `notebook_create`        | notebooks.py            | title=""                                                                                                                                                                  | VERIFIED |
| 5   | `notebook_rename`        | notebooks.py            | notebook_id, new_title                                                                                                                                                    | VERIFIED |
| 6   | `notebook_delete`        | notebooks.py            | notebook_id, confirm=False (irreversible)                                                                                                                                 | VERIFIED |
| 7   | `source_add`             | sources.py              | notebook_id, source_type=url\|text\|drive\|file, url/urls/text/document_id/file_path, wait…                                                                               | VERIFIED |
| 8   | `source_list_drive`      | sources.py              | notebook_id, skip_freshness                                                                                                                                               | VERIFIED |
| 9   | `source_sync_drive`      | sources.py              | source_ids, confirm                                                                                                                                                       | VERIFIED |
| 10  | `source_rename`          | sources.py              | notebook_id, source_id, new_title                                                                                                                                         | VERIFIED |
| 11  | `source_delete`          | sources.py              | source_id(s), confirm                                                                                                                                                     | VERIFIED |
| 12  | `source_describe`        | sources.py              | source_id (AI guide: summary + keywords)                                                                                                                                  | VERIFIED |
| 13  | `source_get_content`     | sources.py              | source_id, wait (raw source fulltext)                                                                                                                                     | VERIFIED |
| 14  | `source_search`          | native_source_search.py | notebook_id, query, source_ids, max_results=8, snippet_chars=900 — **unlogged (privacy)**, experimental `ASU5Oe`                                                          | VERIFIED |
| 15  | `notebook_query`         | chat.py                 | notebook_id, query, source_ids, conversation_id, new_conversation, timeout                                                                                                | VERIFIED |
| 16  | `chat_configure`         | chat.py                 | goal=default\|custom\|learning_guide, custom_prompt, response_length                                                                                                      | VERIFIED |
| 17  | `notebook_query_start`   | chat.py                 | async query start → query_id                                                                                                                                              | VERIFIED |
| 18  | `notebook_query_status`  | chat.py                 | query_id                                                                                                                                                                  | VERIFIED |
| 19  | `chat_list`              | chats.py                | notebook_id, limit=20                                                                                                                                                     | VERIFIED |
| 20  | `chat_get`               | chats.py                | notebook_id, conversation_id                                                                                                                                              | VERIFIED |
| 21  | `chat_export`            | chats.py                | notebook_id, conversation_id, format=md                                                                                                                                   | VERIFIED |
| 22  | `chat_save_to_note`      | chats.py                | notebook_id, conversation_id, turn, title                                                                                                                                 | VERIFIED |
| 23  | `chat_delete`            | chats.py                | notebook_id, confirm                                                                                                                                                      | VERIFIED |
| 24  | `studio_create`          | studio.py               | notebook_id, artifact_type=audio\|video\|report\|flashcards\|infographic\|slide_deck\|data_table\|data_table_xlsx\|interactive_report\|comic, + per-type options, confirm | VERIFIED |
| 25  | `studio_status`          | studio.py               | notebook_id, action, artifact_id, include_details, limit, offset, artifact_type filter                                                                                    | VERIFIED |
| 26  | `studio_revise`          | studio.py               | slide_instructions / comic page add/delete/reorder (creates new artifact)                                                                                                 | VERIFIED |
| 27  | `studio_delete`          | studio.py               | notebook_id, artifact_id, confirm                                                                                                                                         | VERIFIED |
| 28  | `report`                 | studio.py               | interactive reports: action=get\|elements\|generate, plan validation, wait_for                                                                                            | VERIFIED |
| 29  | `download_artifact`      | downloads.py            | notebook_id, artifact_type, output_path, artifact_id, output_format, slide_deck_format, wait                                                                              | VERIFIED |
| 30  | `download_all_artifacts` | downloads.py            | notebook_id (None = all notebooks), output_dir, artifact_types filter                                                                                                     | VERIFIED |
| 31  | `export_artifact`        | exports.py              | notebook_id, artifact_id, export_type=docs\|sheets                                                                                                                        | VERIFIED |
| 32  | `research_start`         | research.py             | query, source=web\|drive, mode=fast\|deep, notebook_id, title                                                                                                             | VERIFIED |
| 33  | `research_status`        | research.py             | notebook_id, poll_interval=30, max_wait=900, task_id, auto_import                                                                                                         | VERIFIED |
| 34  | `research_import`        | research.py             | notebook_id, task_id, source_indices, cited_only                                                                                                                          | VERIFIED |
| 35  | `note`                   | notes.py                | action=create\|list\|update\|delete                                                                                                                                       | VERIFIED |
| 36  | `label`                  | labels.py               | action=auto\|list\|reorganize\|create\|rename\|set_emoji\|move_source\|delete (server-side source labels)                                                                 | VERIFIED |
| 37  | `collection_list`        | collections.py          | — (home-page groups)                                                                                                                                                      | VERIFIED |
| 38  | `collection_create`      | collections.py          | name, notebook_ids                                                                                                                                                        | VERIFIED |
| 39  | `collection_edit`        | collections.py          | collection_id, name, notebook_ids                                                                                                                                         | VERIFIED |
| 40  | `collection_set_emoji`   | collections.py          | collection_id, emoji                                                                                                                                                      | VERIFIED |
| 41  | `collection_delete`      | collections.py          | collection_id, confirm                                                                                                                                                    | VERIFIED |
| 42  | `notebook_share_status`  | sharing.py              | notebook_id                                                                                                                                                               | VERIFIED |
| 43  | `notebook_share_public`  | sharing.py              | notebook_id, is_public=True                                                                                                                                               | VERIFIED |
| 44  | `notebook_share_invite`  | sharing.py              | notebook_id, email, role=viewer\|editor                                                                                                                                   | VERIFIED |
| 45  | `notebook_share_batch`   | sharing.py              | notebook_id, recipients, confirm                                                                                                                                          | VERIFIED |
| 46  | `batch`                  | batch.py                | action=query\|add_source\|create\|delete\|studio, notebook_names/tags                                                                                                     | VERIFIED |
| 47  | `cross_notebook_query`   | cross_notebook.py       | query, notebook_names, tags, all, max_concurrent                                                                                                                          | VERIFIED |
| 48  | `pipeline`               | pipeline.py             | action=run\|list\|create, pipeline_name, steps, variables                                                                                                                 | VERIFIED |
| 49  | `tag`                    | smart_select.py         | action=add\|list\|select, tags, query (local tags.json)                                                                                                                   | VERIFIED |
| 50  | `alias`                  | aliases.py              | action=list\|get\|set\|delete (local short names for notebook IDs)                                                                                                        | VERIFIED |
| 51  | `refresh_auth`           | auth.py                 | profile=None                                                                                                                                                              | VERIFIED |
| 52  | `save_auth_tokens`       | auth.py                 | cookies, csrf_token, session_id, request_body/url (manual fallback)                                                                                                       | VERIFIED |
| 53  | `profile`                | profiles.py             | action=list\|status\|switch, make_default (multi-account)                                                                                                                 | VERIFIED |
| 54  | `usage_get`              | usage.py                | profile — remaining compute allowance                                                                                                                                     | VERIFIED |
| 55  | `server_info`            | server.py               | — (version, active profile, storage modes)                                                                                                                                | VERIFIED |

### 3.4 Selective tool exposure (VERIFIED, `mcp/tool_groups.py`)

14 named groups (`notebooks_read`, `notebooks_manage`, `sources_read`, `sources_manage`, `chat`, `query_multi`, `organization`, `automation`, `notes`, `aliases`, `auth`, `server`, `usage`, `sharing`, `research`, `studio`) cover all 55 tools; hidden via env `NOTEBOOKLM_DISABLED_GROUPS` / `NOTEBOOKLM_DISABLED_TOOLS`, re-enabled via `NOTEBOOKLM_ENABLED_TOOLS`, using FastMCP's `mcp.local_provider.disable(names=...)` (tools are hidden, not unregistered).

The desktop-extension manifest (`desktop-extension/manifest.json`) advertises "53 tools" — a stale count vs. the 55 in code (comic tooling added in v0.17.0). Minor inconsistency, VERIFIED.

---

## 4. Authentication Model (VERIFIED throughout)

**No OAuth. No API key. Pure Google session cookies + CSRF token replayed against internal endpoints.**

### 4.1 What credentials are required (`core/auth.py:438`)

```python
REQUIRED_COOKIES = ["SID", "HSID", "SSID", "APISID", "SAPISID"]
```

Plus a CSRF token scraped from the app HTML (`core/auth.py:378-386`):

```python
def extract_csrf_from_page_source(html: str) -> str | None:
    """The token is stored in WIZ_global_data.SNlM0e or similar structures."""
    match = re.search(r'"SNlM0e":"([^"]+)"', html)
```

Session ID from `"FdrFJe":"([^"]+)"` or `f.sid=(-?\d+)` (`core/auth.py:389-403`).

### 4.2 Login flow (`nlm login`)

1. Picks a browser backend (`utils/auth_browser.py: select_auth_backend`) — supports Chrome, Chromium, Brave, Edge, Arc, Dia, Comet, Vivaldi, Opera (Chromium/CDP) and Firefox; preference via `nlm config set auth.browser`.
2. Launches the real browser with `--remote-debugging-port` (port scan range 9222-9232, `utils/cdp.py:99-100`), each nlm profile getting its own isolated `--user-data-dir`.
3. User signs into Google in that window; the tool polls via CDP websocket (`extract_cookies_via_cdp`, `utils/cdp.py:1622`) — `is_logged_in(url)`, `get_page_cookies(ws_url)`, `extract_csrf_token`, `extract_session_id`, `extract_email`.
4. Cookies + tokens saved per profile.

**VERIFIED**: CDP is implemented with the `websocket-client` library directly (`utils/cdp.py:39: import websocket`); there is no Playwright/Puppeteer/Selenium anywhere in the dependency list or imports (grep across tree). The only Playwright mention is the string label `"firefox_playwright"` in a test fixture (`tests/test_auth_browser.py:256`), a leftover backend tag — not a dependency.

Firefox path (`utils/firefox.py`) is different: it launches Firefox, waits, then reads `cookies.sqlite` from the Firefox profile directly (`_read_google_cookies(profile_dir)`), no CDP.

### 4.3 Alternative auth inputs (VERIFIED)

- `nlm login --manual --file cookies.txt` — parses raw Cookie header, "copy as cURL" strings (incl. Windows cmd variant), JSON, or Netscape cookies.txt (`utils/browser.py: parse_cookies_from_file`).
- `NOTEBOOKLM_COOKIES` env var overrides saved credentials (README + docs/AUTHENTICATION.md).
- `save_auth_tokens` MCP tool as a manual fallback (server instructions tell the AI to prefer `nlm login`).
- External CDP provider, e.g. `nlm login --provider openclaw --cdp-url http://127.0.0.1:18800` (README; `normalize_cdp_http_url` in cdp.py VERIFIED).

### 4.4 Storage & protection (VERIFIED)

- Plain mode: `~/.notebooklm-mcp-cli/profiles/<profile>/cookies.json` + `metadata.json`; legacy root mirror `~/.notebooklm-mcp-cli/auth.json` kept in sync for the default profile (`core/auth.py:84`, `save_tokens_to_cache`).
- **Protected mode** (new, recommended): cookies encrypted with **AES-256-GCM**, key stored in the OS keychain via `keyring` (`core/credential_store.py` — "Manages OS-backed encryption keys and AES-256-GCM encrypted credential files"). Includes installation identity binding, TOCTOU-safe atomic writes, revision/staleness tracking, symlink rejection, and a fail-closed test keyring. Envelope includes unencrypted revision string for fast staleness checks.
- Multi-profile: any number of named Google accounts, each with an isolated browser profile; `nlm login switch`, MCP `profile` tool (session switch + optional make_default).
- WSL2 support: `utils/wsl.py` — uses Windows-side Chrome with firewall-rule checks (tests `test_wsl*.py`).

### 4.5 Session lifecycle / self-healing (VERIFIED)

README table: cookies ~2-4 weeks; CSRF ~minutes, auto-refreshed on failure; session ID per MCP session. The client implements **three-layer automatic recovery** (`core/base.py:996-1110`, docstring quoted):

```
1. Refresh CSRF/session tokens (fast, handles token expiry)
2. Reload cookies from disk (handles external re-authentication)
3. Run headless auth (auto-refresh if Chrome profile has saved login)
```

`run_headless_auth` re-launches the saved browser profile headlessly to re-extract cookies (`utils/cdp.py:2015 _run_headless_auth_unlocked`, `run_headless_auth:2243`). A per-process cooldown + failure budget (`core/auth_recovery_budget.py`) prevents refresh storms; `nlm auth refresh` bypasses limits for schedulers; `--http-only` validates without a browser and cannot renew "browser-dependent PSIDTS cookies". Comments in `core/base.py:1269` note that `PSIDTS` cannot be rotated from a plain HTTP client — only a real browser can. Multi-probe `AuthHealthChecker` fixes false "stale" reports (PR #219, per README).

**Experimental browser-backed RPC transport** (VERIFIED, `core/cdp_transport.py`): with `NOTEBOOKLM_RPC_TRANSPORT=cdp`, the client executes the same form POSTs "through `fetch` inside the saved NotebookLM browser profile so Chrome supplies the current browser-bound cookies" — a workaround for Google's browser-bound auth replay checks. `nlm doctor auth-replay` diagnoses this.

### 4.6 Enterprise auth (VERIFIED code paths)

`NOTEBOOKLM_BASE_URL` (e.g. `https://notebook.cloud.google.com`), `NOTEBOOKLM_PROJECT_ID`, `NOTEBOOKLM_LOCATION` (global/us/eu). `core/base.py: _is_enterprise()` keys off `vertexaisearch.cloud.google.com`/`cloud.google.com` hosts and switches the endpoint paths (`/_/CloudNotebookLmUi/...`, `/notebooklm/{loc}/...` prefixes) and the notebook resource name format (`locations/{loc}/notebooks/{id}`, `core/conversation.py:540`). README marks Enterprise support "experimental".

---

## 5. Automation Mechanism: Direct Internal API (NOT browser scraping)

**This is the defining design decision of the project.** The browser is used ONLY to obtain credentials; all data operations are plain HTTP calls to Google's internal, undocumented endpoints.

### 5.1 The batchexecute RPC protocol (VERIFIED, `core/base.py:233-236, 252, 707-740`)

```python
def _get_batchexecute_url(self) -> str:
    if self._is_enterprise():
        return f"{self._get_base_url()}{self._get_enterprise_prefix()}/_/CloudNotebookLmUi/data/batchexecute"
    return f"{self._get_base_url()}/_/LabsTailwindUi/data/batchexecute"

BATCHEXECUTE_URL = f"{BASE_URL}/_/LabsTailwindUi/data/batchexecute"   # BASE_URL = "https://notebooklm.google.com"
```

Requests are the classic Google "batchexecute" envelope — form body `f.req=[[[rpc_id, params_json, null, "generic"]]]` plus `at=<csrf>` (`_build_request_body`, lines 707-723), URL params `rpcids`, `bl` (frontend build label), `hl`, `_reqid`, `rt=c` (`_build_url`, lines 725-740). Responses are the `)]}'`-prefixed JSON arrays parsed by `_parse_response`/`_extract_rpc_result`.

Build-label fallbacks pinned in code (line 254-255): consumer `boq_labs-tailwind-frontend_20260108.06_p0`, enterprise `boq_cloud-ml-notebooklm-ui_20260816.08_p0`; overridable via `NOTEBOOKLM_BL`.

### 5.2 The full reverse-engineered RPC ID table (VERIFIED, `core/base.py:262-336`)

Verbatim from source, with the source's own comments:

```python
RPC_LIST_NOTEBOOKS = "wXbhsf"            # RPC_LIST_NOTEBOOKS_ENTERPRISE = "rG2vCb"
RPC_GET_NOTEBOOK = "rLM1Ne"
RPC_CREATE_NOTEBOOK = "CCqFvf"
RPC_RENAME_NOTEBOOK = "s0tc2d"
RPC_DELETE_NOTEBOOK = "WWINqb"
RPC_ADD_SOURCE = "izAoDd"                # URL, text, Drive (legacy)
RPC_ADD_SOURCE_V2 = "ozz5Z"              # URL source addition (new rollout, issue #121)
RPC_ADD_SOURCE_FILE = "o4cbdc"           # Register file for resumable upload
RPC_SEARCH_RELEVANT_CHUNKS = "ASU5Oe"    # Read-only indexed passage retrieval
RPC_GET_SOURCE = "hizoJc"
RPC_CHECK_FRESHNESS = "yR9Yof"           # Drive source stale?
RPC_SYNC_DRIVE = "FLmJqe"
RPC_DELETE_SOURCE = "tGMBJ"
RPC_RENAME_SOURCE = "b7Wfje"
RPC_GET_CONVERSATIONS = "hPTbtc"
RPC_GET_CONVERSATION_TURNS = "khqZz"     # full Q&A turn history
RPC_DELETE_CHAT_HISTORY = "J7Gthc"
RPC_PREFERENCES = "hT54vc" / RPC_SETTINGS = "ZwVcOc"
RPC_GET_SUMMARY = "VfAZjd" / RPC_GET_SOURCE_GUIDE = "tr032e"
RPC_START_FAST_RESEARCH = "Ljjv0c"       # Web or Drive
RPC_START_DEEP_RESEARCH = "QA9ei"        # Web only
RPC_POLL_RESEARCH = "e3bVqc" / RPC_IMPORT_RESEARCH = "LBwxtb"
RPC_CREATE_STUDIO = "R7cb6c"             # Audio or Video Overview (and all studio types)
RPC_POLL_STUDIO = "gArtLc" / RPC_DELETE_STUDIO = "V5N4be"
RPC_RENAME_ARTIFACT = "rc3d8d"            # also SET_ARTIFACT_FIELDS via field mask
RPC_GET_ARTIFACT = "v9rmvd"               # also interactive HTML/element reads
RPC_START_ARTIFACT = "Rytqqe" / RPC_REVISE_SLIDE_DECK = "KmcKPe"
RPC_GENERATE_MIND_MAP = "yyryJe" / RPC_SAVE_MIND_MAP = "CYK0Xb" (= RPC_CREATE_NOTE)
RPC_LIST_MIND_MAPS = "cFji9" (= RPC_GET_NOTES) / RPC_DELETE_MIND_MAP = "AH0mwd" (= RPC_DELETE_NOTE)
RPC_UPDATE_NOTE = "cYAfTb"
RPC_LABEL_MANAGE = "agX4Bc" / RPC_LABEL_MUTATE = "le8sX" / RPC_LABEL_DELETE = "GyzE7e"
RPC_SHARE_NOTEBOOK = "QDyure" / RPC_GET_SHARE_STATUS = "JFMDGd"
RPC_EXPORT_ARTIFACT = "Krh3pd"            # to Google Docs/Sheets
RPC_GET_USAGE = "EylDcb"                  # remaining allowance
RPC_GET_ENTITLEMENT = "ozz5Z"             # dual-mapped with ADD_SOURCE_V2!
```

**Mitigation for RPC rotation**: `NOTEBOOKLM_RPC_OVERRIDES` env accepts JSON like `{"RPC_LIST_NOTEBOOKS": "abc123"}` to hot-patch rotated method IDs without a release (`core/base.py:115-133`); unknown overrides fail closed.

### 5.3 The streaming query endpoint (VERIFIED, `core/base.py:444`, `core/conversation.py:540-573`)

```python
QUERY_ENDPOINT = "/_/LabsTailwindUi/data/google.internal.labs.tailwind.orchestration.v1.LabsTailwindOrchestrationService/GenerateFreeFormStreamed"
# enterprise: /_/CloudNotebookLmUi/data/google.cloud.notebooklm.v1main.NotebookService/GenerateFreeFormStreamed
```

Consumer request is a 9-slot structure (code comment verbatim, `conversation.py:547-557`):

```
#   [0] sources_array: [[[sid]], ...]
#   [1] query_text
#   [2] conversation_history: None for new, [[answer, null, 2], [query, null, 1], ...]
#   [3] client capability descriptor
#   [4] conversation_id
#   [5] drafted_context (None)
#   [6] tool_executions (None)
#   [7] notebook_id
#   [8] query_mode (1)
```

The response is chunked JSON lines; the parser walks them to extract the longest answer segment plus citation data. The **server-assigned conversation_id is returned in-stream** and is "the key mechanism for chat history persistence" (`conversation.py:636-650`) — this is why CLI/MCP queries appear in the NotebookLM web UI chat history.

### 5.4 Resumable file upload (VERIFIED, `core/sources.py:859-990`)

Three steps: (1) register intent via RPC `o4cbdc` with params `[[[filename]], notebook_id, [2], [1, None, …, [1]]]` → returns `SOURCE_ID`; (2) POST to `{base}/upload/_/` with `x-goog-upload-command: start`, `x-goog-upload-protocol: resumable`, body `{PROJECT_ID, SOURCE_NAME, SOURCE_ID}` → returns `x-goog-upload-url` header; (3) streaming PUT/POST to that URL with `x-goog-upload-command: upload, finalize`. Header comment: "HTTP resumable upload implementation adapted from notebooklm-py."

### 5.5 Reliability engineering around undocumented APIs (VERIFIED)

- 429/5xx retries with exponential backoff; separate rate-limit retry ceiling via `NOTEBOOKLM_RATE_LIMIT_MAX_RETRIES` (default 3); ambiguous server responses only replayed for allowlisted read-only RPCs (`_REPLAY_SAFE_READ_RPCS`) — **mutations fail closed** (`base.py:1008-1019`).
- Diagnostics are content-safe: debug logs record only RPC name + byte counts, never payloads or cookies (`base.py:1034-1042`); `_redact`/`_sanitize_params` scrub sensitive keys.
- Auth failures: Google returns **400** for expired CSRF (not 401/403) — code comment explains Layer-1 recovery re-extracts CSRF (`base.py:1099-1103`).

---

## 6. Capabilities Matrix

| Capability                                                      | Supported?              | Mechanism (all VERIFIED unless noted)                                                                                                                                                                                                              |
| --------------------------------------------------------------- | ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| List/get/create/rename/delete notebooks                         | Yes                     | RPCs `wXbhsf`/`rLM1Ne`/`CCqFvf`/`s0tc2d`/`WWINqb`; describe via `VfAZjd` AI summary                                                                                                                                                                |
| Add URL source                                                  | Yes                     | `izAoDd` (v1) with `ozz5Z` v2 fallback (issue #121 rollout); YouTube handled as URL source                                                                                                                                                         |
| Add text source                                                 | Yes                     | `izAoDd` pasted-text params                                                                                                                                                                                                                        |
| Add Google Drive source                                         | Yes                     | `izAoDd` with Drive document_id; freshness check `yR9Yof`, sync `FLmJqe`                                                                                                                                                                           |
| Add local file (PDF/DOCX/EPUB/audio/video/image, 43 extensions) | Yes                     | 3-step resumable upload (§5.4); `SUPPORTED_FILE_EXTENSIONS` frozenset in `core/constants.py:154-232` enforces the 43-entry "official admission contract"                                                                                           |
| Delete/rename sources (bulk too)                                | Yes                     | `tGMBJ` (single + batched list), `b7Wfje`                                                                                                                                                                                                          |
| Raw source fulltext                                             | Yes                     | `source_get_content` (contributed by @davidszp per README)                                                                                                                                                                                         |
| Native passage search                                           | Yes (experimental)      | `source_search` via RPC `ASU5Oe`; marked experimental in docs/native-source-search-experimental.md; unlogged tool                                                                                                                                  |
| Query/chat with citations                                       | Yes                     | `GenerateFreeFormStreamed` streaming; conversation persists to web UI; configurable chat persona/length (`chat_configure`)                                                                                                                         |
| Async query                                                     | Yes                     | `notebook_query_start`/`notebook_query_status` with query_id                                                                                                                                                                                       |
| Chat session management                                         | Yes                     | `hPTbtc` list, `khqZz` turns (continuation tokens, v0.17.0), `J7Gthc` delete; export to md/json; save chat/turn as note                                                                                                                            |
| Audio Overviews                                                 | Yes                     | `R7cb6c` with type 1; formats deep_dive/brief/critique/debate; lengths short/default/long; download WAV/MP3 formats (extended formats PR #82)                                                                                                      |
| Video Overviews                                                 | Yes                     | type 3; formats explainer/brief/cinematic/short; styles classic/whiteboard/kawaii/anime/watercolor/retro_print/heritage/paper_craft/auto                                                                                                           |
| Reports (briefing doc, study guide, blog, custom)               | Yes                     | type 2                                                                                                                                                                                                                                             |
| Flashcards / Quizzes                                            | Yes                     | type 4; difficulties easy/medium/hard; HTML fetched via `v9rmvd`; JSON/MD export                                                                                                                                                                   |
| Infographics                                                    | Yes                     | type 7; 3 orientations, 3 detail levels, 11 styles (README demo: "all 10 infographic styles")                                                                                                                                                      |
| Slide decks                                                     | Yes                     | type 8; detailed_deck/presenter_slides; revise per-slide via `KmcKPe`                                                                                                                                                                              |
| Data tables (+ XLSX)                                            | Yes                     | types 9/10; chat fallback when Studio rejects (v0.16.10 fix)                                                                                                                                                                                       |
| Interactive reports                                             | Yes                     | type 11 — embeds mind maps/quizzes/flashcards/slides/infographics; `report` tool reads & generates elements with plan validation; options block at index 34 instead of 7 (`constants.py:526-529`)                                                  |
| Comics (PDF)                                                    | Yes — NEW v0.17.0       | type 12; styles default/watercolor/kawaii/fantasy; one_page/medium/long; portrait/landscape; page-level revise; generation 2-15 min; "rolled out per Google account" (README CLAIM for rollout)                                                    |
| Mind maps                                                       | Yes                     | `yyryJe` generate, `CYK0Xb` save, `cFji9` list, `AH0mwd` delete                                                                                                                                                                                    |
| Notes                                                           | Yes                     | create/list/update/delete; share RPC IDs with mind maps                                                                                                                                                                                            |
| Labels (source organization)                                    | Yes                     | `agX4Bc`/`le8sX`/`GyzE7e`; auto-labeling + reorganize                                                                                                                                                                                              |
| Collections (home-page groups)                                  | Yes                     | `core/collections.py` (5 tools, incl. emoji)                                                                                                                                                                                                       |
| Research (web/Drive discovery)                                  | Yes                     | fast `Ljjv0c` / deep `QA9ei`; poll `e3bVqc`; import `LBwxtb`, incl. cited-only import (PR #188)                                                                                                                                                    |
| Sharing                                                         | Yes                     | public link toggle + invite editor/viewer + batch invite (`QDyure`, `JFMDGd`)                                                                                                                                                                      |
| Export to Docs/Sheets                                           | Yes                     | `Krh3pd`                                                                                                                                                                                                                                           |
| Downloads                                                       | Yes                     | audio, video, infographic, slide deck (pdf/pptx), comic, quiz, flashcards (json/md), data table, report, mind map; `download_all_artifacts` across one or all notebooks                                                                            |
| Batch operations                                                | Yes                     | client-side fan-out (`services/batch.py`): batch_query, batch_add_source, batch_create, batch_delete, batch_studio; ThreadPoolExecutor with max_concurrent; comics refused in batch (v0.17.0)                                                      |
| Cross-notebook query                                            | Yes — client-side       | `services/cross_notebook.py`: resolves targets by names/tags/all, then runs one `notebook_query` per notebook concurrently and aggregates answers/citations. NOT a single server-side RPC.                                                         |
| Pipelines                                                       | Yes — local             | `services/pipeline.py`: YAML/JSON step definitions in `~/.notebooklm-mcp-cli/pipelines/`; built-ins `ingest-and-podcast`, `research-and-report`, `multi-format`; variable substitution; path-traversal guarded (`test_pipeline_path_traversal.py`) |
| Tags / smart select                                             | Yes — local             | `~/.notebooklm-mcp-cli/tags.json` with FileLock (NOT server-side)                                                                                                                                                                                  |
| Usage metering                                                  | Yes                     | RPC `EylDcb` — compute-based rolling (~5h) window + weekly cap replacing fixed daily quotas since 2026-09-02 (docs/API_REFERENCE.md with captured responses)                                                                                       |
| Multi-account                                                   | Yes                     | profiles + `profile` MCP tool + isolated browser sessions                                                                                                                                                                                          |
| Enterprise                                                      | Experimental            | configurable base URL/project/location (README + code paths verified)                                                                                                                                                                              |
| Remote MCP (web/mobile)                                         | Documented, discouraged | docs/REMOTE_MCP.md: feasibility, security, auth limitations; loopback-bind guard in code                                                                                                                                                           |

---

## 7. Citation Extraction & Provenance (VERIFIED in detail)

Citations are parsed **from the underlying RPC response**, not from the UI. In `GenerateFreeFormStreamed` answer chunks, citation passages live at `type_info[3]`; each passage's parent source ID is at `passage[1][5][0][0][0]` and the cited text at `passage[1][4]` (`core/conversation.py:1067-1148`). Output structure:

```python
"sources_used": [...],            # unique cited source IDs
"citations": {1: source_id, ...}, # citation number -> source_id (1-indexed into passages)
"references": [{ "source_id", "citation_number", "chunk_id"?, "cited_text", "cited_table"? }, ...]
```

- `cited_text` (the actual passage from the source) added in PR #81 (README credits).
- `chunk_id` — the provider's opaque passage identifier — added v0.16.9 (PR #418, CHANGELOG) with the caveat "may repeat or change between queries" (code comment: "without assuming it is unique or stable").
- Structured table citations (`cited_table` with parsed rows/columns) extracted where present.
- The `khqZz` conversation-turns parser (fixture `tests/core/fixtures/khqzz_three_pages.json`) keeps the parity test `test_citation_reference_parity.py` honest between live query citations and historical turn citations.

So: **citations do link back to source text**, and the answer's in-text markers (e.g. [1], [2]) map to `references` entries.

---

## 8. Limitations, Maintenance Status, Known Issues

### Stated limitations (VERIFIED in README/docs)

1. **Undocumented internal APIs** — may change without notice; possibly misaligned with Google ToS (README disclaimer).
2. **Cookie expiry** — re-login every few weeks; `--http-only` refresh can't renew browser-bound `PSIDTS`.
3. **Rate/compute limits** — chat & Studio metered against rolling ~5h window + weekly cap by tier (`nlm usage`); KNOWN_ISSUES.md also says "~50 queries per day (approximate, not officially documented)" for the free tier.
4. **Structural caps by tier** (docs/API_REFERENCE.md, "from official docs, subject to change"): notebooks 100-500/user, sources 50-600/notebook, chats 50-5,000/day, audio/video 3-200/day, reports/flashcards/quizzes 10-1,000/day, deep research 10/month-200/day.
5. **55 tools context warning** — README advises disabling the MCP when unused and using selective tool exposure.
6. **Enterprise experimental**; comic rollout per Google account.
7. KNOWN_ISSUES.md catalogues fragility: build-label (`bl`) breakage, cookie expiration, rate limits, RPC ID renames (e.g. "wXbhsf for list notebooks"), CSRF/session expiry.

### Maintenance assessment (VERIFIED activity signals)

- **Very active**: v0.17.0 released the day of investigation (2026-12-09); CHANGELOG shows continuous releases (0.16.10 on 11-30, 0.16.9 on 11-26, 0.16.8 on 11-25, 0.16.7 on 11-23, 0.16.6 on 11-21, 0.16.5 on 11-14, 0.16.4 on 11-13, 0.16.2 on 11-08, 0.16.1 on 11-06, 0.16.0 on 11-04, 0.15.9 on 11-02).
- **Zero open issues, 5 open PRs** (issues page via WebFetch — UNVERIFIED), which for a 6.7k-star repo signals aggressive issue triage.
- **2,428 tests across 201 files**, incl. e2e (live-auth, opt-in), parity, security (log redaction, credential isolation, storage tripwires, path traversal, download containment), and wizard e2e via pexpect pseudo-terminals.
- External contributor momentum: many credited fixes in recent CHANGELOG entries (#411-#438 range).
- Honest self-assessment: README "Vibe Coding Alert" says the project was built by a non-developer with AI assistants and invites expert refactoring.

### Risks for adopters

- Single point of failure: Google rotating any RPC ID or the `bl` build label breaks tools until patched (partially mitigated by `NOTEBOOKLM_RPC_OVERRIDES` and pinned fallbacks).
- ToS exposure: cookie-based access to internal APIs on a personal Google account; README says "Use at your own risk".
- Secrets on disk: Google session cookies in `~/.notebooklm-mcp-cli` (mitigated by protected mode; still high-value credentials).

---

## 9. Version / Install / Dependency Summary

- **Install:** `uv tool install notebooklm-mcp-cli` (recommended), `uvx --from notebooklm-mcp-cli nlm ...`, pip, pipx; Claude Desktop one-click `.mcpb` from releases (built by `scripts/build_mcpb.py`).
- **Version at HEAD:** 0.17.0 (source & release in sync).
- **Python:** >=3.11. Build backend hatchling; wheel packages `src/notebooklm_tools`.
- **Key deps:** httpx[socks], pydantic v2, typer, rich, websocket-client, platformdirs, **fastmcp>=2,<5**, pyyaml, tomlkit, questionary, keyring, cryptography, filelock.
- **Uninstall** removes `~/.notebooklm-mcp-cli`; `nlm setup remove <tool>` cleans MCP configs.
- **Setup wizard** (`nlm setup`) auto-configures Claude Code, Claude Desktop (regular & Relay/3P), Codex CLI/ChatGPT desktop, Gemini CLI, Cursor, Windsurf, Cline, Antigravity, GitHub Copilot (VS Code), OpenCode; installs bundled "skill" for those plus Hermes and OpenClaw; backs up every file it touches to `~/.notebooklm-mcp-cli/backups/`; refuses to edit Claude Desktop configs while the app is running. `nlm skill package` produces `~/Downloads/nlm-skill.zip` for claude.ai upload.

---

## 10. Evidence Appendix

### 10.1 URLs fetched during this investigation

- `https://api.github.com/repos/jacob-bd/gemini-notebook-mcp-cli` → HTTP 403 (rate limit); `.../git/trees/HEAD?recursive=1` → 403
- `https://raw.githubusercontent.com/jacob-bd/gemini-notebook-mcp-cli/HEAD/README.md` → HTTP 200 (803 lines)
- `https://codeload.github.com/jacob-bd/gemini-notebook-mcp-cli/tar.gz/refs/heads/main` → 1,280,549 bytes gzip; 430 files; extracted to `/home/z/my-project/research/repo-snapshot/src/`
- Rendered pages via WebFetch: repo root (stars/forks/commits), `/releases` (v0.17.0 latest, 2026-12-09), `/issues` (0 open, 5 PRs)

### 10.2 Key files (paths relative to repo root)

| File                                                                                                                | Role                                                                                            |
| ------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `pyproject.toml`                                                                                                    | deps, entry points, version 0.17.0                                                              |
| `src/notebooklm_tools/core/base.py`                                                                                 | BaseClient: batchexecute URL, 60+ RPC IDs, request builder, 3-layer auth recovery, retry policy |
| `src/notebooklm_tools/core/client.py`                                                                               | NotebookLMClient + 12 mixins                                                                    |
| `src/notebooklm_tools/core/constants.py`                                                                            | every integer enum for studio/audio/video/comic/label/share codes                               |
| `src/notebooklm_tools/core/conversation.py`                                                                         | streaming query, citation extraction, conversation cache                                        |
| `src/notebooklm_tools/core/sources.py`                                                                              | URL/text/Drive/file sources, resumable upload                                                   |
| `src/notebooklm_tools/core/studio.py`                                                                               | all artifact creation/poll/revise/delete                                                        |
| `src/notebooklm_tools/core/auth.py`                                                                                 | REQUIRED_COOKIES, CSRF/session regexes, profiles, AuthManager                                   |
| `src/notebooklm_tools/core/credential_store.py`                                                                     | AES-256-GCM + keyring protected storage                                                         |
| `src/notebooklm_tools/utils/cdp.py`                                                                                 | raw CDP login/headless auth (~2,300 lines)                                                      |
| `src/notebooklm_tools/utils/firefox.py`                                                                             | cookies.sqlite-based Firefox login                                                              |
| `src/notebooklm_tools/mcp/server.py`                                                                                | FastMCP server, transports, security guard                                                      |
| `src/notebooklm_tools/mcp/tools/*.py`                                                                               | 55 tools                                                                                        |
| `src/notebooklm_tools/mcp/tool_groups.py`                                                                           | env-based tool gating, 14 groups                                                                |
| `src/notebooklm_tools/services/cross_notebook.py`, `pipeline.py`, `batch.py`, `smart_select.py`, `source_search.py` | fan-out/automation services                                                                     |
| `desktop-extension/manifest.json`, `run_server.py`                                                                  | Claude Desktop .mcpb                                                                            |
| `docs/API_REFERENCE.md`                                                                                             | reverse-engineering bible with captured request/response payloads                               |
| `docs/KNOWN_ISSUES.md`                                                                                              | fragility catalogue                                                                             |
| `CHANGELOG.md`                                                                                                      | release history                                                                                 |

### 10.3 Short verbatim quotes (each ≤10 lines)

1. **Endpoint** — `core/base.py:233-236`:

```python
def _get_batchexecute_url(self) -> str:
    if self._is_enterprise():
        return f"{self._get_base_url()}{self._get_enterprise_prefix()}/_/CloudNotebookLmUi/data/batchexecute"
    return f"{self._get_base_url()}/_/LabsTailwindUi/data/batchexecute"
```

2. **Streaming query endpoint** — `core/base.py:444`:

```python
QUERY_ENDPOINT = "/_/LabsTailwindUi/data/google.internal.labs.tailwind.orchestration.v1.LabsTailwindOrchestrationService/GenerateFreeFormStreamed"
```

3. **Auth requirements** — `core/auth.py:438`:

```python
REQUIRED_COOKIES = ["SID", "HSID", "SSID", "APISID", "SAPISID"]
```

4. **CSRF scraping** — `core/auth.py:378-386`:

```python
def extract_csrf_from_page_source(html: str) -> str | None:
    """Extract CSRF token from page HTML.
    The token is stored in WIZ_global_data.SNlM0e or similar structures."""
    match = re.search(r'"SNlM0e":"([^"]+)"', html)
    return match.group(1) if match else None
```

5. **RPC IDs sample** — `core/base.py:262-273`:

```python
RPC_LIST_NOTEBOOKS = "wXbhsf"
RPC_CREATE_NOTEBOOK = "CCqFvf"
RPC_DELETE_NOTEBOOK = "WWINqb"
RPC_ADD_SOURCE = "izAoDd"  # Used for URL, text, and Drive sources (legacy)
RPC_ADD_SOURCE_V2 = "ozz5Z"  # URL source addition (new rollout, issue #121)
RPC_ADD_SOURCE_FILE = "o4cbdc"  # Register file for resumable upload
```

6. **Hot-patch for rotated IDs** — `core/base.py:116-120`:

```python
def load_rpc_overrides() -> dict[str, str]:
    """Load runtime RPC-ID overrides from NOTEBOOKLM_RPC_OVERRIDES.
    Lets users hot-patch rotated batchexecute method IDs without a release."""
```

7. **MCP transports** — `mcp/server.py:139-141`:

```python
    Supports multiple transports:
    - stdio (default): For desktop apps like Claude Desktop
    - http: Streamable HTTP for network access
    - sse: Legacy SSE transport (backwards compatibility)
```

8. **MCP server security guard** — `mcp/server.py:274-278`:

```python
                print(
                    f"SECURITY ERROR: Refusing to bind to non-loopback address '{args.host}'.\n"
                    "There is no built-in authentication — binding externally exposes\n"
                    "your Google cookies to anyone on the network.\n\n"
```

9. **Protected storage** — `core/credential_store.py:3`:

```python
Manages OS-backed encryption keys and AES-256-GCM encrypted credential files.
```

10. **Browser-backed RPC transport** — `core/cdp_transport.py:1-6`:

```python
"""Experimental browser-backed RPC transport.
This module keeps the CDP implementation small and opt-in. It executes the
same form POSTs that the httpx transport builds, but sends them through
``fetch`` inside the saved NotebookLM browser profile so Chrome supplies the
current browser-bound cookies."""
```

11. **Citation provenance** — `core/conversation.py:1070-1074`:

```python
        The source passages are at type_info[3] (i.e. first_elem[4][3]).
        Each passage entry: [["passage_id"], [null, null, confidence, ..., text_passages, [[["SOURCE_ID"], ...]], ...]]
        The parent source ID is at passage[1][5][0][0][0].
        The cited text passages are at passage[1][4].
        Citations in the answer text are 1-indexed into this array.
```

12. **Resumable upload provenance** — `core/sources.py:15`:

```python
HTTP resumable upload implementation adapted from notebooklm-py.
```

### 10.4 Methodological notes

- The GitHub REST API was rate-limited from this IP (403), so repo stars/commits/issues counts come from rendered pages (UNVERIFIED) while ALL code claims come from the full `main`-branch tarball (VERIFIED).
- One operational hazard observed: running Python with `cwd` inside the snapshot failed because the repo's `mcp/tools/collections.py` shadows the stdlib `collections` module on `sys.path` — extraction scripts were run with `python3 -I` from a neutral directory.
- Version cross-check: `pyproject.toml` 0.17.0 == `__init__.py` 0.17.0 == latest release v0.17.0 == CHANGELOG `[0.17.0] - 2026-12-08`. Consistent.
