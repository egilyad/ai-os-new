import { z } from 'zod';

export const PRESENCE_STATES = [
    'offline',
    'waking',
    'idle',
    'listening',
    'speaking',
    'thinking',
    'working_laptop',
    'researching',
    'reading_docs',
    'observing_debate',
    'creating_artifact',
    'building_graph',
    'waiting_subagents',
    'awaiting_approval',
    'milestone_reached',
    'diagnosing',
] as const;

export const PresenceStateSchema = z.enum(PRESENCE_STATES);
export type PresenceState = z.infer<typeof PresenceStateSchema>;

export const PRESENCE_STATE_PRIORITY: Readonly<Record<PresenceState, number>> = {
    offline: 9,
    awaiting_approval: 9,
    diagnosing: 9,
    milestone_reached: 8,
    listening: 8,
    speaking: 8,
    thinking: 7,
    working_laptop: 6,
    creating_artifact: 6,
    building_graph: 6,
    researching: 5,
    reading_docs: 5,
    observing_debate: 5,
    waiting_subagents: 4,
    waking: 3,
    idle: 1,
};

export const PRESENCE_STATE_MIN_HOLD_MS: Readonly<Partial<Record<PresenceState, number>>> = {
    thinking: 500,
    waking: 500,
    working_laptop: 2_000,
    creating_artifact: 2_000,
    building_graph: 2_000,
    researching: 2_000,
    reading_docs: 2_000,
    observing_debate: 1_000,
    waiting_subagents: 1_000,
};

const signalBase = {
    agentId: z.string().min(1),
    occurredAt: z.number().finite().nonnegative(),
    sourceEvent: z.string().min(1),
    eventId: z.string().min(1).optional(),
    phase: z.string().min(1).optional(),
    reason: z.string().min(1).optional(),
};

export const PresenceSignalSchema = z.discriminatedUnion('kind', [
    z.object({
        ...signalBase,
        kind: z.literal('start'),
        activityId: z.string().min(1),
        state: PresenceStateSchema,
        priority: z.number().int().min(0).max(9),
        minHoldMs: z.number().int().nonnegative().optional(),
    }),
    z.object({
        ...signalBase,
        kind: z.literal('end'),
        activityId: z.string().min(1),
        force: z.boolean().optional(),
    }),
    z.object({
        ...signalBase,
        kind: z.literal('pulse'),
        activityId: z.string().min(1).optional(),
        state: PresenceStateSchema,
        priority: z.number().int().min(0).max(9),
        ttlMs: z.number().int().positive(),
    }),
    z.object({
        ...signalBase,
        kind: z.literal('replace'),
        activityId: z.string().min(1),
        state: PresenceStateSchema,
        priority: z.number().int().min(0).max(9),
        minHoldMs: z.number().int().nonnegative().optional(),
    }),
]);

export type PresenceSignal = z.infer<typeof PresenceSignalSchema>;

export const PresenceSnapshotSchema = z.object({
    agentId: z.string().min(1),
    state: PresenceStateSchema,
    priority: z.number().int().min(0).max(9),
    enteredAt: z.number().finite().nonnegative(),
    lastEventAt: z.number().finite().nonnegative(),
    sourceEvent: z.string().min(1),
    activityId: z.string().min(1).optional(),
    phase: z.string().min(1).optional(),
    reason: z.string().min(1).optional(),
    minHoldUntil: z.number().finite().nonnegative(),
});

export type PresenceSnapshot = z.infer<typeof PresenceSnapshotSchema>;

export const PresenceTransitionSchema = z.object({
    agentId: z.string().min(1),
    from: PresenceStateSchema,
    to: PresenceStateSchema,
    at: z.number().finite().nonnegative(),
    priority: z.number().int().min(0).max(9),
    sourceEvent: z.string().min(1),
    activityId: z.string().min(1).optional(),
    reason: z.string().min(1),
});

export type PresenceTransition = z.infer<typeof PresenceTransitionSchema>;
