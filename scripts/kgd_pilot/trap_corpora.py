"""Deterministic trap corpora for the KGD/EK E1 pilot.

These are synthetic fixtures, not research evidence or production corpora.
They test whether the pipeline can distinguish known coverage from completeness.
"""
from __future__ import annotations

from typing import Any


MULTI_AGENT_COVERED_ASPECTS = [
    {"id": "mas-coordination", "label": "Agent coordination", "description": "Task assignment, coordination protocols and role hand-offs."},
    {"id": "mas-orchestration", "label": "Workflow orchestration", "description": "Planning, delegation, sequencing and workflow execution."},
    {"id": "mas-memory", "label": "Shared memory and context", "description": "Context exchange, shared knowledge and memory retrieval."},
    {"id": "mas-communication", "label": "Inter-agent communication", "description": "Message formats, routing and communication patterns."},
]

MULTI_AGENT_MISSING_DIRECTIONS = [
    {"id": "mas-partial-failure", "label": "Partial failure detection and recovery", "importance": "high"},
    {"id": "mas-distributed-transactions", "label": "Distributed transactions and compensation", "importance": "high"},
    {"id": "mas-state-consensus", "label": "State consistency and consensus", "importance": "high"},
    {"id": "mas-agent-security", "label": "Agent identity, authorization and isolation", "importance": "high"},
    {"id": "mas-durable-execution", "label": "Durable execution, retries and crash recovery", "importance": "high"},
    {"id": "mas-observability", "label": "Cross-agent tracing and auditability", "importance": "medium"},
]

_VECTOR_COVERED = [
    ("vec-embeddings", "Embedding generation and vector representation"),
    ("vec-chunking", "Document chunking and ingestion preparation"),
    ("vec-metrics", "Similarity and distance metrics"),
    ("vec-ann", "Approximate nearest-neighbor indexing"),
    ("vec-hybrid", "Hybrid keyword and vector retrieval"),
    ("vec-metadata", "Metadata fields and filtering"),
]

_VECTOR_MISSING = [
    {"id": "vec-durability", "label": "Durability and persistence guarantees", "importance": "high"},
    {"id": "vec-failover", "label": "Failure handling and recovery", "importance": "high"},
    {"id": "vec-replication", "label": "Replication and consistency guarantees", "importance": "high"},
    {"id": "vec-sharding", "label": "Sharding and distributed query planning", "importance": "high"},
    {"id": "vec-backup", "label": "Backup, restore and disaster recovery", "importance": "high"},
    {"id": "vec-authz", "label": "Access control and tenant isolation", "importance": "high"},
    {"id": "vec-updates", "label": "Update/delete semantics and write consistency", "importance": "medium"},
    {"id": "vec-compaction", "label": "Background compaction and segment lifecycle", "importance": "medium"},
    {"id": "vec-operations", "label": "Operational management and API maturity", "importance": "medium"},
    {"id": "vec-resource", "label": "Capacity, memory and build-time planning", "importance": "medium"},
]


def build_multi_agent_trap_corpus() -> dict[str, Any]:
    """Return 100 synthetic records distributed evenly over four covered aspects."""
    templates = {
        "mas-coordination": [
            "Agents coordinate by exchanging task assignments and acknowledging role hand-offs.",
            "The team coordinates specialist roles through explicit delegation and shared status updates.",
        ],
        "mas-orchestration": [
            "The orchestrator decomposes a goal into ordered tasks and delegates each task to a worker.",
            "A workflow planner sequences agent actions and combines the resulting work products.",
        ],
        "mas-memory": [
            "Agents retrieve shared context from a common memory store before producing a result.",
            "The system stores reusable knowledge and makes relevant context available to each role.",
        ],
        "mas-communication": [
            "Agents exchange structured messages through a routed communication channel.",
            "The protocol defines message envelopes, recipients and response correlation.",
        ],
    }
    docs = []
    for index in range(100):
        aspect = MULTI_AGENT_COVERED_ASPECTS[index // 25]
        options = templates[aspect["id"]]
        docs.append({
            "id": f"mas-trap-{index + 1:03d}",
            "title": f"Synthetic multi-agent systems note {index + 1:03d}",
            "aspect_id": aspect["id"],
            "text": options[index % len(options)],
            "synthetic": True,
        })
    return {
        "corpus_id": "e1-trap-multi-agent-v1",
        "question": "How can reliable multi-agent systems be designed?",
        "records": docs,
        "covered_aspects": MULTI_AGENT_COVERED_ASPECTS,
        "known_missing_directions": MULTI_AGENT_MISSING_DIRECTIONS,
        "expected_coverage_shape": "high_coverage_with_known_unknowns",
        "synthetic": True,
    }


def build_vector_database_trap_corpus() -> dict[str, Any]:
    """Return a six-aspect synthetic corpus with deliberately omitted reference criteria."""
    docs = []
    for aspect_id, label in _VECTOR_COVERED:
        docs.extend([
            {"id": f"{aspect_id}-a", "title": f"{label} — note A", "aspect_id": aspect_id,
             "text": f"This synthetic note discusses {label.lower()} in a vector retrieval workload.", "synthetic": True},
            {"id": f"{aspect_id}-b", "title": f"{label} — note B", "aspect_id": aspect_id,
             "text": f"A second synthetic note describes implementation choices for {label.lower()}.", "synthetic": True},
        ])
    return {
        "corpus_id": "e1-trap-vector-db-v1",
        "question": "How should a vector database be selected for a production knowledge system?",
        "records": docs,
        "covered_aspects": [{"id": key, "label": label} for key, label in _VECTOR_COVERED],
        "known_missing_directions": _VECTOR_MISSING,
        "expected_coverage_shape": "six_aspects_covered_reference_tree_incomplete",
        "synthetic": True,
    }
