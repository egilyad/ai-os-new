/** Phase 117 — Knowledge Gap Discovery extraction, cross-check and snapshot analysis. */
import type { Phase } from './helpers';
import type { KgdAnalysisStore } from '../contracts/kgd';
import type { ILLMClientService } from '../contracts/provider-adapter';
import { DexieKgdAnalysisStore } from '../services/kgd/dexie-kgd-analysis-store';
import { KgdService } from '../services/kgd/kgd-service';
import { KgdClaimsExtractor } from '../services/kgd/kgd-claims-extractor';
import { KgdCrossCheckVerifier } from '../services/kgd/kgd-cross-check-verifier';
import { KgdPipeline } from '../services/kgd/kgd-pipeline';

export const registerPhase117: Phase = ({ register }) => {
  register('kgdAnalysisStore', () => new DexieKgdAnalysisStore());
  register('kgdService', (container) =>
    new KgdService(container.get<KgdAnalysisStore>('kgdAnalysisStore')),
  );
  register('kgdClaimsExtractor', (container) =>
    new KgdClaimsExtractor(container.get<ILLMClientService>('llmClientService')),
  );
  register('kgdCrossCheckVerifier', (container) =>
    new KgdCrossCheckVerifier(container.get<ILLMClientService>('llmClientService')),
  );
  register('kgdPipeline', (container) =>
    new KgdPipeline(
      container.get<KgdClaimsExtractor>('kgdClaimsExtractor'),
      container.get<KgdCrossCheckVerifier>('kgdCrossCheckVerifier'),
      container.get<KgdService>('kgdService'),
    ),
  );
};
