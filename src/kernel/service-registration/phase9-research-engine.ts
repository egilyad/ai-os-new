/**
 * Phase 9 — Research Engine.
 *
 * A-04: All services now use registerFactory (lazy instantiation).
 */
import type { Phase } from './helpers';
import { ResearchEngineService } from '../services/research-engine-service';
import { GeminiAugmentedResearchService } from '../services/gemini-research-service';
import type { GoogleGenAIService } from '../services/google-genai-service';
import type { KeyService } from '../services/key-management/key-service';
import type { ExternalSecretsService } from '../services/external-secrets-service';
import { ResearchGatewayClient } from '../services/research-gateway/gateway-client';
import { ResearchGatewayCredentialStore } from '../services/research-gateway/credential-store';
import type { ResearchGatewayPort } from '../contracts/research-gateway';
import type { SourceAdapterRegistry } from '../services/research-adapters/source-adapter-registry';

export const registerPhase9: Phase = ({ register }) => {

    register('researchGatewayCredentialStore', (c) => {
        const keyService = c.get<KeyService>('keyService');
        const externalSecrets = c.get<ExternalSecretsService>('externalSecretsService');
        return new ResearchGatewayCredentialStore({
            vault: keyService.vaultService,
            secrets: externalSecrets,
        });
    });

    register('researchGatewayClient', (c) => {
        const credentials = c.get<ResearchGatewayCredentialStore>('researchGatewayCredentialStore');
        return new ResearchGatewayClient({
            // Public Worker origin; bearer credentials remain in KeyVault.
            baseUrl: 'https://webmobile-ai-os-api.webmobile-ai-os.workers.dev',
            getAccessToken: () => credentials.getAccessToken(),
        });
    });

    register('researchEngine', (c) => {
        const eventBus = c.get<{ emit: (event: string, data?: unknown) => void }>('eventBus');
        const sourceAdapterRegistry = c.get<SourceAdapterRegistry>('sourceAdapterRegistry');
        const researchGateway = c.get<ResearchGatewayPort>('researchGatewayClient');
        return new ResearchEngineService({ eventBus, sourceAdapterRegistry, researchGateway });
    });

    register('geminiResearchService', (c) => {
        const researchEngine = c.get<ResearchEngineService>('researchEngine');
        const googleGenAI = c.get<GoogleGenAIService>('googleGenAIService');
        const sourceAdapterRegistry = c.get<SourceAdapterRegistry>('sourceAdapterRegistry');
        return new GeminiAugmentedResearchService({
            googleGenAI,
            researchEngine,
            sourceAdapterRegistry,
        });
    });
};
