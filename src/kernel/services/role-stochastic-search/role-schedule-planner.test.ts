import { describe, expect, it } from 'vitest';
import {
    RoleSchedulePlanner,
    ScheduleValidationError,
    type RoleScheduleConfig,
} from './role-schedule-planner';

const base = (overrides: Partial<RoleScheduleConfig> = {}): RoleScheduleConfig => ({
    roleIds: ['researcher', 'critic', 'architect', 'synthesizer'],
    totalRuns: 10,
    scheduleMode: 'round_robin',
    ...overrides,
});

describe('RoleSchedulePlanner', () => {
    const planner = new RoleSchedulePlanner();

    it('builds the specified round-robin example with 3/3/2/2 distribution', () => {
        const snapshot = planner.build(base());

        expect(snapshot.slots.map((slot) => slot.roleId)).toEqual([
            'researcher',
            'critic',
            'architect',
            'synthesizer',
            'researcher',
            'critic',
            'architect',
            'synthesizer',
            'researcher',
            'critic',
        ]);
        expect(snapshot.slots.map((slot) => slot.slotSeq)).toEqual(
            Array.from({ length: 10 }, (_, index) => index + 1),
        );
    });

    it('keeps balanced-interleaved quotas and appends an optional baseline slot', () => {
        const snapshot = planner.build(
            base({ scheduleMode: 'balanced_interleaved', includeBaselineRun: true }),
        );

        expect(snapshot.slots.slice(0, 10).map((slot) => slot.roleId)).toEqual(
            planner.build(base()).slots.map((slot) => slot.roleId),
        );
        expect(snapshot.slots[10]).toEqual({ slotSeq: 11, roleId: null });
    });

    it('builds sequential blocks from the exact repeat vector', () => {
        const snapshot = planner.build(
            base({
                scheduleMode: 'sequential',
                repeatsPerRole: [2, 3, 2, 3],
            }),
        );

        expect(snapshot.slots.map((slot) => slot.roleId)).toEqual([
            'researcher',
            'researcher',
            'critic',
            'critic',
            'critic',
            'architect',
            'architect',
            'synthesizer',
            'synthesizer',
            'synthesizer',
        ]);
    });

    it('reproduces a seeded random schedule and detects config drift', () => {
        const config = base({ scheduleMode: 'random_seeded', randomSeed: 42 });
        const first = planner.build(config);
        const second = planner.build(config);

        expect(first).toEqual(second);
        expect(planner.recalcAndCompare(config, first)).toBe('match');
        expect(
            planner.recalcAndCompare({ ...config, randomSeed: 43 }, first),
        ).toBe('mismatch');
    });

    it('rejects invalid role counts, duplicate ids, invalid N and incomplete sequential quotas', () => {
        expect(() => planner.build(base({ roleIds: ['one'], totalRuns: 10 }))).toThrow(
            ScheduleValidationError,
        );
        expect(() =>
            planner.build(base({ roleIds: ['same', 'same'], totalRuns: 10 })),
        ).toThrow('unique');
        expect(() => planner.build(base({ totalRuns: 0 }))).toThrow('between 1 and 200');
        expect(() =>
            planner.build(
                base({
                    scheduleMode: 'sequential',
                    repeatsPerRole: [2, 2, 2, 2],
                }),
            ),
        ).toThrow('sum to totalRuns');
        expect(() =>
            planner.build(
                base({
                    scheduleMode: 'random_seeded',
                    randomSeed: undefined,
                }),
            ),
        ).toThrow('randomSeed');
    });

    it('freezes the materialized schedule against accidental mutation', () => {
        const snapshot = planner.build(base());

        expect(Object.isFrozen(snapshot)).toBe(true);
        expect(Object.isFrozen(snapshot.slots)).toBe(true);
        expect(Object.isFrozen(snapshot.slots[0])).toBe(true);
        expect(Object.isFrozen(snapshot.builtFrom.roleIds)).toBe(true);
    });
});
