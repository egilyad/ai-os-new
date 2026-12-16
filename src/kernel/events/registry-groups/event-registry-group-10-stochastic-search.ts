import { z } from 'zod';

function event<N extends string, S extends z.ZodType>(name: N, schema: S) {
    return { name, schema } as const;
}

export const EVENT_REGISTRY_GROUP_10 = {
    STOCHASTIC_SEARCH_UPDATED: event(
        'stochastic-search:updated',
        z.object({ researchId: z.string() }),
    ),
} as const;
