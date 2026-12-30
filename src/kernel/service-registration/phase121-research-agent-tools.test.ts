import { describe, expect, it, vi } from 'vitest';
import { registerPhase121 } from './phase121-research-agent-tools';

function setup() {
    const added: Array<{ name: string; parameters: Record<string, unknown>; run: (args: Record<string, unknown>) => Promise<string> }> = [];
    const engine = {
        startSession: vi.fn(async () => 'rs-1'),
        runLoop: vi.fn(async () => ({
            status: 'complete',
            sources: [{ id: 's1', title: 'Source', url: 'https://example.com', snippet: 'Evidence', category: 'web', sourceType: 'exa', relevanceScore: 0.9, timestamp: 1 }],
            claims: [{ id: 'c1', text: 'Claim', sourceId: 's1', confidence: 0.8, contradictions: [], timestamp: 1 }],
            synthesis: { summary: 'Summary', keyFindings: ['Finding'], confidence: 0.8, gaps: [], newQuestions: [], timestamp: 1 },
        })),
    };
    const gateway = {
        read: vi.fn(async () => ({
            ok: true, error: null,
            items: [{ url: 'https://example.com', title: 'Page', text: 'Page text', provider: 'jina', fetchedAt: new Date().toISOString(), evidenceId: 'ev-1' }],
        })),
        getEvidence: vi.fn(async () => ({
            ok: true, error: null,
            items: [{ id: 'ev-1', requestId: 'req-1', url: 'https://example.com', title: 'Page', excerpt: 'Saved text', provider: 'jina', capturedAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 86400000).toISOString() }],
        })),
    };
    const runner = {
        listTools: () => added.map(tool => ({ name: tool.name, description: '' })),
        addTool: (tool: (typeof added)[number]) => added.push(tool),
    };
    const factories = new Map<string, (container: never) => unknown>();
    const container = {
        has: (name: string) => name === 'toolRunnerService' || factories.has(name),
        get: (name: string) => name === 'toolRunnerService' ? runner : name === 'researchEngine' ? engine : name === 'researchGatewayClient' ? gateway : factories.get(name)?.(container as never),
        registerFactory: (name: string, factory: (c: never) => unknown) => factories.set(name, factory),
    };
    const helpers = {
        register: (name: string, factory: (c: never) => unknown) => container.registerFactory(name, factory),
        get: <T,>(name: string) => container.get(name) as T,
        asDeps: <T,>(value: unknown) => value as T,
    };
    return { helpers, container, added, engine, gateway };
}

describe('phase121-research-agent-tools', () => {
    it('registers search, read, and evidence tools', () => {
        const { helpers, container, added } = setup();
        registerPhase121(helpers as never, {} as never);
        container.get('researchAgentToolBridge');
        expect(added.map(tool => tool.name)).toEqual(['web_search', 'research.read', 'research.evidence']);
    });

    it('runs the existing local+gateway research engine for web_search', async () => {
        const { helpers, container, added, engine } = setup();
        registerPhase121(helpers as never, {} as never);
        container.get('researchAgentToolBridge');
        const result = JSON.parse(await added.find(tool => tool.name === 'web_search')!.run({ query: 'test query' }));
        expect(engine.startSession).toHaveBeenCalledWith('test query', 'test query');
        expect(engine.runLoop).toHaveBeenCalledWith('rs-1');
        expect(result.sources[0].url).toBe('https://example.com');
    });

    it('uses the authenticated gateway read and evidence operations', async () => {
        const { helpers, container, added, gateway } = setup();
        registerPhase121(helpers as never, {} as never);
        container.get('researchAgentToolBridge');
        const read = added.find(tool => tool.name === 'research.read')!;
        const evidence = added.find(tool => tool.name === 'research.evidence')!;
        const readResult = JSON.parse(await read.run({ url: 'https://example.com' }));
        const evidenceResult = JSON.parse(await evidence.run({ evidenceId: 'ev-1' }));
        expect(gateway.read).toHaveBeenCalledWith(expect.objectContaining({ url: 'https://example.com', saveEvidence: true }));
        expect(gateway.getEvidence).toHaveBeenCalledWith('ev-1');
        expect(readResult.items[0].evidenceId).toBe('ev-1');
        expect(evidenceResult.items[0].excerpt).toBe('Saved text');
    });
});
