import { describe, expect, it, vi } from 'vitest';
import { CrewService } from './crew-service';

describe('CrewService active execution tracking', () => {
    it('tracks linked agent ids during an active role execution and clears them on completion', async () => {
        let resolveExecution!: (value: string) => void;
        const executor = {
            execute: vi.fn(() => new Promise<string>((resolve) => { resolveExecution = resolve; })),
        };
        const service = new CrewService({
            repository: {} as never,
            eventBus: { emit: vi.fn() } as never,
            executor,
        });
        const crew = { id: 'crew-1', name: 'Crew' } as never;
        const task = { id: 'task-1', description: 'Do work' } as never;
        const role = { id: 'role-1', agentId: 'agent-42', name: 'Analyst' } as never;
        const execution = (service as unknown as {
            executeRole(crew: unknown, task: unknown, role: unknown, context: string): Promise<string>;
        }).executeRole(crew, task, role, '');

        expect(service.getActiveAgentIds()).toEqual(['agent-42']);
        resolveExecution('done');
        await expect(execution).resolves.toBe('done');
        expect(service.getActiveAgentIds()).toEqual([]);
    });

    it('does not attribute an unlinked role id to a registered agent', async () => {
        let resolveExecution!: (value: string) => void;
        const executor = {
            execute: vi.fn(() => new Promise<string>((resolve) => { resolveExecution = resolve; })),
        };
        const service = new CrewService({
            repository: {} as never,
            eventBus: { emit: vi.fn() } as never,
            executor,
        });
        const execution = (service as unknown as {
            executeRole(crew: unknown, task: unknown, role: unknown, context: string): Promise<string>;
        }).executeRole({} as never, {} as never, { id: 'role-only' } as never, '');
        expect(service.getActiveAgentIds()).toEqual([]);
        resolveExecution('done');
        await expect(execution).resolves.toBe('done');
        expect(service.getActiveAgentIds()).toEqual([]);
    });
});
