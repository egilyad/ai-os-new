import '../../tests/setup-runtime';
import { describe, it, expect } from 'vitest';
import { RIVAL_PHASES } from '../../components/RivalLabs/rivalLabsConfig';

describe('Rival Labs runtime registration coverage', () => {
    it('resolves the configured method for every card without invoking side effects', () => {
        const cards = RIVAL_PHASES.flatMap(phase => phase.services);
        const unresolved: string[] = [];
        for (const card of cards) {
            try {
                const target = card.svc as Record<string, unknown>;
                if (typeof target[card.method] !== 'function') unresolved.push(`${card.key} → ${card.method}`);
            } catch (error) {
                unresolved.push(`${card.key} → ${error instanceof Error ? error.message : String(error)}`);
            }
        }
        expect(unresolved, unresolved.join('\n')).toEqual([]);
    });
});
