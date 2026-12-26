export type ScheduleMode = 'round_robin' | 'balanced_interleaved' | 'sequential' | 'random_seeded';

export interface ScheduleSlot {
    slotSeq: number;
    roleId: string | null;
}


export interface RoleExperimentConfig {
    agentId: string;
    modelId: string;
    providerId: string;
    query: string;
    roleIds: string[];
    totalRuns: number;
    scheduleMode: ScheduleMode;
    repeatsPerRole?: number[];
    randomSeed?: number;
    generation: {
        temperature?: number;
        topP?: number;
        maxOutputTokens: number;
    };
    runner: {
        concurrency: number;
        rpmLimit: number;
        tpmLimit: number;
    };
    includeBaselineRun?: boolean;
    budget: {
        maxTotalTokens: number;
        /** Maximum provider attempts, including explicit retries. Defaults to totalRuns * 2. */
        maxRuns?: number;
        maxInputTokens?: number;
        maxOutputTokens?: number;
    };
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
    configHash: string;
}

export class RoleExperimentConfigError extends Error {
    constructor(readonly issues: string[]) {
        super(issues.join(' '));
        this.name = 'RoleExperimentConfigError';
    }
}

export type FrozenRoleExperimentConfig = Readonly<
    Omit<RoleExperimentConfig, 'roleIds' | 'repeatsPerRole' | 'generation' | 'runner' | 'budget'>
> & {
    readonly roleIds: readonly string[];
    readonly repeatsPerRole?: readonly number[];
    readonly generation: Readonly<RoleExperimentConfig['generation']>;
    readonly runner: Readonly<RoleExperimentConfig['runner']>;
    readonly budget: Readonly<RoleExperimentConfig['budget']>;
};

export function validateRoleExperimentConfig(config: RoleExperimentConfig): void {
    const issues: string[] = [];
    const roleCount = Array.isArray(config.roleIds) ? config.roleIds.length : 0;
    if (
        !['round_robin', 'balanced_interleaved', 'sequential', 'random_seeded'].includes(
            config.scheduleMode,
        )
    ) {
        issues.push('scheduleMode is not supported.');
    }
    const required = [
        ['agentId', config.agentId],
        ['modelId', config.modelId],
        ['providerId', config.providerId],
    ] as const;

    for (const [field, value] of required) {
        if (typeof value !== 'string' || !value.trim()) {
            issues.push(`${field} is required.`);
        }
    }

    if (typeof config.query !== 'string' || !config.query.trim()) {
        issues.push('query is required.');
    } else if (config.query.length > 4000) {
        issues.push('query must not exceed 4000 characters.');
    }

    if (!Array.isArray(config.roleIds) || config.roleIds.length < 2 || config.roleIds.length > 12) {
        issues.push('Select between 2 and 12 roles.');
    } else {
        if (config.roleIds.some((id) => typeof id !== 'string' || !id.trim())) {
            issues.push('Every role id must be non-empty.');
        }
        if (new Set(config.roleIds).size !== config.roleIds.length) {
            issues.push('Role ids must be unique.');
        }
    }

    if (!Number.isInteger(config.totalRuns) || config.totalRuns < 1 || config.totalRuns > 200) {
        issues.push('totalRuns must be an integer between 1 and 200.');
    } else if (Array.isArray(config.roleIds) && config.roleIds.length > config.totalRuns) {
        issues.push('The number of selected roles cannot exceed totalRuns.');
    }

    if (config.scheduleMode === 'sequential') {
        if (
            !Array.isArray(config.repeatsPerRole) ||
            config.repeatsPerRole.length !== roleCount ||
            config.repeatsPerRole.some((count) => !Number.isInteger(count) || count < 1) ||
            config.repeatsPerRole.reduce((sum, count) => sum + count, 0) !== config.totalRuns
        ) {
            issues.push('Sequential repeat counts must be positive integers and sum to totalRuns.');
        }
    } else if (config.repeatsPerRole !== undefined) {
        issues.push('repeatsPerRole is only valid in sequential mode.');
    }

    if (
        config.scheduleMode === 'random_seeded' &&
        (typeof config.randomSeed !== 'number' || !Number.isSafeInteger(config.randomSeed))
    ) {
        issues.push('random_seeded mode requires a safe integer randomSeed.');
    }

    if (
        !Number.isInteger(config.generation?.maxOutputTokens) ||
        config.generation.maxOutputTokens < 1
    ) {
        issues.push('maxOutputTokens must be a positive integer.');
    }
    if (
        config.generation?.temperature !== undefined &&
        (!Number.isFinite(config.generation.temperature) ||
            config.generation.temperature < 0 ||
            config.generation.temperature > 2)
    ) {
        issues.push('temperature must be between 0 and 2.');
    }
    if (
        config.generation?.topP !== undefined &&
        (!Number.isFinite(config.generation.topP) ||
            config.generation.topP < 0 ||
            config.generation.topP > 1)
    ) {
        issues.push('topP must be between 0 and 1.');
    }

    if (
        !Number.isInteger(config.runner?.concurrency) ||
        config.runner.concurrency < 1 ||
        config.runner.concurrency > 10
    ) {
        issues.push('runner concurrency must be an integer between 1 and 10.');
    }
    for (const [field, value] of [
        ['rpmLimit', config.runner?.rpmLimit],
        ['tpmLimit', config.runner?.tpmLimit],
        ['maxTotalTokens', config.budget?.maxTotalTokens],
    ] as const) {
        if (typeof value !== 'number' || !Number.isInteger(value) || value < 1) {
            issues.push(`${field} must be a positive integer.`);
        }
    }
    for (const [field, value] of [
        ['maxRuns', config.budget?.maxRuns],
        ['maxInputTokens', config.budget?.maxInputTokens],
        ['maxOutputTokens', config.budget?.maxOutputTokens],
    ] as const) {
        if (value !== undefined && (typeof value !== 'number' || !Number.isInteger(value) || value < 1)) {
            issues.push(`${field} must be a positive integer.`);
        }
    }

    if (issues.length) throw new RoleExperimentConfigError(issues);
}

export function freezeRoleExperimentConfig(
    config: RoleExperimentConfig,
): FrozenRoleExperimentConfig {
    validateRoleExperimentConfig(config);
    return Object.freeze({
        ...config,
        roleIds: Object.freeze([...config.roleIds]),
        ...(config.repeatsPerRole
            ? { repeatsPerRole: Object.freeze([...config.repeatsPerRole]) }
            : {}),
        generation: Object.freeze({ ...config.generation }),
        runner: Object.freeze({ ...config.runner }),
        budget: Object.freeze({ ...config.budget }),
    });
}

export interface RoleInstructionsSnapshotEntry {
    roleId: string;
    name: string;
    instruction: string;
    version?: string;
    promptHash: string;
}

export type RoleDriftAction = 'keep_snapshot' | 'switch_to_new' | 'stop_experiment';

export interface RoleDriftDecision {
    roleId: string;
    oldHash: string;
    newHash: string;
    detectedAtSlot: number;
    action: RoleDriftAction;
    decidedBy: 'user' | 'auto';
}

export type RoleExperimentStatus =
    | 'created'
    | 'running'
    | 'stopping'
    | 'stopped'
    | 'paused_role_drift'
    | 'completed'
    | 'completed_with_errors'
    | 'budget_exhausted'
    | 'failed'
    | 'cancelled';

export interface RoleDriftResolutionPlan {
    roleInstruction?: RoleInstructionsSnapshotEntry;
    plannedRuns?: RoleRunRecord[];
}

export interface RoleDriftDetection {
    roleId: string;
    oldHash: string;
    newHash: string;
    detectedAtSlot: number;
    detectedAt: string;
    reason?: string;
}

export interface RoleExperimentRecord {
    experimentId: string;
    createdAt: string;
    status: RoleExperimentStatus;
    config: FrozenRoleExperimentConfig;
    scheduleSnapshot: ScheduleSnapshot;
    roleInstructions: RoleInstructionsSnapshotEntry[];
    roleDriftDecisions: RoleDriftDecision[];
    pendingRoleDrift?: RoleDriftDetection;
    analysisVersion: number;
    budgetUsage?: {
        runs: number;
        inputTokens: number;
        outputTokens: number;
        totalTokens: number;
        costUsd: number;
    };
    budgetExceededReason?: string;
}

export type RoleRunStatus = 'planned' | 'running' | 'succeeded' | 'failed' | 'cancelled';

export interface RoleRunRecord {
    runId: string;
    /** Fences completion from an abandoned worker. */
    claimToken?: string;
    experimentId: string;
    slotSeq: number;
    roleId: string | null;
    roleName: string;
    roleVersion?: string;
    rolePromptHash: string;
    agentId: string;
    modelId: string;
    providerId: string;
    query: string;
    promptSent: string;
    generationParams: RoleExperimentConfig['generation'];
    answer?: string;
    usage?: {
        promptTokens?: number;
        completionTokens?: number;
        totalTokens?: number;
    };
    costUsd?: number;
    startedAt?: string;
    finishedAt?: string;
    durationMs?: number;
    status: RoleRunStatus;
    errorText?: string;
    retryCount: number;
    manualRerun: boolean;
    attemptOfSlot?: number;
}

export interface RoleRunAttempt {
    claimToken?: string;
    attemptId: string;
    runId: string;
    slotSeq: number;
    attemptNo: number;
    startedAt: string;
    finishedAt?: string;
    status: RoleRunStatus;
    errorText?: string;
    answer?: string;
    usage?: { promptTokens?: number; completionTokens?: number; totalTokens?: number };
    estimatedInputTokens?: number;
    estimatedOutputTokens?: number;
    costUsd?: number;
}
