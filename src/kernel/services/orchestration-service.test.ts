import { describe, expect, it, vi } from 'vitest';
import { OrchestrationService, type OrchestrationServiceDeps } from './orchestration-service';
import type { ISTopology } from '../contracts/topology';

function makeDeps(overrides: Partial<OrchestrationServiceDeps> = {}): OrchestrationServiceDeps {
    return {
        eventBus: {
            on: vi.fn(() => () => {}),
            onSafe: vi.fn(() => () => {}),
            emit: vi.fn(),
            off: vi.fn(),
            emitOnce: vi.fn(),
            subscribeAll: vi.fn(),
            getSubscriptionStats: vi.fn(() => ({ totalCallbacks: 0, perEvent: {} })),
        },
        toolService: { execute: vi.fn(async () => ({ status: 'success', data: 'ok' })) },
        cognitiveService: { executeAgentNode: vi.fn(async () => 'agent out') },
        policyService: {
            enforcePrivacy: vi.fn(() => ({ blocked: false })),
            sanitizeOutput: vi.fn((_id, out) => out),
        },
        ...overrides,
    };
}

const validTopology: ISTopology = {
    id: 't1',
    name: 'Topo',
    version: '1.0.0',
    nodes: [
        { id: 'entry', type: 'router', label: 'Entry', config: {} },
        { id: 'n2', type: 'agent', label: 'Agent', config: {} },
    ],
    edges: [{ id: 'e1', from: 'entry', to: 'n2', trigger: 'on_success' }],
} as unknown as ISTopology;

describe('OrchestrationService', () => {
    it('validateTopology принимает валидную топологию', () => {
        const svc = new OrchestrationService(makeDeps());
        const res = svc.validateTopology(validTopology);
        expect(res.valid).toBe(true);
        expect(res.errors).toEqual([]);
    });

    it('validateTopology находит отсутствие entry-узла', () => {
        const svc = new OrchestrationService(makeDeps());
        const bad: ISTopology = {
            ...validTopology,
            nodes: [{ id: 'n2', type: 'agent', label: 'Agent', config: {} }],
        };
        const res = svc.validateTopology(bad);
        expect(res.valid).toBe(false);
        expect(res.errors.join(' ')).toContain('entry');
    });

    it('validateTopology находит self-loop', () => {
        const svc = new OrchestrationService(makeDeps());
        const bad: ISTopology = {
            ...validTopology,
            edges: [{ id: 'e2', from: 'entry', to: 'entry', trigger: 'on_success' }],
        };
        const res = svc.validateTopology(bad);
        expect(res.errors.join(' ')).toContain('Self-loop');
    });

    it('validateTopology находит ссылки на несуществующие узлы', () => {
        const svc = new OrchestrationService(makeDeps());
        const bad: ISTopology = {
            ...validTopology,
            edges: [{ id: 'e3', from: 'entry', to: 'ghost', trigger: 'on_success' }],
        };
        const res = svc.validateTopology(bad);
        expect(res.errors.join(' ')).toContain('ghost');
    });

    it('mount устанавливает lifecycle и эмитит событие', () => {
        const emit = vi.fn();
        const svc = new OrchestrationService(
            makeDeps({
                eventBus: {
                    on: vi.fn(),
                    onSafe: vi.fn(),
                    emit,
                    off: vi.fn(),
                    emitOnce: vi.fn(),
                    subscribeAll: vi.fn(),
                    getSubscriptionStats: vi.fn(() => ({ totalCallbacks: 0, perEvent: {} })),
                },
            }),
        );
        svc.mount(validTopology);
        expect(svc.getActiveTopology()).toBeDefined();
        expect(emit).toHaveBeenCalledWith(
            expect.stringContaining('topology:mounted'),
            expect.objectContaining({ topologyId: 't1' }),
        );
    });

    it('setNodeDisabled переключает статус', () => {
        const svc = new OrchestrationService(makeDeps());
        svc.mount(validTopology);
        svc.setNodeDisabled('n2', true);
        expect(svc.isNodeDisabled('n2')).toBe(true);
        svc.setNodeDisabled('n2', false);
        expect(svc.isNodeDisabled('n2')).toBe(false);
    });

    it('execute без активной топологии ничего не делает', async () => {
        const svc = new OrchestrationService(makeDeps());
        await expect(svc.execute({})).resolves.toBeUndefined();
    });

    it('execute с топологией увеличивает totalExecutions', async () => {
        const svc = new OrchestrationService(makeDeps());
        svc.mount(validTopology);
        await svc.execute({});
        expect(svc.getExecutionStats().totalExecutions).toBe(1);
    });

    it('execute с tool-узлом вызывает toolService', async () => {
        const toolService = {
            execute: vi.fn(async () => ({ status: 'success', data: 'tool out' })),
        };
        const svc = new OrchestrationService(makeDeps({ toolService }));
        const topology: ISTopology = {
            id: 't2',
            name: 'ToolTopo',
            version: '1.0.0',
            nodes: [
                { id: 'entry', type: 'router', label: 'Entry', config: {} },
                { id: 'tool', type: 'tool', label: 'Tool', config: { toolId: 't-web' } },
            ],
            edges: [{ id: 'e4', from: 'entry', to: 'tool', trigger: 'on_success' }],
        } as unknown as ISTopology;
        svc.mount(topology);
        await svc.execute({});
        expect(toolService.execute).toHaveBeenCalled();
    });

    it('guardrail блокирует по keyword', async () => {
        const svc = new OrchestrationService(makeDeps());
        const topology: ISTopology = {
            id: 't3',
            name: 'GuardTopo',
            version: '1.0.0',
            nodes: [
                { id: 'entry', type: 'router', label: 'Entry', config: {} },
                { id: 'g', type: 'guardrail', label: 'G', config: { blockedKeywords: ['evil'] } },
            ],
            edges: [{ id: 'e5', from: 'entry', to: 'g', trigger: 'on_success' }],
        } as unknown as ISTopology;
        svc.mount(topology);
        await svc.execute({ output: 'contains evil word' });
        expect(svc.getExecutionStats().failedNodes).toBeGreaterThanOrEqual(1);
    });

    it('execute с цепочкой узлов проходит по всем', async () => {
        const cognitiveService = { executeAgentNode: vi.fn(async () => 'agent out') };
        const svc = new OrchestrationService(makeDeps({ cognitiveService }));
        const topology: ISTopology = {
            id: 't4',
            name: 'ChainTopo',
            version: '1.0.0',
            nodes: [
                { id: 'entry', type: 'router', label: 'Entry', config: {} },
                { id: 'a1', type: 'agent', label: 'A1', config: {} },
                { id: 'a2', type: 'agent', label: 'A2', config: {} },
            ],
            edges: [
                { id: 'e6', from: 'entry', to: 'a1', trigger: 'on_success' },
                { id: 'e7', from: 'a1', to: 'a2', trigger: 'on_success' },
            ],
        } as unknown as ISTopology;
        svc.mount(topology);
        await svc.execute({});
        expect(svc.getExecutionStats().completedNodes).toBeGreaterThanOrEqual(2);
        expect(cognitiveService.executeAgentNode).toHaveBeenCalledTimes(2);
    });

    it('execute с router-узлом выбирает назначение', async () => {
        const cognitiveService = { executeAgentNode: vi.fn(async () => 'agent out') };
        const svc = new OrchestrationService(makeDeps({ cognitiveService }));
        const topology: ISTopology = {
            id: 't5',
            name: 'RouterTopo',
            version: '1.0.0',
            nodes: [
                { id: 'entry', type: 'router', label: 'Entry', config: {} },
                { id: 'a1', type: 'agent', label: 'A1', config: {} },
                { id: 'a2', type: 'agent', label: 'A2', config: {} },
            ],
            edges: [
                { id: 'e8', from: 'entry', to: 'a1', trigger: 'data_flow' },
                { id: 'e9', from: 'entry', to: 'a2', trigger: 'data_flow' },
            ],
        } as unknown as ISTopology;
        svc.mount(topology);
        await svc.execute({});
        expect(cognitiveService.executeAgentNode).toHaveBeenCalled();
        expect(svc.getExecutionStats().totalExecutions).toBe(1);
    });
    it('keeps an agent busy until all overlapping executions have finished', async () => {
        const resolvers: Array<(value: string) => void> = [];
        const cognitiveService = {
            executeAgentNode: vi.fn(
                () => new Promise<string>((resolve) => resolvers.push(resolve)),
            ),
        };
        const deps = makeDeps({ cognitiveService });
        const emit = vi.fn();
        deps.eventBus.emit = emit;
        const svc = new OrchestrationService(deps);
        const topology: ISTopology = {
            id: 'overlap',
            name: 'Overlap',
            version: '1.0.0',
            nodes: [
                { id: 'entry', type: 'router', label: 'Entry', config: {} },
                { id: 'agent-1', type: 'agent', label: 'Agent', config: {} },
            ],
            edges: [{ id: 'edge', from: 'entry', to: 'agent-1', trigger: 'on_success' }],
        } as unknown as ISTopology;
        svc.mount(topology);

        const first = svc.execute({ requestId: 'first' });
        const second = svc.execute({ requestId: 'second' });
        await vi.waitFor(() => expect(resolvers).toHaveLength(2));

        const lifecycleEvents = () =>
            emit.mock.calls
                .map((call) => call[1] as { id?: string; to?: string })
                .filter((event) => event?.id === 'agent-1');
        expect(lifecycleEvents().filter((event) => event.to === 'busy')).toHaveLength(1);
        expect(lifecycleEvents().some((event) => event.to === 'idle')).toBe(false);

        resolvers[0]!('first result');
        await first;
        expect(lifecycleEvents().some((event) => event.to === 'idle')).toBe(false);

        resolvers[1]!('second result');
        await second;
        expect(lifecycleEvents().filter((event) => event.to === 'idle')).toHaveLength(1);
    });
    it('clears the active execution count and marks the agent errored after a failed invocation', async () => {
        const cognitiveService = {
            executeAgentNode: vi.fn(async () => {
                throw new Error('provider failure');
            }),
        };
        const deps = makeDeps({ cognitiveService });
        const emit = vi.fn();
        deps.eventBus.emit = emit;
        const svc = new OrchestrationService(deps);
        svc.mount({
            id: 'failed-run',
            name: 'Failed run',
            version: '1.0.0',
            nodes: [
                { id: 'entry', type: 'router', label: 'Entry', config: {} },
                { id: 'agent-1', type: 'agent', label: 'Agent', config: {} },
            ],
            edges: [{ id: 'edge', from: 'entry', to: 'agent-1', trigger: 'on_success' }],
        } as unknown as ISTopology);

        await svc.execute({ requestId: 'failed-run' });

        const lifecycleEvents = emit.mock.calls
            .map((call) => call[1] as { id?: string; to?: string })
            .filter((event) => event?.id === 'agent-1');
        expect(lifecycleEvents.map((event) => event.to)).toEqual(['busy', 'errored']);
    });

    it('does not mark a paused agent available when an in-flight invocation finishes', async () => {
        let resolveInvocation!: (value: string) => void;
        const cognitiveService = {
            executeAgentNode: vi.fn(
                () => new Promise<string>((resolve) => {
                    resolveInvocation = resolve;
                }),
            ),
        };
        const deps = makeDeps({ cognitiveService });
        const emit = vi.fn();
        deps.eventBus.emit = emit;
        const svc = new OrchestrationService(deps);
        svc.mount({
            id: 'pause-in-flight',
            name: 'Pause in flight',
            version: '1.0.0',
            nodes: [
                { id: 'entry', type: 'router', label: 'Entry', config: {} },
                { id: 'agent-1', type: 'agent', label: 'Agent', config: {} },
            ],
            edges: [{ id: 'edge', from: 'entry', to: 'agent-1', trigger: 'on_success' }],
        } as unknown as ISTopology);

        const execution = svc.execute({ requestId: 'pause-in-flight' });
        await vi.waitFor(() => expect(resolveInvocation).toBeTypeOf('function'));
        svc.setNodeDisabled('agent-1', true);
        resolveInvocation('finished after pause');
        await execution;

        const lifecycleEvents = emit.mock.calls
            .map((call) => call[1] as { id?: string; to?: string })
            .filter((event) => event?.id === 'agent-1');
        expect(lifecycleEvents.map((event) => event.to)).toEqual(['busy', 'paused']);
        expect(svc.isNodeDisabled('agent-1')).toBe(true);
    });


});
