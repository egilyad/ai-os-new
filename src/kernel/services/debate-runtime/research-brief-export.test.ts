import { describe, expect, it } from 'vitest';
import type { DebateSession } from '../../contracts/debate-types';
import { buildResearchBriefMarkdown } from './research-brief-export';

describe('buildResearchBriefMarkdown participant identity', () => {
    it('exports canonical agentId separately from participant node id', () => {
        const session = {
            id: 'debate-identity',
            topic: 'Identity preservation',
            strategy: 'round_robin',
            currentRound: 1,
            participants: [
                {
                    id: 'participant-node-1',
                    agentId: 'agent-canonical-1',
                    name: 'Researcher',
                    role: 'researcher',
                },
            ],
            arguments: [],
        } as unknown as DebateSession;

        const markdown = buildResearchBriefMarkdown(session, undefined);

        expect(markdown).toContain('agentId: agent-canonical-1');
        expect(markdown).toContain('nodeId: participant-node-1');
    });
});
