import type { EkApprovalPort, EkSourceFetchPort, EkTrustPort } from '../../contracts/ek';
import type { KgdService } from '../kgd/kgd-service';
import { EnrichmentService } from './enrichment-service';
import { KgdEnrichmentCoordinator, type KgdEnrichmentResult } from './kgd-enrichment-coordinator';
import type { EkMaterialStore } from './dexie-ek-material-store';

/** Explicit ports are required: no implicit network access or auto-approval. */
export class EkWorkflow {
  constructor(
    private readonly kgd: Pick<KgdService, 'getAnalysis'>,
    private readonly store: EkMaterialStore,
  ) {}

  async run(
    input: Parameters<KgdEnrichmentCoordinator['enrich']>[0],
    ports: { source: EkSourceFetchPort; approval: EkApprovalPort; trust?: EkTrustPort },
  ): Promise<KgdEnrichmentResult> {
    const service = new EnrichmentService(ports.source, ports.approval, ports.trust);
    const result = await new KgdEnrichmentCoordinator(this.kgd, service).enrich(input);
    if (input.signal?.aborted) throw new DOMException('Enrichment aborted', 'AbortError');
    if (result.approved && result.materials.length) await this.store.putBatch(result.materials);
    return result;
  }
}
