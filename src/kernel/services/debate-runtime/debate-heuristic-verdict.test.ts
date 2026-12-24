import { describe, expect, it } from 'vitest';
import { buildHeuristicVerdict } from './debate-heuristic-verdict';

describe('buildHeuristicVerdict canonical identity', () => {
    it('resolves participant names by canonical agentId and keeps argument traceability', () => {
        const verdict = buildHeuristicVerdict(
            {
                id: 'debate-1',
                topic: 'Canonical identity',
                participants: [
                    { id: 'participant-node-1', agentId: 'agent-canonical-1', name: 'Researcher' },
                    { id: 'participant-node-2', agentId: 'agent-canonical-2', name: 'Reviewer' },
                ],
                args: [
                    {
                        id: 'argument-1',
                        agentId: 'agent-canonical-1',
                        agentName: 'Legacy node label',
                        content: 'A substantive argument',
                        confidence: 0.9,
                        position: 'pro',
                    },
                    {
                        id: 'argument-2',
                        agentId: 'agent-canonical-2',
                        agentName: 'Reviewer',
                        content: 'A counterargument',
                        confidence: 0.8,
                        position: 'con',
                    },
                ],
                currentRound: 1,
            },
            'test fallback',
        );

        expect(verdict.keyArguments[0]).toMatchObject({
            agentId: 'agent-canonical-1',
            argumentId: 'argument-1',
        });
        expect(verdict.reasoning).toContain('Researcher');
        expect(verdict.reasoning).not.toContain('agent-canonical-1');
    });

    it('retains legacy participant id fallback when agentId is absent', () => {
        const verdict = buildHeuristicVerdict(
            {
                id: 'legacy-debate',
                topic: 'Legacy identity',
                participants: [{ id: 'legacy-agent', name: 'Legacy Agent' }],
                args: [{ id: 'legacy-argument', agentId: 'legacy-agent', content: 'Argument' }],
            },
            'legacy fallback',
        );

        expect(verdict.reasoning).toContain('Legacy Agent');
        expect(verdict.keyArguments[0]?.argumentId).toBe('legacy-argument');
    });
});
