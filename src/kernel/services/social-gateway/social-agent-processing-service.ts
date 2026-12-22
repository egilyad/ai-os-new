import type { SocialRoutingService } from './social-routing-service';
import type { SocialInboxService } from './social-inbox-service';

export interface SocialProcessingResult {
    queueId: string;
    outcome: 'processed' | 'skipped' | 'failed';
    detail: string;
}

/** Explicit, bounded processing of routed messages. The handoff must use the
 * existing Invocation Engine and draft pipeline; it must never send messages.
 * No background subscription or automatic execution is installed here. */
export class SocialAgentProcessingService {
    constructor(
        private readonly routing: SocialRoutingService,
        private readonly inbox: SocialInboxService,
        private readonly handoff: (conversationId: string, inboundMessageId: string, expectedAgentId: string) => Promise<{ ok: boolean; detail: string }>,
    ) {}

    async processRouted(limit = 20, afterId?: string): Promise<SocialProcessingResult[]> {
        if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100) {
            throw new Error('Processing limit must be an integer from 1 to 100');
        }
        // Cross-tab exclusion is required: a local boolean cannot prevent two
        // windows from starting the same invocation simultaneously.
        if (typeof navigator === 'undefined' || !navigator.locks) {
            throw new Error('Web Locks are required for safe social processing');
        }
        return navigator.locks.request('social-agent-processing', { ifAvailable: true }, async (lock) => {
            if (!lock) throw new Error('Social processing is already running');
            const page = await this.routing.listQueue({ status: 'routed', limit, afterId });
            const results: SocialProcessingResult[] = [];
            for (const item of page.items) {
                if (item.processing) {
                    results.push({ queueId: item.id, outcome: 'skipped', detail: 'Existing processing claim: ' + item.processing.state });
                    continue;
                }
                if (!item.assignedAgentId) {
                    results.push({ queueId: item.id, outcome: 'skipped', detail: 'No routed agent' });
                    continue;
                }
                const assignment = await this.routing.getAssignment(item.conversationId);
                // The handoff resolves the current assignment. Do not silently
                // dispatch an old routing decision to a different agent.
                if (!assignment?.assignedAgentId || assignment.assignedAgentId !== item.assignedAgentId) {
                    results.push({ queueId: item.id, outcome: 'skipped', detail: 'Assignment changed or missing' });
                    continue;
                }
                const messageId = `${item.conversationId}:${item.platformMessageId}`;
                const inbound = await this.inbox.getInboundMessage(item.conversationId, messageId);
                if (!inbound || inbound.platform !== item.platform || inbound.accountId !== item.accountId) {
                    results.push({ queueId: item.id, outcome: 'skipped', detail: 'Inbound source missing or mismatched' });
                    continue;
                }
                if (!await this.routing.claimProcessing(item.id, item.assignedAgentId)) {
                    results.push({ queueId: item.id, outcome: 'skipped', detail: 'Claim unavailable or assignment changed' });
                    continue;
                }
                try {
                    const result = await this.handoff(item.conversationId, inbound.id, item.assignedAgentId);
                    await this.routing.finishProcessing(item.id, item.assignedAgentId, result.ok ? 'completed' : 'uncertain', result.detail);
                    results.push({ queueId: item.id, outcome: result.ok ? 'processed' : 'failed', detail: result.detail });
                } catch (error) {
                    const detail = error instanceof Error ? error.message : String(error);
                    // If persisting the outcome fails, the durable running claim
                    // remains in place and prevents automatic duplicate execution.
                    try { await this.routing.finishProcessing(item.id, item.assignedAgentId, 'uncertain', detail); } catch { /* retain claim */ }
                    results.push({ queueId: item.id, outcome: 'failed', detail });
                }
            }
            return results;
        });
    }
}
