import type { Phase } from './helpers';
import type { IEventBus } from '../types/interfaces';
import type { ICouncilService } from '../contracts/council';
import type { ToolRunnerService } from '../services/parity/tool-runner-service';
import type { ChatExecutor } from '../services/chat-executor';
import type { AssistantService } from '../services/assistant/assistant-service';
import type { AgentService } from '../services/agent-service';
import type { CrewService } from '../services/crew/crew-service';
import type { ConversationDirectorService } from '../services/conversation-director-service';
import type { DebateSyncManager } from '../services/debate-runtime/debate-sync-manager';
import type { InvocationEngineService } from '../services/invocation/invocation-engine-service';
import type { ISocialAdapter, ISocialChannelRegistry } from '../contracts/social-gateway';
import { SocialChannelRegistry } from '../services/social-gateway/social-channel-registry';
import { SocialGatewayService } from '../services/social-gateway/social-gateway-service';
import { TelegramSocialAdapter } from '../services/social-gateway/telegram-social-adapter';
import { TelegramUpdateService } from '../services/social-gateway/telegram-update-service';
import { SocialInboxService } from '../services/social-gateway/social-inbox-service';
import { SocialDraftService } from '../services/social-gateway/social-draft-service';
import { SocialRoutingService, type SocialAgentAvailabilityStatus } from '../services/social-gateway/social-routing-service';
import { telegramService } from '../services/telegram-service';

export const registerPhase113: Phase = ({ register }) => {
    register('socialChannelRegistry', () => new SocialChannelRegistry());
    register(
        'telegramSocialAdapterFactory',
        (container) => (agentId: string): ISocialAdapter => {
            const registry = container.get<ISocialChannelRegistry>('socialChannelRegistry');
            const existing = registry.get('telegram', agentId);
            if (existing) return existing;
            const adapter = new TelegramSocialAdapter(telegramService, agentId);
            registry.register(adapter);
            return adapter;
        },
    );
    register(
        'telegramUpdateService',
        (container) => new TelegramUpdateService(
            telegramService,
            container.get<IEventBus>('eventBus'),
        ),
    );
    register(
        'socialInboxService',
        (container) => new SocialInboxService(container.get<IEventBus>('eventBus')),
    );
    register(
        'socialDraftService',
        (container) => new SocialDraftService(container.get<IEventBus>('eventBus')),
    );
    register(
        'socialRoutingService',
        (container) => {
            const agentService = container.getOptional<AgentService>('agentService');
            const invocationEngine = container.getOptional<InvocationEngineService>('invocationEngineService');
            const conversationDirector = container.getOptional<ConversationDirectorService>('conversationDirectorService');
            const debateService = container.getOptional<DebateSyncManager>('debateService');
            const crewService = container.getOptional<CrewService>('crewService');
            const councilService = container.getOptional<ICouncilService>('councilService');
            const toolRunnerService = container.getOptional<ToolRunnerService>('toolRunnerService');
            const chatExecutor = container.getOptional<ChatExecutor>('chatService');
            const assistantService = container.getOptional<AssistantService>('projectAssistantService');
            return new SocialRoutingService(
                container.get<IEventBus>('eventBus'),
                agentService ? {
                    getAvailability: (agentId) => {
                        const agent = agentService.getAgents().find((item) => item.id === agentId);
                        if (!agent) {
                            return { agentId, status: 'unknown' as const, observedAt: Date.now(), source: 'unavailable' as const };
                        }
                        const activeInvocation = invocationEngine?.getActiveExecutionSnapshot(agentId);
                        if ((activeInvocation?.count ?? 0) > 0) {
                            return {
                                agentId,
                                status: 'busy' as const,
                                observedAt: activeInvocation!.observedAt ?? Date.now(),
                                source: 'invocation-engine' as const,
                            };
                        }
                        if (crewService?.getActiveAgentIds().includes(agentId)) {
                            return { agentId, status: 'busy' as const, observedAt: Date.now(), source: 'crew-service' as const };
                        }
                        if (councilService?.getActiveAgentIds().includes(agentId)) {
                            return { agentId, status: 'busy' as const, observedAt: Date.now(), source: 'council-service' as const };
                        }
                        const activeAssistantTurn = assistantService?.getActiveExecutionSnapshot(agentId);
                        if ((activeAssistantTurn?.count ?? 0) > 0) {
                            return {
                                agentId,
                                status: 'busy' as const,
                                observedAt: activeAssistantTurn!.observedAt ?? Date.now(),
                                source: 'assistant-service' as const,
                            };
                        }
                        const activeChatRequest = chatExecutor?.getActiveExecutionSnapshot(agentId);
                        if ((activeChatRequest?.count ?? 0) > 0) {
                            return {
                                agentId,
                                status: 'busy' as const,
                                observedAt: activeChatRequest!.observedAt ?? Date.now(),
                                source: 'chat-executor' as const,
                            };
                        }
                        const activeToolRun = toolRunnerService?.getActiveExecutionSnapshot(agentId);
                        if ((activeToolRun?.count ?? 0) > 0) {
                            return {
                                agentId,
                                status: 'busy' as const,
                                observedAt: activeToolRun!.observedAt ?? Date.now(),
                                source: 'tool-runner-service' as const,
                            };
                        }
                        const directorSession = conversationDirector?.getSession();
                        if (conversationDirector?.getState() === 'running' && directorSession?.currentParticipantId === agentId) {
                            return { agentId, status: 'busy' as const, observedAt: directorSession.updatedAt, source: 'conversation-director' as const };
                        }
                        if (debateService?.getActiveAgentIds().includes(agentId)) {
                            return { agentId, status: 'busy' as const, observedAt: Date.now(), source: 'debate-sync-manager' as const };
                        }
                        const snapshot = agentService.getLifecycleStateSnapshot(agentId);
                        const rawStatus = snapshot.state;
                        const status: SocialAgentAvailabilityStatus = rawStatus === 'ready' || rawStatus === 'idle'
                            ? 'available'
                            : rawStatus === 'busy'
                              ? 'busy'
                              : rawStatus === 'paused'
                                ? 'paused'
                                : rawStatus === 'initializing' || rawStatus === 'degraded' || rawStatus === 'errored' || rawStatus === 'terminated'
                                  ? 'unavailable'
                                  : 'unknown';
                        return {
                            agentId,
                            status,
                            observedAt: snapshot.observedAt ?? Date.now(),
                            source: snapshot.state ? 'agent-service' as const : 'unavailable' as const,
                        };
                    },
                } : undefined,
            );
        },
    );
    register(
        'socialGatewayService',
        (container) =>
            new SocialGatewayService(
                container.get<ISocialChannelRegistry>('socialChannelRegistry'),
                container.get<IEventBus>('eventBus'),
            ),
    );
};
