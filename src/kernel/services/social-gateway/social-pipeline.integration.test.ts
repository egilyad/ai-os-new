import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
    tables: new Map<string, Map<string, any>>(),
    tail: Promise.resolve(),
}));
vi.mock('../database-service', () => {
    const table = (name: string) => {
        const rows = () => {
            if (!state.tables.has(name)) state.tables.set(name, new Map());
            return state.tables.get(name)!;
        };
        const query = (filter: (row: any) => boolean, field = 'createdAt') => ({
            toArray: async () => [...rows().values()].filter(filter),
            sortBy: async (key: string) => [...rows().values()].filter(filter).sort((a, b) => a[key] - b[key]),
        });
        return {
            get: async (id: string) => rows().get(id),
            put: async (row: { id: string }) => { rows().set(row.id, row); return row.id; },
            add: async (row: { id: string }) => {
                if (rows().has(row.id)) throw new Error('ConstraintError');
                rows().set(row.id, row); return row.id;
            },
            toArray: async () => [...rows().values()],
            where: (field: string) => ({ equals: (value: unknown) => query(row => row[field] === value) }),
            orderBy: (field: string) => query(() => true, field),
        };
    };
    const db: Record<string, any> = {};
    for (const name of ['socialMessages', 'socialConversations', 'socialUpdateCursors',
        'socialRoutingQueue', 'socialRoutingRules', 'socialDrafts', 'invocations', 'directorSessions']) db[name] = table(name);
    db.transaction = async (...args: any[]) => {
        const run = state.tail.then(() => args[args.length - 1]());
        state.tail = run.then(() => undefined, () => undefined);
        return run;
    };
    return { getDexieDb: () => db };
});

import { TelegramUpdateService } from './telegram-update-service';
import { SocialRoutingService } from './social-routing-service';
import { SocialInboxService } from './social-inbox-service';
import { SocialAgentProcessingService } from './social-agent-processing-service';
import { SocialDraftService } from './social-draft-service';
import { createAssistantSocialActions } from '../assistant/assistant-social-actions';

const conversationId = 'telegram:bot:123';
const inboundId = conversationId + ':7';
const queueId = 'telegram:bot:' + inboundId;
const input = { conversationId, inboundMessageId: inboundId, invocationId: 'inv-1',
    sessionId: 'assistant:inv-1', agentId: 'worker' };

describe('Social pipeline integration', () => {
    beforeEach(() => {
        state.tables.clear();
        state.tail = Promise.resolve();
        vi.stubGlobal('navigator', { locks: { request: async (_name: string, _options: unknown, cb: (lock: object) => unknown) => cb({}) } });
    });
    afterEach(() => vi.unstubAllGlobals());

    it('deduplicates ingestion, routes, drafts, approves and sends explicitly', async () => {
        const bus = { on: vi.fn(() => () => {}), emit: vi.fn() };
        const update = { update_id: 40, message: { message_id: 7, date: 1800000000,
            chat: { id: 123, type: 'private' }, from: { id: 456 }, text: 'Hello' } };
        const telegram = { getUpdates: vi.fn(async () => [update]) };
        const ingestion = new TelegramUpdateService(telegram as never, bus as never);
        const routing = new SocialRoutingService(bus as never);
        const inbox = new SocialInboxService(bus as never);
        const drafts = new SocialDraftService(bus as never);
        await ingestion.pollOnce('bot');
        await ingestion.pollOnce('bot');
        expect(state.tables.get('socialMessages')?.size).toBe(1);
        expect(state.tables.get('socialRoutingQueue')?.size).toBe(1);
        await routing.assignConversation(conversationId, 'worker', 'user');
        await routing.processPending();
        const handoff = vi.fn(async () => {
            expect(await routing.resolveProcessingAgent(queueId, conversationId, '7')).toBe('worker');
            state.tables.set('invocations', new Map([['inv-1', {
                id: 'inv-1', status: 'done', source: 'social-inbox', contextType: 'social-message',
                contextRef: conversationId, callerId: 'social:' + conversationId + ':7',
                sessionRef: { kind: 'conversation', ref: 'assistant:inv-1' },
                resolvedAgents: [{ id: 'worker' }], assistantResponse: 'Reply',
            }]]));
            await drafts.createFromAssistantInvocation(input);
            return { ok: true, detail: 'draft created' };
        });
        const processor = new SocialAgentProcessingService(routing, inbox, handoff);
        expect((await processor.processRouted())[0].outcome).toBe('processed');
        expect((await processor.processRouted())[0].outcome).toBe('skipped');
        expect(handoff).toHaveBeenCalledTimes(1);
        const id = 'social-draft:' + inboundId;
        const sendText = vi.fn(async () => ({ status: 'accepted', platformMessageId: '8', acceptedAt: 123 }));
        const gateway = { sendText } as never;
        await expect(drafts.sendApproved(id, gateway)).rejects.toThrow('Only approved');
        expect(sendText).not.toHaveBeenCalled();
        await drafts.review(id, 'approved');
        expect((await drafts.sendApproved(id, gateway)).status).toBe('sent');
        await expect(drafts.sendApproved(id, gateway)).rejects.toThrow('Only approved');
        expect(sendText).toHaveBeenCalledTimes(1);
        routing.destroy();
        ingestion.destroy();
    });

    it('retains uncertain claim after interruption and reconciles without rerunning agent', async () => {
        const bus = { on: vi.fn(() => () => {}), emit: vi.fn() };
        const ingestion = new TelegramUpdateService({ getUpdates: async () => [{
            update_id: 40, message: { message_id: 7, date: 1800000000, chat: { id: 123, type: 'private' }, text: 'Hello' },
        }] } as never, bus as never);
        const routing = new SocialRoutingService(bus as never);
        const inbox = new SocialInboxService(bus as never);
        const drafts = new SocialDraftService(bus as never);
        await ingestion.pollOnce('bot');
        await routing.assignConversation(conversationId, 'worker', 'user');
        await routing.processPending();
        const handoff = vi.fn(async () => { throw new Error('interrupted'); });
        const processor = new SocialAgentProcessingService(routing, inbox, handoff);
        expect((await processor.processRouted())[0].outcome).toBe('failed');
        expect((await processor.processRouted())[0].outcome).toBe('skipped');
        expect(handoff).toHaveBeenCalledTimes(1);
        await expect(routing.reconcileProcessing(queueId, 'worker', 'missing')).rejects.toThrow('Matching durable draft');
        state.tables.set('invocations', new Map([['inv-1', {
            id: 'inv-1', status: 'done', source: 'social-inbox', contextType: 'social-message',
            contextRef: conversationId, callerId: 'social:' + conversationId + ':7',
            sessionRef: { kind: 'conversation', ref: 'assistant:inv-1' },
            resolvedAgents: [{ id: 'worker' }], assistantResponse: 'Recovered reply',
        }]]));
        const draft = await drafts.createFromAssistantInvocation(input);
        await routing.reconcileProcessing(queueId, 'worker', draft.id);
        expect((await routing.getQueueItem(queueId))?.processing?.state).toBe('completed');
        expect((await processor.processRouted())[0].outcome).toBe('skipped');
        expect(handoff).toHaveBeenCalledTimes(1);
        expect(draft.status).toBe('draft');
        routing.destroy();
        ingestion.destroy();
    });

    it('recovers through the Assistant action using the persisted invocation and claim', async () => {
        const bus = { on: vi.fn(() => () => {}), emit: vi.fn() };
        const ingestion = new TelegramUpdateService({ getUpdates: async () => [{
            update_id: 40, message: { message_id: 7, date: 1800000000, chat: { id: 123, type: 'private' }, text: 'Hello' },
        }] } as never, bus as never);
        const routing = new SocialRoutingService(bus as never);
        const inbox = new SocialInboxService(bus as never);
        const drafts = new SocialDraftService(bus as never);
        await ingestion.pollOnce('bot');
        await routing.assignConversation(conversationId, 'worker', 'user');
        await routing.processPending();
        expect(await routing.claimProcessing(queueId, 'worker')).toBe(true);
        await routing.finishProcessing(queueId, 'worker', 'uncertain', 'interrupted');
        const invocation = {
            id: 'inv-1', status: 'done', source: 'social-inbox', contextType: 'social-message',
            contextRef: conversationId, callerId: 'social:' + conversationId + ':7',
            sessionRef: { kind: 'conversation', ref: 'assistant:inv-1' },
            resolvedAgents: [{ id: 'worker' }], assistantResponse: 'Recovered reply',
        };
        state.tables.set('invocations', new Map([['inv-1', invocation]]));
        const invoke = vi.fn();
        const sendText = vi.fn();
        const findByCaller = vi.fn(async () => invocation);
        const action = createAssistantSocialActions({
            routing, inbox, drafts, invocation: { invoke, findByCaller } as never,
            gateway: { sendText } as never,
        }).find(a => a.id === 'social.routing.processing.reconcile')!;
        expect(await action.run({ queueId })).toMatchObject({ ok: true });
        expect((await routing.getQueueItem(queueId))?.processing?.state).toBe('completed');
        expect((await drafts.get('social-draft:' + inboundId))?.content).toBe('Recovered reply');
        expect(await action.run({ queueId })).toMatchObject({ ok: false });
        expect(invoke).not.toHaveBeenCalled();
        expect(sendText).not.toHaveBeenCalled();
        routing.destroy();
        ingestion.destroy();
    });
});
