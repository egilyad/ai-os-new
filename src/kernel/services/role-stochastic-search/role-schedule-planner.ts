import { stableHash } from '../../utils/hash';

export type ScheduleMode =
    | 'round_robin'
    | 'balanced_interleaved'
    | 'sequential'
    | 'random_seeded';

export interface RoleScheduleConfig {
    roleIds: string[];
    totalRuns: number;
    scheduleMode: ScheduleMode;
    repeatsPerRole?: number[];
    randomSeed?: number;
    includeBaselineRun?: boolean;
}

export interface ScheduleSlot {
    slotSeq: number;
    roleId: string | null;
}

export interface ScheduleSnapshot {
    slots: readonly ScheduleSlot[];
    builtFrom: Readonly<{
        roleIds: readonly string[];
        totalRuns: number;
        scheduleMode: ScheduleMode;
        repeatsPerRole?: readonly number[];
        randomSeed?: number;
    }>;
    /** Deterministic non-cryptographic fingerprint for resume integrity checks. */
    configHash: string;
}

export class ScheduleValidationError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'ScheduleValidationError';
    }
}

function validateConfig(config: RoleScheduleConfig): void {
    if (!Array.isArray(config.roleIds) || config.roleIds.length < 2 || config.roleIds.length > 12) {
        throw new ScheduleValidationError('Select between 2 and 12 roles.');
    }
    if (config.roleIds.some((id) => typeof id !== 'string' || !id.trim())) {
        throw new ScheduleValidationError('Every role must have a non-empty id.');
    }
    if (new Set(config.roleIds).size !== config.roleIds.length) {
        throw new ScheduleValidationError('Role ids must be unique.');
    }
    if (!Number.isInteger(config.totalRuns) || config.totalRuns < 1 || config.totalRuns > 200) {
        throw new ScheduleValidationError('totalRuns must be an integer between 1 and 200.');
    }
    if (config.roleIds.length > config.totalRuns) {
        throw new ScheduleValidationError('The number of selected roles cannot exceed totalRuns.');
    }

    if (config.scheduleMode === 'sequential') {
        const repeats = config.repeatsPerRole;
        if (!repeats || repeats.length !== config.roleIds.length) {
            throw new ScheduleValidationError('Sequential mode requires one repeat count per role.');
        }
        if (repeats.some((count) => !Number.isInteger(count) || count < 1)) {
            throw new ScheduleValidationError('Every selected role must have at least one sequential run.');
        }
        if (repeats.reduce((sum, count) => sum + count, 0) !== config.totalRuns) {
            throw new ScheduleValidationError('Sequential repeat counts must sum to totalRuns.');
        }
    } else if (config.repeatsPerRole !== undefined) {
        throw new ScheduleValidationError('repeatsPerRole is only valid in sequential mode.');
    }

    if (
        config.scheduleMode === 'random_seeded' &&
        (typeof config.randomSeed !== 'number' || !Number.isSafeInteger(config.randomSeed))
    ) {
        throw new ScheduleValidationError('random_seeded mode requires a safe integer randomSeed.');
    }
}

function seededRandom(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) | 0;
        let value = state;
        value = Math.imul(value ^ (value >>> 15), value | 1);
        value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
        return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
}

function buildRoleSequence(config: RoleScheduleConfig): string[] {
    const { roleIds, totalRuns, scheduleMode } = config;

    if (scheduleMode === 'sequential') {
        return roleIds.flatMap((roleId, index) =>
            Array.from({ length: config.repeatsPerRole![index] }, () => roleId),
        );
    }

    if (scheduleMode === 'random_seeded') {
        const random = seededRandom(config.randomSeed!);
        return Array.from(
            { length: totalRuns },
            () => roleIds[Math.floor(random() * roleIds.length)],
        );
    }

    // round_robin is the specified roleIds[i mod k] sequence.
    // balanced_interleaved uses the same cycle with the specified remainder
    // rule: the first N mod k roles receive one additional run.
    const quotas = roleIds.map((_, index) =>
        Math.floor(totalRuns / roleIds.length) + (index < totalRuns % roleIds.length ? 1 : 0),
    );
    const used = roleIds.map(() => 0);
    const sequence: string[] = [];

    while (sequence.length < totalRuns) {
        for (let index = 0; index < roleIds.length; index += 1) {
            if (used[index] < quotas[index]) {
                sequence.push(roleIds[index]);
                used[index] += 1;
            }
        }
    }

    return sequence;
}

function fingerprint(builtFrom: ScheduleSnapshot['builtFrom'], slots: readonly ScheduleSlot[]): string {
    const value = JSON.stringify({ builtFrom, slots });
    const hash = Math.floor(stableHash(value) * 0x1_0000_0000);
    return `fnv1a32-${hash.toString(16).padStart(8, '0')}`;
}

/** Pure deterministic planner for the role dimension of an experiment. */
export class RoleSchedulePlanner {
    build(config: RoleScheduleConfig): ScheduleSnapshot {
        validateConfig(config);

        const roleIds = Object.freeze([...config.roleIds]);
        const repeatsPerRole = config.repeatsPerRole
            ? Object.freeze([...config.repeatsPerRole])
            : undefined;
        const builtFrom = Object.freeze({
            roleIds,
            totalRuns: config.totalRuns,
            scheduleMode: config.scheduleMode,
            ...(repeatsPerRole ? { repeatsPerRole } : {}),
            ...(config.randomSeed !== undefined ? { randomSeed: config.randomSeed } : {}),
        });

        const roleSequence = buildRoleSequence(config);
        const slots: ScheduleSlot[] = roleSequence.map((roleId, index) =>
            Object.freeze({ slotSeq: index + 1, roleId }),
        );
        if (config.includeBaselineRun) {
            slots.push(Object.freeze({ slotSeq: slots.length + 1, roleId: null }));
        }

        const frozenSlots = Object.freeze(slots);
        return Object.freeze({
            slots: frozenSlots,
            builtFrom,
            configHash: fingerprint(builtFrom, frozenSlots),
        });
    }

    recalcAndCompare(config: RoleScheduleConfig, snapshot: ScheduleSnapshot): 'match' | 'mismatch' {
        try {
            const recalculated = this.build(config);
            return JSON.stringify(recalculated) === JSON.stringify(snapshot) ? 'match' : 'mismatch';
        } catch {
            return 'mismatch';
        }
    }
}
