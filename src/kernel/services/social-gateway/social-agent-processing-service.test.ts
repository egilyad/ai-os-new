import { afterEach, describe, expect, it, vi } from 'vitest';
import { SocialAgentProcessingService } from './social-agent-processing-service';

const item = {
    id: 'queue-1', conversationId: 'conv-1', platformMessageId: '42',
    platform: 'telegram', accountId: 'bot', assignedAgentId: 'agent-1',
};
const inbound = { id: 'conv-1:42', platform: 'telegram', accountId: 'bot' };

function setup(items: any[] = [item]) {
    const routing = {
        listQueue: vi.fn(async () => ({ items })),
        claimProcessing: vi.fn(async () => true),
        finishProcessing: vi.fn(async () => undefined),
    };
    const inbox = { getInboundMessage: vi.fn(async () => inbound) };
    const handoff = vi.fn(async () => ({ ok: true, detail: 'draft created' }));
    const request = vi.fn(async (_name: string, _options: unknown, callback: (lock: object | null) => unknown) => callback({}));
    vi.stubGlobal('navigator', { locks: { request } });
    const service = new SocialAgentProcessingService(routing as never, inbox as never, handoff);
    return { routing, inbox, handoff, request, service };
}

afterEach(() => vi.unstubAllGlobals());

describe('SocialAgentProcessingService', () => {
    it('claims the exact inbound and assigned agent before handoff', async () => {
        const { service, routing, inbox, handoff } = setup();
        const result = await service.processRouted(10, 'cursor');
        expect(routing.listQueue).toHaveBeenCalledWith({ status: 'routed', limit: 10, afterId: 'cursor' });
        expect(inbox.getInboundMessage).toHaveBeenCalledWith('conv-1', 'conv-1:42');
        expect(routing.claimProcessing).toHaveBeenCalledWith('queue-1', 'agent-1');
        expect(handoff).toHaveBeenCalledWith('conv-1', 'conv-1:42', 'agent-1', 'queue-1');
        expect(routing.finishProcessing).toHaveBeenCalledWith('queue-1', 'agent-1', 'completed', 'draft created');
        expect(result[0].outcome).toBe('processed');
    });

    it('skips existing claims and missing or mismatched sources', async () => {
        const { service, routing, inbox, handoff } = setup([
            { ...item, processing: { state: 'uncertain' } },
            { ...item, id: 'queue-2' },
        ]);
        inbox.getInboundMessage.mockResolvedValue({ ...inbound, accountId: 'other' });
        const result = await service.processRouted();
        expect(result.map(r => r.outcome)).toEqual(['skipped', 'skipped']);
        expect(routing.claimProcessing).not.toHaveBeenCalled();
        expect(handoff).not.toHaveBeenCalled();
    });

    it('does not hand off when the claim fails', async () => {
        const { service, routing, handoff } = setup();
        routing.claimProcessing.mockResolvedValue(false);
        expect((await service.processRouted())[0].outcome).toBe('skipped');
        expect(handoff).not.toHaveBeenCalled();
    });

    it('marks a failed handoff uncertain rather than retrying', async () => {
        const { service, routing, handoff } = setup();
        handoff.mockRejectedValue(new Error('interrupted'));
        expect((await service.processRouted())[0].outcome).toBe('failed');
        expect(routing.finishProcessing).toHaveBeenCalledWith('queue-1', 'agent-1', 'uncertain', 'interrupted');
        expect(handoff).toHaveBeenCalledTimes(1);
    });

    it('requires an exclusive lock and never starts work without it', async () => {
        const { service, request, routing, handoff } = setup();
        request.mockImplementation(async (_name, _options, callback) => callback(null));
        await expect(service.processRouted()).rejects.toThrow('already running');
        expect(routing.listQueue).not.toHaveBeenCalled();
        expect(handoff).not.toHaveBeenCalled();
    });
});
