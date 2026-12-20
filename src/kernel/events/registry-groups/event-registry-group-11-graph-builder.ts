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
    GRAPH_BUILDER_GENERATION_FAILED: event(
        'graph-builder:generation:failed',
        z.object({ requestId: z.string(), reason: z.string() }),
    ),
} as const;
