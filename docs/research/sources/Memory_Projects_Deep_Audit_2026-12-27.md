# Memory Systems — deeper source audit: Hindsight, MemPalace, Cognee

**Date:** 2026-12-27  
**Scope:** selected implementation/configuration files and upstream docs from the three repositories. No project was installed or executed. No performance benchmark, security penetration test or Windows compatibility test was performed.

## Executive result

The three projects have materially different fit:

| Project | Default/local storage reality | Important cost or constraint | SuperAgents OS disposition |
|---|---|---|---|
| Hindsight 1.4.1 | PostgreSQL + pgvector; local embedded mode starts a separate pg0 PostgreSQL daemon | Python >=3.11, separate background process, DB lifecycle, PostgreSQL/pgvector are core | Do not adopt as dependency; borrow retain/recall/reflect and session concepts |
| MemPalace 3.13.0 | Embedded local ChromaDB by default; optional built-in SQLite exact-vector backend | Python package, ONNX embedding model ~300 MB, Chroma and native/vector stack; SQLite exact search scans collection | Strong reference for verbatim episode archive, provenance and storage adapter design; no direct runtime adoption yet |
| Cognee 1.6.19 | Default relational SQLite + graph Ladybug + vector LanceDB | Broad Python stack (LiteLLM, FastAPI, ONNX/fastembed, LanceDB/Pylance, graph engine); substantial dependency/footprint risk | Most interesting for data lifecycle and graph/vector coordination; prototype only in isolated environment, not production dependency |

**Correction to the earlier first-pass note:** Cognee's current default configuration is not PostgreSQL. The source config files set SQLite, Ladybug and LanceDB as defaults. PostgreSQL/Neo4j are optional providers/profiles. The earlier statement that its database dependencies needed investigation was correct, but treating PostgreSQL as a likely default would be misleading.

## 1. Hindsight

### Source evidence

- Current all-in-one package inspected: `hindsight-all/pyproject.toml`, version 1.4.1, Python >=3.11.
- `hindsight/embedded.py` describes `HindsightEmbedded` as a client that automatically starts and manages a profile-specific daemon on first use.
- The embedded client documentation says profile data is stored under `~/.pg0/instances/hindsight-embed-{profile}/`.
- `hindsight_api/pg0.py` instantiates `Pg0`, starts a PostgreSQL server, obtains a connection URI and can stop the server.
- `hindsight-docs/docs/developer/storage.md` explicitly says PostgreSQL is the primary storage backend, using pgvector for vector search, PostgreSQL full-text search, JSONB and recursive CTEs. It says Hindsight deliberately has no generic storage abstraction.
- The same storage documentation says local development starts embedded pg0 PostgreSQL automatically; production requires PostgreSQL 15+ and pgvector 0.5+.
- The package's local-LLM extra supports local inference providers, but this does not remove the PostgreSQL storage requirement.

### Assessment

Hindsight's embedded mode means "managed local PostgreSQL daemon", not "lightweight embedded database inside a browser app". It adds a Python daemon/process and a PostgreSQL/pgvector storage engine. That is incompatible with the SuperAgents OS preference to avoid PostgreSQL and mandatory background services, especially on the low-resource Windows target.

**Decision:** do not integrate Hindsight as a runtime dependency. Retain as a conceptual reference for the separation of Retain / Recall / Reflect, mental models and session ingestion. Its data lifecycle and API semantics may inform OS-native services.

Primary sources:
- https://github.com/hindsightai/hindsight
- https://github.com/hindsightai/hindsight/blob/main/hindsight-docs/docs/developer/storage.md
- https://github.com/hindsightai/hindsight/blob/main/hindsight-all/hindsight/embedded.py
- https://github.com/hindsightai/hindsight/blob/main/hindsight-api-slim/hindsight_api/pg0.py

## 2. MemPalace

### Source evidence

- Current package metadata inspected: version 3.13.0, MIT, Python >=3.10.
- Core dependencies include ChromaDB, PyYAML, Hugging Face Hub, tokenizers and NumPy.
- The README/configuration docs say ChromaDB is the default local embedded backend; no server is required for the default mode.
- The project also includes a built-in `sqlite_exact` backend. Its source stores float32 vector blobs in SQLite and performs exact cosine similarity over the matching collection. The backend source explicitly describes this as a correctness/small-palace backend, not a high-throughput ANN backend.
- The documented default multilingual EmbeddingGemma model is approximately 300 MB and is lazy-downloaded on first use. A smaller English-only MiniLM option is documented at about 30 MB.
- The backend configuration supports Chroma, sqlite_exact, rust_exact, Milvus, Qdrant and pgvector; network/server backends are opt-in.
- The Chroma backend explicitly disables anonymized telemetry and pins the local API implementation to prevent an ambient environment variable or project-local `.env` from redirecting reads/writes to a remote Chroma server.
- The repository contains conversation-mining and hook integration code; the raw conversation/episode model is useful as a provenance reference.

### Assessment

MemPalace is the closest match to the "preserve original episode, then derive searchable/indexed views" principle. Its default is genuinely local and does not require PostgreSQL. However:
- it is a Python/Chroma application, not a TypeScript/IndexedDB browser-native library;
- its default multilingual embedding model is large for the weak target PC;
- SQLite exact vector search scales linearly with the number of stored vectors and is not a replacement for ANN at scale;
- Chroma is a separate storage engine with its own database files and operational behavior;
- no performance numbers have been measured on the target hardware.

**Decision:** study its episode schema, source metadata, deduplication, safe local backend configuration, and hook architecture. Do not embed the full MemPalace runtime into SuperAgents OS. A small sample benchmark may be worthwhile later, but only in an isolated test environment and after checking hardware capacity.

Primary sources:
- https://github.com/MemPalace/mempalace
- https://mempalaceofficial.com/guide/configuration
- https://github.com/MemPalace/mempalace/blob/develop/mempalace/backends/sqlite_exact.py
- https://github.com/MemPalace/mempalace/blob/develop/mempalace/backends/chroma.py
- https://github.com/MemPalace/mempalace/blob/develop/pyproject.toml

## 3. Cognee

### Source evidence: defaults

Inspected files:
- `cognee/infrastructure/databases/relational/config.py`
- `cognee/infrastructure/databases/graph/config.py`
- `cognee/infrastructure/databases/vector/config.py`
- `pyproject.toml`
- `.agents/skills/cognee-forget/SKILL.md`
- `.agents/skills/cognee-recall/SKILL.md`
- `.agents/skills/cognee-docker/SKILL.md`

The current source defaults are:
- relational database provider: **SQLite** (`db_provider = "sqlite"`);
- graph database provider: **Ladybug** (`graph_database_provider = "ladybug"`);
- vector database provider: **LanceDB** (`vector_db_provider = "lancedb"`).

Graph config also supports Kuzu, PostgreSQL, Neo4j and Turso paths; vector config supports pgvector and Turso alternatives. The Docker documentation presents PostgreSQL and Neo4j as optional compose profiles, not required for the minimal local API example.

The package metadata (1.6.19) includes a broad dependency stack: SQLAlchemy/aiosqlite, LiteLLM, FastAPI, LanceDB, Pylance, FastEmbed/ONNX Runtime, graph database packages, PDF/HTML parsing, cryptography, and many integration-related dependencies. The package declares Windows in its classifiers. That confirms declared support, not measured performance on low-end Windows hardware.

### Forgetting and provenance

The upstream `cognee-forget` skill documents one `forget()` API with materially different deletion modes:
- deleting one document removes that document and its memory, while shared entities remain if other documents reference them;
- deleting a whole dataset removes the dataset, data rows, graph/vector stores, attributed sessions and staging data;
- `memory_only=True` removes derived graph/vector/session memory but preserves raw files and data rows for later re-processing;
- `clean_history=True` can remove the caller's own recorded search history;
- deletion is irreversible and the documented agent workflow is find → read → confirm → delete.

The same instructions warn that a non-existent document ID can return success while deleting nothing, so a caller must obtain IDs from the exact dataset listing and verify after deletion.

The recall skill documents source tags, dataset scoping, hybrid graph/chunk retrieval, temporal search, and the fact that session/trace search is keyword-based rather than embedding-based.

### Assessment

Cognee is more interesting than the earlier quick note suggested:
- it can use a local SQLite + Ladybug + LanceDB configuration without PostgreSQL;
- its data lifecycle explicitly distinguishes raw source documents from derived memory;
- it has a first-class forget operation and provenance-oriented retrieval features;
- its local embedding path can use FastEmbed/ONNX.

But its Python dependency surface is broad and includes multiple database engines, model libraries and an API server. Its local CPU support does not establish acceptable latency or memory use on the target PC. The full framework would be a significant addition to the current browser-first architecture.

**Decision:** do not adopt Cognee as a core dependency. It is the best candidate of these three for a tightly scoped isolated experiment around ingestion → graph extraction → recall → forget, using only local defaults. First measure install size, peak RAM, CPU time, disk growth, Windows stability and data deletion behavior. Keep the experiment separate from the OS runtime.

Primary sources:
- https://github.com/topoteretes/cognee
- https://github.com/topoteretes/cognee/blob/main/cognee/infrastructure/databases/relational/config.py
- https://github.com/topoteretes/cognee/blob/main/cognee/infrastructure/databases/graph/config.py
- https://github.com/topoteretes/cognee/blob/main/cognee/infrastructure/databases/vector/config.py
- https://github.com/topoteretes/cognee/blob/main/.agents/skills/cognee-forget/SKILL.md
- https://github.com/topoteretes/cognee/blob/main/.agents/skills/cognee-recall/SKILL.md

## Comparative conclusions for SuperAgents OS

### What is worth transferring conceptually

1. **Immutable episode layer:** preserve source conversations/documents verbatim and separately store normalized facts, summaries and embeddings. Never make the summary the only surviving copy.
2. **Explicit provenance:** every extracted fact should retain source document, source span/message, timestamp, extractor/agent identity, and transformation version.
3. **Memory lifecycle separation:** raw-source deletion, derived-index deletion, archival, and re-indexing are distinct operations. Document lifecycle status must not be confused with destructive deletion.
4. **Temporal fact model:** retain when a fact was observed and when it is believed to be valid; updates should supersede prior claims, not erase history.
5. **Scoped recall:** query only the relevant agent, project, task or collection unless broader access is explicitly intended.
6. **Evidence-backed reflection:** a model-generated reflection is a proposal. Store tool/test outputs separately and require review before promoting a lesson into canonical knowledge.

### What should not be transferred

- Hindsight's PostgreSQL/pgvector + daemon architecture.
- MemPalace's full Python/Chroma runtime as a mandatory OS dependency.
- Cognee's full framework and its large integration/dependency graph as a core runtime.
- Any automatic cross-agent sharing without identity, scope and provenance boundaries.
- Destructive forget operations triggered solely by an LLM guess.

## Recommended next step

Design an OS-native **Memory Evidence Contract** using existing Dexie/IndexedDB and the Dev Hub's Inbox → Review → Vault path. Keep the first version to data structures and read-only adapters:
- `EpisodeRecord` — immutable source capture;
- `MemoryFact` — extracted claim with source pointer and validity interval;
- `MemoryRelation` — typed relation with provenance;
- `MemoryProposal` — proposed add/update/supersede/retract operation;
- `MemoryReview` — criterion-based decision;
- `MemoryIndexState` — derived index version/status.

Do not introduce a new database or service. Validate the contract against the existing Dexie schema and current memory services before implementing any migration.
