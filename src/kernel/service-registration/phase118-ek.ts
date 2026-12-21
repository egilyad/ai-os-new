/** Phase 118 — Enriched Knowledge approval-gated retrieval and provenance persistence. */
import type { Phase } from './helpers';
import type { KgdAnalysisStore } from '../contracts/kgd';
import type { SourceAdapterRegistry } from '../services/research-adapters/source-adapter-registry';
import { DexieEkMaterialStore } from '../services/ek/dexie-ek-material-store';
import { EnrichmentService } from '../services/ek/enrichment-service';
import { ResearchRegistryEkSourcePort } from '../services/ek/ek-source-fetch-adapter';
import { KgdQueuedGapApprovalAdapter } from '../services/ek/kgd-gap-approval-adapter';
import { ConfiguredEkDomainTrustPolicy } from '../services/ek/domain-trust-policy';

export const registerPhase118: Phase = ({ register }) => {
  register('ekMaterialStore', () => new DexieEkMaterialStore());
  register('ekSourceFetchPort', (container) =>
    new ResearchRegistryEkSourcePort(container.get<SourceAdapterRegistry>('sourceAdapterRegistry')),
  );
  register('ekApprovalPort', (container) =>
    new KgdQueuedGapApprovalAdapter(container.get<KgdAnalysisStore>('kgdAnalysisStore')),
  );
  register('ekTrustPolicy', () => new ConfiguredEkDomainTrustPolicy());
  register('enrichmentService', (container) =>
    new EnrichmentService(
      container.get<KgdAnalysisStore>('kgdAnalysisStore'),
      container.get('ekSourceFetchPort'),
      container.get('ekApprovalPort'),
      container.get('ekTrustPolicy'),
      container.get('ekMaterialStore'),
    ),
  );
};
