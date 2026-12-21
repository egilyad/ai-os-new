export interface RoleBudgetLimits {
  readonly maxRuns: number;
  readonly maxInputTokens: number;
  readonly maxOutputTokens: number;
  readonly maxCostUsd?: number;
}
export interface RoleBudgetUsage {
  readonly runs: number;
  readonly inputTokens: number;
  readonly outputTokens: number;
  readonly costUsd: number;
}
export interface RoleBudgetCheck {
  readonly allowed: boolean;
  readonly exceededReason?: 'max_runs' | 'max_input_tokens' | 'max_output_tokens' | 'max_cost_usd';
}
export class RoleBudgetTracker {
  private runs = 0;
  private inputTokens = 0;
  private outputTokens = 0;
  private costUsd = 0;

  constructor(private readonly limits: RoleBudgetLimits) {
    for (const [name, value] of Object.entries(limits)) {
      if (value !== undefined && (!Number.isFinite(value) || value < 0)) {
        throw new Error(`Role budget ${name} must be a non-negative finite number.`);
      }
    }
    if (!Number.isInteger(limits.maxRuns) || !Number.isInteger(limits.maxInputTokens) ||
        !Number.isInteger(limits.maxOutputTokens)) {
      throw new Error('Role run and token budget limits must be integers.');
    }
  }

  record(delta: Partial<RoleBudgetUsage>): RoleBudgetCheck {
    for (const [name, value] of Object.entries(delta)) {
      if (value !== undefined && (!Number.isFinite(value) || value < 0)) {
        throw new Error(`Role budget usage ${name} must be a non-negative finite number.`);
      }
    }
    this.runs += delta.runs ?? 0;
    this.inputTokens += delta.inputTokens ?? 0;
    this.outputTokens += delta.outputTokens ?? 0;
    this.costUsd += delta.costUsd ?? 0;
    return this.check();
  }
  check(): RoleBudgetCheck {
    if (this.runs > this.limits.maxRuns) return { allowed: false, exceededReason: 'max_runs' };
    if (this.inputTokens > this.limits.maxInputTokens) return { allowed: false, exceededReason: 'max_input_tokens' };
    if (this.outputTokens > this.limits.maxOutputTokens) return { allowed: false, exceededReason: 'max_output_tokens' };
    if (this.limits.maxCostUsd !== undefined && this.costUsd > this.limits.maxCostUsd) {
      return { allowed: false, exceededReason: 'max_cost_usd' };
    }
    return { allowed: true };
  }
  snapshot(): RoleBudgetUsage {
    return { runs: this.runs, inputTokens: this.inputTokens, outputTokens: this.outputTokens, costUsd: this.costUsd };
  }
}
