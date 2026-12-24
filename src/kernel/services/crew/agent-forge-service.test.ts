import { describe, expect, it, vi } from 'vitest';
import { AgentForgeService } from './agent-forge-service';
import type { ForgeProposal, ICrewService } from '../../contracts/crew';

describe('AgentForgeService authorization context', () => {
    it('uses its explicit service principal when materializing a crew', async () => {
        const createCrew = vi.fn(async () => ({ id: 'crew-1' }));
        const service = new AgentForgeService(
            { createCrew } as unknown as ICrewService,
            { emit: vi.fn() } as never,
        );
        const proposal: ForgeProposal = {
            name: 'Forge: test',
            description: 'test',
            process: 'sequential',
            roles: [],
            tasks: [],
            reasoning: 'test',
        };

        await service.materialize(proposal);

        expect(createCrew).toHaveBeenCalledWith(
            expect.objectContaining({ name: proposal.name }),
            { id: 'service:agent-forge', type: 'service' },
        );
    });
});
