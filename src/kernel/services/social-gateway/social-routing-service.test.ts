import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
    conversations: new Map<string, any>(),
    routingQueue: new Map<string, any>(),
    routingRules: new Map<string, any>(),
    drafts: new Map<string, any>(),
    transactionTail: Promise.resolve(),
}));

vi.mock('../database-service', () => {
    const conversationTable = {
        get: async (id: string) => state.conversations.get(id),
        put: async (record: { id: string }) => {
            state.conversations.set(record.id, record);
            return record.id;
        },
    };
    const rulesTable = {
        get: async (id: string) => state.routingRules.get(id),
        add: async (record: { id: string }) => {
            if (state.routingRules.has(record.id)) throw new Error('Duplicate rule');
            state.routingRules.set(record.id, record);
            return record.id;
        },
        put: async (record: { id: string }) => {
            state.routingRules.set(record.id, record);
            return record.id;
        },
        delete: async (id: string) => state.routingRules.delete(id),
        toArray: async () => [...state.routingRules.values()],
    };
    const queueTable = {
        get: async (id: string) => state.routingQueue.get(id),
        put: async (record: { id: string }) => {
            state.routingQueue.set(record.id, record);
            return record.id;
        },
        update: async (id: string, changes: Record<string, unknown>) => {
            const current = state.routingQueue.get(id);
            if (current) state.routingQueue.set(id, { ...current, ...changes });
            return current ? 1 : 0;
        },
        orderBy: () => ({ toArray: async () => [...state.routingQueue.values()].sort((a, b) => a.createdAt - b.createdAt) }),
        where: (field: string) => ({
            equals: (value: unknown) => ({
                sortBy: async () => [...state.routingQueue.values()].filter((item) => item[field] === value).sort((a, b) => a.createdAt - b.createdAt),
                toArray: async () => [...state.routingQueue.values()].filter((item) => item[field] === value),
            }),
        }),
    };
    return {
        getDexieDb: () => ({
            socialConversations: conversationTable,
            socialRoutingQueue: queueTable,
            socialRoutingRules: rulesTable,
            socialDrafts: { get: async (id: string) => state.drafts.get(id) },
            transaction: async (...args: any[]) => {
                const run = state.transactionTail.then(() => args[args.length - 1]());
                state.transactionTail = run.then(() => undefined, () => undefined);
                return run;
            },
        }),
    };
});

import { EVENTS } from '../../events/event-registry';
import { SocialRoutingService } from './social-routing-service';

describe('SocialRoutingService', () => {
    let handlers: Map<string, (payload: any) => void>;
    let emit: ReturnType<typeof vi.fn>;
    let service: SocialRoutingService;

    beforeEach(() => {
        state.conversations.clear();
        state.routingQueue.clear();
        state.routingRules.clear();
        state.drafts.clear();
        state.transactionTail = Promise.resolve();
        handlers = new Map();
        emit = vi.fn();
        const eventBus = {
            on: vi.fn((event: string, callback: (payload: any) => void) => {
                handlers.set(event, callback);
                return () => handlers.delete(event);
            }),
            emit,
        };
        service = new SocialRoutingService(eventBus as never);
        state.conversations.set('c1', {
            id: 'c1', platform: 'telegram', accountId: 'bot-1', recipientId: '123',
            lastMessageAt: 10, unreadCount: 1, createdAt: 1, updatedAt: 10,
        });
    });

    it('persists assignment and supports reassignment and unassignment', async () => {
        await expect(service.assignConversation('c1', 'agent-a', 'user'))
            .resolves.toMatchObject({ assignedAgentId: 'agent-a', updatedBy: 'user' });
        await expect(service.assignConversation('c1', 'agent-b', 'user'))
            .resolves.toMatchObject({ assignedAgentId: 'agent-b' });
        await expect(service.unassignConversation('c1', 'user'))
            .resolves.toMatchObject({ assignedAgentId: null, updatedBy: 'user' });
        expect(state.conversations.get('c1').assignedAgentId).toBeUndefined();
    });

    it('returns null for a missing conversation and rejects invalid assignment input', async () => {
        await expect(service.getAssignment('missing')).resolves.toBeNull();
        await expect(service.assignConversation('missing', 'agent-a', 'user')).rejects.toThrow('not found');
        await expect(service.assignConversation('c1', ' ', 'user')).rejects.toThrow('agentId is required');
    });

    it('routes inbound messages to the assigned agent without sending or starting an agent', async () => {
        await service.assignConversation('c1', 'agent-a', 'user');
        const message = {
            platform: 'telegram' as const, accountId: 'bot-1', conversationId: 'c1',
            platformMessageId: 'm-1', recipientId: '123', senderId: 'user-1',
            text: 'hello', sentAt: 11, receivedAt: 12,
        };
        handlers.get(EVENTS.SOCIAL_MESSAGE_RECEIVED)!(message);
        await vi.waitFor(() => expect(emit).toHaveBeenCalledWith(EVENTS.SOCIAL_MESSAGE_ROUTED, expect.objectContaining({
            conversationId: 'c1', platformMessageId: 'm-1',
            assignedAgentId: 'agent-a', routingStatus: 'assigned',
        })));
        expect(emit).not.toHaveBeenCalledWith(EVENTS.SOCIAL_MESSAGE_ACCEPTED, expect.anything());
        expect([...state.routingQueue.values()]).toHaveLength(1);
        expect([...state.routingQueue.values()][0]).toMatchObject({ status: 'routed', assignedAgentId: 'agent-a' });
    });

    it('routes to the explicit unassigned fallback when no agent is assigned', async () => {
        const result = await service.routeInboundMessage({
            platform: 'telegram', accountId: 'bot-1', conversationId: 'c1', platformMessageId: 'm-2',
        });
        expect(result).toMatchObject({ assignedAgentId: null, routingStatus: 'unassigned' });
        expect(emit).toHaveBeenCalledWith(EVENTS.SOCIAL_MESSAGE_ROUTED, result);
    });


    it('recovers a durable queued record after the original event is gone', async () => {
        state.routingQueue.set('telegram:bot-1:c1:m-recover', {
            id: 'telegram:bot-1:c1:m-recover',
            platform: 'telegram',
            accountId: 'bot-1',
            conversationId: 'c1',
            platformMessageId: 'm-recover',
            status: 'queued',
            attempts: 0,
            createdAt: 20,
            updatedAt: 20,
        });
        const result = await service.processPending();
        expect(result).toEqual({ processed: 1, failed: 0 });
        expect(state.routingQueue.get('telegram:bot-1:c1:m-recover')).toMatchObject({
            status: 'routed',
            attempts: 1,
        });
        expect(emit).toHaveBeenCalledWith(EVENTS.SOCIAL_MESSAGE_ROUTED, expect.objectContaining({
            conversationId: 'c1',
            platformMessageId: 'm-recover',
            routingStatus: 'unassigned',
        }));
    });

    it('does not emit a second routed event when a queue record is already routed', async () => {
        const message = {
            platform: 'telegram' as const,
            accountId: 'bot-1',
            conversationId: 'c1',
            platformMessageId: 'm-idempotent',
        };
        const first = await service.routeInboundMessage(message);
        const eventCount = emit.mock.calls.filter(([event]) => event === EVENTS.SOCIAL_MESSAGE_ROUTED).length;
        const second = await service.routeInboundMessage(message);
        expect(second).toEqual(first);
        expect(emit.mock.calls.filter(([event]) => event === EVENTS.SOCIAL_MESSAGE_ROUTED)).toHaveLength(eventCount);
    });

    it('orders matching rules by priority and persists the applied rule decision', async () => {
        await service.createRule({
            id: 'rule-low', name: 'Low priority', platform: 'telegram',
            targetAgentId: 'agent-low', priority: 10,
        });
        await service.createRule({
            id: 'rule-high', name: 'High priority', platform: 'telegram',
            targetAgentId: 'agent-high', priority: 90,
        });
        const result = await service.routeInboundMessage({
            platform: 'telegram', accountId: 'bot-1', conversationId: 'c1', platformMessageId: 'm-rule',
        });
        expect(result).toMatchObject({
            assignedAgentId: 'agent-high',
            routingStatus: 'assigned',
            decisionSource: 'rule',
            matchedRuleId: 'rule-high',
        });
        expect(state.routingQueue.get('telegram:bot-1:c1:m-rule')).toMatchObject({
            assignedAgentId: 'agent-high',
            decisionSource: 'rule',
            matchedRuleId: 'rule-high',
            status: 'routed',
        });
    });

    it('keeps manual assignments ahead of rules unless a rule explicitly overrides them', async () => {
        await service.assignConversation('c1', 'agent-manual', 'user');
        await service.createRule({
            id: 'rule-normal', name: 'Normal rule', targetAgentId: 'agent-rule', priority: 100,
        });
        const manual = await service.routeInboundMessage({
            platform: 'telegram', accountId: 'bot-1', conversationId: 'c1', platformMessageId: 'm-manual',
        });
        expect(manual).toMatchObject({
            assignedAgentId: 'agent-manual',
            decisionSource: 'manual',
            matchedRuleId: null,
        });

        await service.createRule({
            id: 'rule-override', name: 'Override rule', targetAgentId: 'agent-override',
            priority: 50, overrideManualAssignment: true,
        });
        const overridden = await service.routeInboundMessage({
            platform: 'telegram', accountId: 'bot-1', conversationId: 'c1', platformMessageId: 'm-override',
        });
        expect(overridden).toMatchObject({
            assignedAgentId: 'agent-override',
            decisionSource: 'rule',
            matchedRuleId: 'rule-override',
        });
        expect(state.conversations.get('c1').assignedAgentId).toBe('agent-manual');
    });

    it('selects an explicitly overriding rule even when a higher-priority ordinary rule matches', async () => {
        await service.assignConversation('c1', 'agent-manual', 'user');
        await service.createRule({
            id: 'ordinary-high', name: 'Ordinary high', targetAgentId: 'agent-ordinary',
            priority: 900, overrideManualAssignment: false,
        });
        await service.createRule({
            id: 'override-low', name: 'Override low', targetAgentId: 'agent-override',
            priority: 10, overrideManualAssignment: true,
        });
        const result = await service.routeInboundMessage({
            platform: 'telegram', accountId: 'bot-1', conversationId: 'c1', platformMessageId: 'm-override-selection',
        });
        expect(result).toMatchObject({
            assignedAgentId: 'agent-override',
            decisionSource: 'rule',
            matchedRuleId: 'override-low',
        });
    });

    it('lists durable routing decision history newest first for a conversation', async () => {
        await service.routeInboundMessage({
            platform: 'telegram', accountId: 'bot-1', conversationId: 'c1', platformMessageId: 'm-history-1',
        });
        await service.routeInboundMessage({
            platform: 'telegram', accountId: 'bot-1', conversationId: 'c1', platformMessageId: 'm-history-2',
        });
        const history = await service.listDecisionHistory({ conversationId: 'c1' });
        expect(history).toHaveLength(2);
        expect(history[0].platformMessageId).toBe('m-history-2');
        expect(history[1].platformMessageId).toBe('m-history-1');
        await expect(service.listDecisionHistory({ conversationId: ' ' })).rejects.toThrow('conversationId is required');
    });

    it('skips busy available-only targets and selects the next available matching rule', async () => {
        const availability = new Map([
            ['agent-busy', 'busy' as const],
            ['agent-ready', 'available' as const],
        ]);
        const availabilityCalls = new Map<string, number>();
        const serviceWithAvailability = new SocialRoutingService(eventBus as never, {
            getAvailability: (agentId) => {
                const calls = (availabilityCalls.get(agentId) ?? 0) + 1;
                availabilityCalls.set(agentId, calls);
                return {
                    agentId,
                    // Simulate the state changing immediately after the rule match.
                    status: calls > 1 ? 'busy' : availability.get(agentId) ?? 'unknown',
                    observedAt: 123,
                    source: 'agent-service',
                };
            },
        });
        await serviceWithAvailability.createRule({
            id: 'busy-first', name: 'Busy first', targetAgentId: 'agent-busy',
            priority: 100, availabilityPolicy: 'available_only',
        });
        await serviceWithAvailability.createRule({
            id: 'ready-second', name: 'Ready second', targetAgentId: 'agent-ready',
            priority: 50, availabilityPolicy: 'available_only',
        });
        const result = await serviceWithAvailability.routeInboundMessage({
            platform: 'telegram', accountId: 'bot-1', conversationId: 'c1', platformMessageId: 'm-availability',
        });
        expect(result).toMatchObject({
            assignedAgentId: 'agent-ready',
            decisionSource: 'rule',
            matchedRuleId: 'ready-second',
            availabilityStatus: 'available',
            availabilityObservedAt: 123,
            availabilitySource: 'agent-service',
        });
        expect(state.routingQueue.get('telegram:bot-1:c1:m-availability')).toMatchObject({
            availabilityStatus: 'available',
            availabilityObservedAt: 123,
            availabilitySource: 'agent-service',
        });
        expect(availabilityCalls.get('agent-ready')).toBe(1);
        serviceWithAvailability.destroy();
    });

    it('returns stored availability metadata for an already routed queue item', async () => {
        const first = await service.routeInboundMessage({
            platform: 'telegram', accountId: 'bot-1', conversationId: 'c1', platformMessageId: 'm-repeat',
        });
        const second = await service.routeInboundMessage({
            platform: 'telegram', accountId: 'bot-1', conversationId: 'c1', platformMessageId: 'm-repeat',
        });
        expect(second).toMatchObject({
            availabilityStatus: first.availabilityStatus,
            availabilityObservedAt: first.availabilityObservedAt,
            availabilitySource: first.availabilitySource,
        });
    });

    it('fails closed for available-only rules when availability is unknown', async () => {
        const serviceWithUnknownAvailability = new SocialRoutingService(eventBus as never, {
            getAvailability: (agentId) => ({
                agentId, status: 'unknown', observedAt: 456, source: 'unavailable',
            }),
        });
        await serviceWithUnknownAvailability.createRule({
            id: 'unknown-target', name: 'Unknown target', targetAgentId: 'agent-unknown',
            availabilityPolicy: 'available_only',
        });
        const result = await serviceWithUnknownAvailability.routeInboundMessage({
            platform: 'telegram', accountId: 'bot-1', conversationId: 'c1', platformMessageId: 'm-unknown',
        });
        expect(result).toMatchObject({
            assignedAgentId: null,
            decisionSource: 'fallback',
            matchedRuleId: null,
            availabilityStatus: 'unknown',
        });
        serviceWithUnknownAvailability.destroy();
    });

    it('exposes unknown availability when no provider is registered', () => {
        expect(service.getAgentAvailability('agent-missing')).toMatchObject({
            agentId: 'agent-missing',
            status: 'unknown',
            source: 'unavailable',
        });
    });

    it('ignores disabled and non-matching account/platform rules', async () => {
        await service.createRule({
            id: 'disabled', name: 'Disabled', targetAgentId: 'agent-disabled', enabled: false, priority: 500,
        });
        await service.createRule({
            id: 'wrong-account', name: 'Wrong account', platform: 'telegram',
            accountId: 'other-bot', targetAgentId: 'agent-other', priority: 400,
        });
        await service.createRule({
            id: 'wrong-platform', name: 'Wrong platform', platform: 'whatsapp',
            targetAgentId: 'agent-whatsapp', priority: 300,
        });
        const result = await service.routeInboundMessage({
            platform: 'telegram', accountId: 'bot-1', conversationId: 'c1', platformMessageId: 'm-no-match',
        });
        expect(result).toMatchObject({
            assignedAgentId: null,
            decisionSource: 'fallback',
            matchedRuleId: null,
        });
    });

    it('supports validated rule updates, filtering and deletion', async () => {
        const created = await service.createRule({
            id: 'rule-edit', name: 'Initial', targetAgentId: 'agent-a', priority: 1,
        });
        expect(created.enabled).toBe(true);
        expect(created.overrideManualAssignment).toBe(false);
        await service.updateRule('rule-edit', { name: 'Updated', enabled: false, priority: 5 });
        await expect(service.listRules({ enabled: false })).resolves.toMatchObject([
            { id: 'rule-edit', name: 'Updated', enabled: false, priority: 5 },
        ]);
        await expect(service.updateRule('rule-edit', { priority: 10001 })).rejects.toThrow();
        await expect(service.deleteRule('rule-edit')).resolves.toBe(true);
        await expect(service.deleteRule('rule-edit')).resolves.toBe(false);
    });

    it('unsubscribes on destroy', () => {
        service.destroy();
        expect(handlers.has(EVENTS.SOCIAL_MESSAGE_RECEIVED)).toBe(false);
    });

    it('claims a rule decision without changing the conversation owner', async () => {
        await service.createRule({ id: 'r', name: 'Rule', targetAgentId: 'rule-agent' });
        await service.routeInboundMessage({ platform: 'telegram', accountId: 'bot-1', conversationId: 'c1', platformMessageId: 'm' });
        const item = [...state.routingQueue.values()][0];
        expect(item.assignmentSnapshot).toEqual({ agentId: null, updatedAt: null });
        expect(await service.claimProcessing(item.id, 'rule-agent')).toBe(true);
        expect(state.conversations.get('c1').assignedAgentId).toBeUndefined();
        expect(await service.resolveProcessingAgent(item.id, 'c1', 'm')).toBe('rule-agent');
        expect(await service.claimProcessing(item.id, 'rule-agent')).toBe(false);
        expect(await service.resolveProcessingAgent(item.id, 'c1', 'wrong')).toBeNull();
        await service.finishProcessing(item.id, 'rule-agent', 'uncertain', 'interrupted');
        expect(await service.resolveProcessingAgent(item.id, 'c1', 'm')).toBeNull();
        expect(await service.claimProcessing(item.id, 'rule-agent')).toBe(false);
    });

    it('invalidates a rule claim when manual assignment changes', async () => {
        await service.createRule({ id: 'r', name: 'Rule', targetAgentId: 'rule-agent' });
        await service.routeInboundMessage({ platform: 'telegram', accountId: 'bot-1', conversationId: 'c1', platformMessageId: 'm' });
        const item = [...state.routingQueue.values()][0];
        expect(await service.claimProcessing(item.id, 'rule-agent')).toBe(true);
        await service.assignConversation('c1', 'manual-agent', 'user');
        expect(await service.resolveProcessingAgent(item.id, 'c1', 'm')).toBeNull();
    });

    it('does not claim a legacy rule decision without a snapshot', async () => {
        await service.createRule({ id: 'r', name: 'Rule', targetAgentId: 'rule-agent' });
        await service.routeInboundMessage({ platform: 'telegram', accountId: 'bot-1', conversationId: 'c1', platformMessageId: 'm' });
        const item = [...state.routingQueue.values()][0];
        delete item.assignmentSnapshot;
        expect(await service.claimProcessing(item.id, 'rule-agent')).toBe(false);
    });

    it('reconciles a running claim only with a matching durable draft', async () => {
        await service.assignConversation('c1', 'agent-a', 'user');
        await service.routeInboundMessage({ platform: 'telegram', accountId: 'bot-1', conversationId: 'c1', platformMessageId: 'm1' });
        const id = 'telegram:bot-1:c1:m1';
        expect(await service.claimProcessing(id, 'agent-a')).toBe(true);
        await expect(service.reconcileProcessing(id, 'agent-a', 'missing')).rejects.toThrow('Matching durable draft');
        state.drafts.set('draft1', { id: 'draft1', conversationId: 'c1', inboundMessageId: 'c1:m1', agentId: 'agent-b' });
        await expect(service.reconcileProcessing(id, 'agent-a', 'draft1')).rejects.toThrow('Matching durable draft');
        state.drafts.get('draft1').agentId = 'agent-a';
        await service.reconcileProcessing(id, 'agent-a', 'draft1');
        expect(state.routingQueue.get(id).processing.state).toBe('completed');
        expect(await service.claimProcessing(id, 'agent-a')).toBe(false);
        await expect(service.reconcileProcessing(id, 'agent-a', 'draft1')).rejects.toThrow('No matching recoverable');
    });

    it('allows reconciliation of uncertain claims but never reclaims them', async () => {
        await service.assignConversation('c1', 'agent-a', 'user');
        await service.routeInboundMessage({ platform: 'telegram', accountId: 'bot-1', conversationId: 'c1', platformMessageId: 'm2' });
        const id = 'telegram:bot-1:c1:m2';
        expect(await service.claimProcessing(id, 'agent-a')).toBe(true);
        await service.finishProcessing(id, 'agent-a', 'uncertain', 'interrupted');
        expect(await service.claimProcessing(id, 'agent-a')).toBe(false);
        state.drafts.set('draft2', { id: 'draft2', conversationId: 'c1', inboundMessageId: 'c1:m2', agentId: 'agent-a' });
        await service.reconcileProcessing(id, 'agent-a', 'draft2');
        expect(state.routingQueue.get(id).processing.state).toBe('completed');
    });
});
