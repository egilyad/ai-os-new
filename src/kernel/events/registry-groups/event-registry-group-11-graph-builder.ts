import { z } from 'zod';

function event<N extends string, S extends z.ZodType>(name: N, schema: S) {
    return { name, schema } as const;
}

/** AI Graph Builder domain events. */
export const EVENT_REGISTRY_GROUP_11 = {
    GRAPH_BUILDER_CREATED: event(
        'graph-builder:created',
        z.object({ graphId: z.string(), title: z.string(), nodeCount: z.number() }),
    ),
    GRAPH_BUILDER_UPDATED: event(
        'graph-builder:updated',
        z.object({ graphId: z.string(), version: z.number(), nodeCount: z.number() }),
    ),
    GRAPH_BUILDER_DELETED: event(
        'graph-builder:deleted',
        z.object({ graphId: z.string() }),
    ),
    GRAPH_BUILDER_GENERATION_STARTED: event(
        'graph-builder:generation:started',
        z.object({ requestId: z.string(), promptLength: z.number() }),
    ),
    GRAPH_BUILDER_GENERATION_COMPLETED: event(
        'graph-builder:generation:completed',
        z.object({ requestId: z.string(), graphId: z.string(), nodeCount: z.number() }),
    ),
    GRAPH_BUILDER_AUTO_EXPAND_STARTED: event(
        'graph-builder:auto-expand:started',
        z.object({ runId: z.string(), graphId: z.string(), maxSteps: z.number(), maxDepth: z.number() }),
    ),
    GRAPH_BUILDER_AUTO_EXPAND_STEP: event(
        'graph-builder:auto-expand:step',
        z.object({ runId: z.string(), graphId: z.string(), step: z.number(), nodeId: z.string(), added: z.number(), nodeCount: z.number() }),
    ),
    GRAPH_BUILDER_AUTO_EXPAND_FINISHED: event(
        'graph-builder:auto-expand:finished',
        z.object({ runId: z.string(), graphId: z.string(), status: z.enum(['completed', 'stopped', 'failed']), stepsCompleted: z.number(), nodesAdded: z.number(), reason: z.string().optional() }),
    ),
    GRAPH_BUILDER_AUTO_EXPAND_PREVIEWED: event(
        'graph-builder:auto-expand:previewed',
        z.object({ runId: z.string(), graphId: z.string(), baseVersion: z.number(), stepsPlanned: z.number(), nodesProposed: z.number() }),
    ),
    GRAPH_BUILDER_AUTO_EXPAND_ACCEPTED: event(
        'graph-builder:auto-expand:accepted',
        z.object({ graphId: z.string(), version: z.number(), nodesAdded: z.number(), undoToken: z.string() }),
    ),
    GRAPH_BUILDER_AUTO_EXPAND_UNDONE: event(
        'graph-builder:auto-expand:undone',
        z.object({ graphId: z.string(), version: z.number(), nodesRemoved: z.number(), undoToken: z.string() }),
    ),
    GRAPH_BUILDER_GENERATION_FAILED: event(
        'graph-builder:generation:failed',
        z.object({ requestId: z.string(), reason: z.string() }),
    ),
    GRAPH_BUILDER_VERSION_RESTORED: event(
        'graph-builder:version:restored',
        z.object({ graphId: z.string(), version: z.number(), restoredFromVersion: z.number() }),
    ),
    GRAPH_BUILDER_MEMORY_INDEXED: event(
        'graph-builder:memory:indexed',
        z.object({ graphId: z.string(), version: z.number(), nodesIndexed: z.number() }),
    ),
    GRAPH_BUILDER_EXPORT_REQUESTED: event(
        'graph-builder:export:requested',
        z.object({ graphId: z.string(), format: z.enum(['json', 'markdown', 'png']) }),
    ),
    GRAPH_BUILDER_SOURCE_MERGED: event(
        'graph-builder:source:merged',
        z.object({ targetGraphId: z.string(), sourceKind: z.enum(['youtube', 'url', 'pdf', 'image']), sourceRef: z.string(), version: z.number(), nodesAdded: z.number() }),
    ),
    GRAPH_BUILDER_SOURCE_INGEST_STARTED: event(
        'graph-builder:source-ingest:started',
        z.object({ requestId: z.string(), kind: z.enum(['youtube', 'url', 'pdf', 'image']), sourceRef: z.string() }),
    ),
    GRAPH_BUILDER_SOURCE_INGEST_COMPLETED: event(
        'graph-builder:source-ingest:completed',
        z.object({ requestId: z.string(), graphId: z.string(), kind: z.enum(['youtube', 'url', 'pdf', 'image']), nodeCount: z.number() }),
    ),
    GRAPH_BUILDER_SOURCE_INGEST_FAILED: event(
        'graph-builder:source-ingest:failed',
        z.object({ requestId: z.string(), kind: z.enum(['youtube', 'url', 'pdf', 'image']), reason: z.string() }),
    ),
} as const;
