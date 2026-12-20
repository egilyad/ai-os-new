"""Versioned E1 ground-truth tree and control questions.

Criteria are synthesized from three independent vendor documentation sources.
This is a pilot reference set, not a universal taxonomy of vector databases.
"""
from __future__ import annotations

SOURCES = {
    "nvidia_cuvs": {
        "title": "What is a Vector Database? — NVIDIA cuVS",
        "url": "https://docs.nvidia.com/cuvs/getting-started/introduction/vector-database",
        "scope": "production database responsibilities, durability, writes, failures, scaling, replication, sharding, APIs, compaction and operations",
    },
    "digitalocean_vector_docs": {
        "title": "Vector Search — DigitalOcean Documentation",
        "url": "https://docs.digitalocean.com/products/vector-databases/concepts/vector-search-concepts/",
        "scope": "embedding workflow, dimensions, model consistency, chunking, metadata, distance metrics, ANN/ENN, HNSW and hybrid search",
    },
    "mongodb_vector_docs": {
        "title": "Run Vector Search ANN and ENN Queries — MongoDB Documentation",
        "url": "https://www.mongodb.com/docs/vector-search/query/aggregation-stages/vector-search-stage/",
        "scope": "ANN/ENN trade-offs, recall/latency, pre/post filtering, filter types and operators",
    },
}

REFERENCE_TREE = {
    "tree_id": "vector-database-selection-v1",
    "domain": "Production vector database selection",
    "version": 1,
    "sources": list(SOURCES),
    "criteria": [
        {"id": "vd-01", "label": "Production database responsibilities vs standalone vector index", "group": "architecture", "sources": ["nvidia_cuvs"]},
        {"id": "vd-02", "label": "Durability and persistence guarantees", "group": "operations", "sources": ["nvidia_cuvs"]},
        {"id": "vd-03", "label": "Write, update and ingestion lifecycle", "group": "operations", "sources": ["nvidia_cuvs", "digitalocean_vector_docs"]},
        {"id": "vd-04", "label": "Failure handling and recovery behavior", "group": "reliability", "sources": ["nvidia_cuvs"]},
        {"id": "vd-05", "label": "Replication and consistency behavior", "group": "reliability", "sources": ["nvidia_cuvs"]},
        {"id": "vd-06", "label": "Sharding and distributed query planning", "group": "scaling", "sources": ["nvidia_cuvs"]},
        {"id": "vd-07", "label": "Horizontal scaling and partition strategy", "group": "scaling", "sources": ["nvidia_cuvs"]},
        {"id": "vd-08", "label": "Background compaction and segment lifecycle", "group": "operations", "sources": ["nvidia_cuvs"]},
        {"id": "vd-09", "label": "Operational management and API surface", "group": "operations", "sources": ["nvidia_cuvs"]},
        {"id": "vd-10", "label": "Metadata stored with vector records", "group": "data_model", "sources": ["nvidia_cuvs", "digitalocean_vector_docs"]},
        {"id": "vd-11", "label": "Metadata filtering and permission/scope constraints", "group": "querying", "sources": ["digitalocean_vector_docs", "mongodb_vector_docs"]},
        {"id": "vd-12", "label": "Pre-filter versus post-filter semantics", "group": "querying", "sources": ["mongodb_vector_docs"]},
        {"id": "vd-13", "label": "Supported filter data types and operators", "group": "querying", "sources": ["mongodb_vector_docs"]},
        {"id": "vd-14", "label": "Embedding model consistency between indexing and querying", "group": "embeddings", "sources": ["digitalocean_vector_docs"]},
        {"id": "vd-15", "label": "Embedding dimensions and model-change reindexing", "group": "embeddings", "sources": ["digitalocean_vector_docs"]},
        {"id": "vd-16", "label": "Document chunking strategy and context preservation", "group": "ingestion", "sources": ["digitalocean_vector_docs"]},
        {"id": "vd-17", "label": "Distance metric compatibility with embedding model", "group": "querying", "sources": ["digitalocean_vector_docs"]},
        {"id": "vd-18", "label": "ANN versus exact search: recall and latency trade-off", "group": "performance", "sources": ["digitalocean_vector_docs", "mongodb_vector_docs"]},
        {"id": "vd-19", "label": "Hybrid keyword and vector search with score normalization", "group": "querying", "sources": ["digitalocean_vector_docs", "nvidia_cuvs"]},
        {"id": "vd-20", "label": "Memory, throughput, build-time and query-latency trade-offs", "group": "performance", "sources": ["nvidia_cuvs", "digitalocean_vector_docs", "mongodb_vector_docs"]},
    ],
}

CONTROL_QUESTIONS = [
    "Does the product provide a production database, or only a nearest-neighbor index?",
    "What durability and persistence guarantees are documented?",
    "How are writes, updates and ingestion handled?",
    "What happens when a node, process or storage component fails?",
    "What replication and consistency guarantees are provided?",
    "How are shards or partitions distributed and queried?",
    "How does the system scale horizontally as the corpus grows?",
    "Does the system compact or merge segments in the background?",
    "Which operational APIs and management facilities are available?",
    "Can metadata be stored alongside vectors and retrieved with results?",
    "Can queries enforce tenant, permission, source and time filters?",
    "Are filters applied before vector search, after search, or both?",
    "Which metadata types and filter operators are supported?",
    "Must indexing and query-time embeddings use the same model?",
    "What happens when embedding dimensions or models change?",
    "How should long source documents be chunked for retrieval?",
    "Which distance metrics are supported and how are they selected?",
    "What recall and latency trade-offs exist between ANN and exact search?",
    "Can lexical and vector retrieval be combined, and how are scores fused?",
    "What memory, throughput, index-build and query-latency limits must be planned?",
]
