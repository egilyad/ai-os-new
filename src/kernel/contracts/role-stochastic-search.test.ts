import { describe, expect, it } from 'vitest';
import {
    freezeRoleExperimentConfig,
    RoleExperimentConfigError,
    validateRoleExperimentConfig,
    type RoleExperimentConfig,
} from './role-stochastic-search';

const validConfig = (overrides: Partial<RoleExperimentConfig> = {}): RoleExperimentConfig => ({
    agentId: 'agent-a',
    modelId: 'model-x',
    providerId: 'openai',
    query: 'Compare the roles on the same question.',
    roleIds: ['researcher', 'critic'],
    totalRuns: 8,
    scheduleMode: 'round_robin',
    generation: { temperature: 0.2, topP: 0.9, maxOutputTokens: 1000 },
    runner: { concurrency: 2, rpmLimit: 30, tpmLimit: 30000 },
    budget: { maxTotalTokens: 100000 },
    ...overrides,
});

describe('Role Stochastic Search experiment config', () => {
    it('accepts and freezes a valid immutable experiment config', () => {
        const config = validConfig();
        const frozen = freezeRoleExperimentConfig(config);

        expect(frozen).toMatchObject(config);
        expect(Object.isFrozen(frozen)).toBe(true);
        expect(Object.isFrozen(frozen.roleIds)).toBe(true);
        expect(Object.isFrozen(frozen.generation)).toBe(true);
        expect(Object.isFrozen(frozen.runner)).toBe(true);
        expect(Object.isFrozen(frozen.budget)).toBe(true);
    });

    it('validates the sequential repeat vector and seeded random requirement', () => {
        expect(() =>
            validateRoleExperimentConfig(
                validConfig({
                    scheduleMode: 'sequential',
                    repeatsPerRole: [2, 2],
                }),
            ),
        ).toThrow('sum to totalRuns');
        expect(() =>
            validateRoleExperimentConfig(
                validConfig({
                    scheduleMode: 'random_seeded',
                    randomSeed: undefined,
                }),
            ),
        ).toThrow('randomSeed');
    });

    it('rejects invalid agent/model/query, role counts and generation bounds', () => {
        expect(() =>
            validateRoleExperimentConfig(
                validConfig({
                    agentId: ' ',
                    modelId: '',
                    query: 'x'.repeat(4001),
                    roleIds: ['one'],
                    generation: { temperature: 3, topP: 1.5, maxOutputTokens: 0 },
                }),
            ),
        ).toThrow(RoleExperimentConfigError);
    });

    it('rejects invalid concurrency, RPM, TPM and token budget', () => {
        expect(() =>
            validateRoleExperimentConfig(
                validConfig({
                    runner: { concurrency: 11, rpmLimit: 0, tpmLimit: -1 },
                    budget: { maxTotalTokens: 0 },
                }),
            ),
        ).toThrow('concurrency');
    });
});
