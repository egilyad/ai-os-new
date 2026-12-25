export interface RoleBudgetLimits {
    readonly maxRuns: number;
    readonly maxInputTokens: number;
    readonly maxOutputTokens: number;
    readonly maxTotalTokens?: number;
    readonly maxCostUsd?: number;
}

export interface RoleBudgetUsage {
    readonly runs: number;
    readonly inputTokens: number;
    readonly outputTokens: number;
    readonly totalTokens: number;
    readonly costUsd: number;
}

export interface RoleBudgetCheck {
    readonly allowed: boolean;
    readonly exceededReason?: 'max_runs' | 'max_input_tokens' | 'max_output_tokens' | 'max_total_tokens' | 'max_cost_usd';
}

export interface RoleBudgetReservation {
    readonly id: string;
    readonly inputTokens: number;
    readonly outputTokens: number;
}

export interface RoleBudgetReservationResult extends RoleBudgetCheck {
    readonly reservation?: RoleBudgetReservation;
}

/**
 * Synchronous reservation ledger shared by all workers in one experiment.
 * Reserve before invoking a provider; settle with actual usage afterwards.
 * Unsettled reservations remain charged conservatively after provider errors.
 */
export class RoleBudgetTracker {
    private runs = 0;
    private inputTokens = 0;
    private outputTokens = 0;
    private costUsd = 0;
    private reservationSequence = 0;
    private readonly reservations = new Map<string, RoleBudgetReservation>();

    constructor(
        private readonly limits: RoleBudgetLimits,
        initialUsage?: Partial<RoleBudgetUsage>,
    ) {
        for (const [name, value] of Object.entries(limits)) {
            if (value !== undefined && (!Number.isFinite(value) || value < 0)) {
                throw new Error(`Role budget ${name} must be a non-negative finite number.`);
            }
        }
        if (!Number.isInteger(limits.maxRuns) || !Number.isInteger(limits.maxInputTokens) ||
            !Number.isInteger(limits.maxOutputTokens) ||
            (limits.maxTotalTokens !== undefined && !Number.isInteger(limits.maxTotalTokens))) {
            throw new Error('Role run and token budget limits must be integers.');
        }
        this.runs = initialUsage?.runs ?? 0;
        this.inputTokens = initialUsage?.inputTokens ?? 0;
        this.outputTokens = initialUsage?.outputTokens ?? 0;
        this.costUsd = initialUsage?.costUsd ?? 0;
        for (const [name, value] of Object.entries(initialUsage ?? {})) {
            if (value !== undefined && (!Number.isFinite(value) || value < 0)) {
                throw new Error(`Role budget usage ${name} must be a non-negative finite number.`);
            }
        }
    }

    reserve(inputTokens: number, outputTokens: number): RoleBudgetReservationResult {
        this.validateUsage({ inputTokens, outputTokens });
        const projectedRuns = this.runs + 1;
        const projectedInput = this.inputTokens + inputTokens;
        const projectedOutput = this.outputTokens + outputTokens;
        const check = this.checkValues(projectedRuns, projectedInput, projectedOutput, this.costUsd);
        if (!check.allowed) return check;
        const reservation: RoleBudgetReservation = {
            id: `role-budget-${++this.reservationSequence}`,
            inputTokens,
            outputTokens,
        };
        this.runs = projectedRuns;
        this.inputTokens = projectedInput;
        this.outputTokens = projectedOutput;
        this.reservations.set(reservation.id, reservation);
        return { allowed: true, reservation };
    }

    settle(
        reservationId: string,
        actualInputTokens: number,
        actualOutputTokens: number,
        costUsd = 0,
    ): RoleBudgetCheck {
        this.validateUsage({ inputTokens: actualInputTokens, outputTokens: actualOutputTokens, costUsd });
        const reservation = this.reservations.get(reservationId);
        if (!reservation) throw new Error('Unknown or already settled role budget reservation.');
        this.reservations.delete(reservationId);
        this.inputTokens += actualInputTokens - reservation.inputTokens;
        this.outputTokens += actualOutputTokens - reservation.outputTokens;
        this.costUsd += costUsd;
        return this.check();
    }

    /** Release a reservation only when the provider was never invoked. */
    cancel(reservationId: string): boolean {
        const reservation = this.reservations.get(reservationId);
        if (!reservation) return false;
        this.reservations.delete(reservationId);
        this.runs = Math.max(0, this.runs - 1);
        this.inputTokens = Math.max(0, this.inputTokens - reservation.inputTokens);
        this.outputTokens = Math.max(0, this.outputTokens - reservation.outputTokens);
        return true;
    }

    /** Record externally measured usage when no reservation lifecycle is needed. */
    record(delta: Partial<RoleBudgetUsage>): RoleBudgetCheck {
        this.validateUsage(delta);
        this.runs += delta.runs ?? 0;
        this.inputTokens += delta.inputTokens ?? 0;
        this.outputTokens += delta.outputTokens ?? 0;
        this.costUsd += delta.costUsd ?? 0;
        return this.check();
    }

    check(): RoleBudgetCheck {
        return this.checkValues(this.runs, this.inputTokens, this.outputTokens, this.costUsd);
    }

    snapshot(): RoleBudgetUsage {
        return {
            runs: this.runs,
            inputTokens: this.inputTokens,
            outputTokens: this.outputTokens,
            totalTokens: this.inputTokens + this.outputTokens,
            costUsd: this.costUsd,
        };
    }

    private checkValues(runs: number, inputTokens: number, outputTokens: number, costUsd: number): RoleBudgetCheck {
        if (runs > this.limits.maxRuns) return { allowed: false, exceededReason: 'max_runs' };
        if (inputTokens > this.limits.maxInputTokens) return { allowed: false, exceededReason: 'max_input_tokens' };
        if (outputTokens > this.limits.maxOutputTokens) return { allowed: false, exceededReason: 'max_output_tokens' };
        if (this.limits.maxTotalTokens !== undefined &&
            inputTokens + outputTokens > this.limits.maxTotalTokens) {
            return { allowed: false, exceededReason: 'max_total_tokens' };
        }
        if (this.limits.maxCostUsd !== undefined && costUsd > this.limits.maxCostUsd) {
            return { allowed: false, exceededReason: 'max_cost_usd' };
        }
        return { allowed: true };
    }

    private validateUsage(values: Record<string, number | undefined>): void {
        for (const [name, value] of Object.entries(values)) {
            if (value !== undefined && (!Number.isFinite(value) || value < 0)) {
                throw new Error(`Role budget usage ${name} must be a non-negative finite number.`);
            }
        }
    }
}
