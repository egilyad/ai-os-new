import { describe, expect, it, vi } from 'vitest';
import type { IEventBus } from '../../types/interfaces';
import type { InvocationPolicy } from '../../contracts/invocation';
import type { InvocationRepository } from './invocation-repository';
import { InvocationEngineService, type IExecutionDelegate } from './invocation-engine-service';

function setup(execution: IExecutionDelegate) {
    const policy: InvocationPolicy = {
        id: 'policy-1',
        name: 'test',
        enabled: true,
        createdBy: 'test',
        match: { source: 'schedule' },
        actions: { target: { agentId: 'agent-1' }, mode: 'chat' },
        allowAgentInitiatedInvocation: false,
    };
    const repository = {
        put: vi.fn(async () => undefined),
        get: vi.fn(async () => undefined),
        listPolicies: vi.fn(async () => [policy]),
        createPolicy: vi.fn(async () => policy),
    } as unknown as InvocationRepository;
    const eventBus = { emit: vi.fn() } as unknown as IEventBus;
    const directory = { getAgents: () => [{ id: 'agent-1', name: 'Agent', role: 'general' }] };
    return new InvocationEngineService(repository, eventBus, directory, execution);
}

const request = {
    source: 'schedule' as const,
    caller: { kind: 'schedule' as const, id: 'test-schedule' },
    target: { agentId: 'agent-1' },
    reason: 'test execution',
    context: { type: 'scheduled' as const, ref: 'test' },
};

describe('InvocationEngineService active execution tracking', () => {
    it('counts overlapping executions and clears the count after both complete', async () => {
        const resolvers: Array<() => void> = [];
        const execution: IExecutionDelegate = {
            start: vi.fn(async () => ({
                target: { kind: 'conversation' as const, ref: 'session' },
                completed: new Promise<void>((resolve) => resolvers.push(resolve)),
            })),
        };
        const service = setup(execution);
        const first = service.invoke(request);
        const second = service.invoke(request);
        await vi.waitFor(() => expect(resolvers).toHaveLength(2));

        expect(service.getActiveExecutionSnapshot('agent-1').count).toBe(2);
        resolvers[0]!();
        await first;
        expect(service.getActiveExecutionSnapshot('agent-1').count).toBe(1);
        resolvers[1]!();
        await second;
        expect(service.getActiveExecutionSnapshot('agent-1')).toEqual({ count: 0, observedAt: null });
    });

    it('rejects a target that is not present in the registered agent directory', async () => {
        const start = vi.fn();
        const service = setup({ start: start as never });
        const result = await service.invoke({ ...request, target: { agentId: 'not-registered' } });
        expect(result.status).toBe('rejected');
        expect(result.rejectionReason).toBe('no agents resolved for target');
        expect(start).not.toHaveBeenCalled();
    });

    it('passes the invocation reason into the execution delegate', async () => {
        const start = vi.fn(async () => ({
            target: { kind: 'conversation' as const, ref: 'session' },
            completed: Promise.resolve(),
        }));
        const service = setup({ start });
        const result = await service.invoke({ ...request, reason: 'Process this social message' });
        expect(result.status).toBe('done');
        expect(start).toHaveBeenCalledWith(
            [{ id: 'agent-1' }],
            request.context,
            'chat',
            result.id,
            'Process this social message',
        );
    });

    it('clears active execution tracking when delegate start throws', async () => {
        const service = setup({
            start: vi.fn(async () => { throw new Error('delegate unavailable'); }),
        });
        const result = await service.invoke(request);
        expect(result.status).toBe('rejected');
        expect(service.getActiveExecutionSnapshot('agent-1')).toEqual({ count: 0, observedAt: null });
    });

    it('clears active execution tracking when the completion promise rejects', async () => {
        const service = setup({
            start: vi.fn(async () => ({
                target: { kind: 'conversation' as const, ref: 'session' },
                completed: Promise.reject(new Error('execution failed')),
            })),
        });
        const result = await service.invoke(request);
        expect(result.status).toBe('rejected');
        expect(service.getActiveExecutionSnapshot('agent-1')).toEqual({ count: 0, observedAt: null });
    });
});
