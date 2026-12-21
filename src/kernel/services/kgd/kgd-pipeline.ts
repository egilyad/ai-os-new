import type { CorpusRef, KgdClaimsExtractionResult, KgdCrossCheckResult, KgdSourceDocument } from '../../contracts/kgd';
import type { KgdService } from './kgd-service';
import { KgdClaimsExtractor } from './kgd-claims-extractor';
import { KgdCrossCheckVerifier, attachKgdContradictions } from './kgd-cross-check-verifier';
import type { CoverageThresholds } from './coverage-map-builder';

export interface RunKgdPipelineInput {
  readonly corpus: CorpusRef;
  readonly sources: readonly KgdSourceDocument[];
  readonly topicIds: readonly string[];
  readonly dimensions: readonly string[];
  readonly provider: string;
  readonly model: string;
  readonly thresholds?: Partial<CoverageThresholds>;
}

export interface KgdPipelineResult {
  readonly analysis: Awaited<ReturnType<KgdService['analyze']>>;
  readonly extraction: KgdClaimsExtractionResult;
  readonly crossCheck: KgdCrossCheckResult;
}

/** Orchestrates the complete model-assisted KGD pass over one immutable corpus snapshot. */
export class KgdPipeline {
  constructor(
    private readonly extractor: KgdClaimsExtractor,
    private readonly verifier: KgdCrossCheckVerifier,
    private readonly analysisService: KgdService,
  ) {}

  async run(input: RunKgdPipelineInput): Promise<KgdPipelineResult> {
    const snapshotSources = new Set(input.corpus.sourceIds);
    const suppliedSources = new Set(input.sources.map((source) => source.sourceId));
    if (suppliedSources.size !== input.sources.length ||
        suppliedSources.size !== snapshotSources.size ||
        [...snapshotSources].some((sourceId) => !suppliedSources.has(sourceId))) {
      throw new Error('KGD pipeline sources must exactly match the selected corpus snapshot.');
    }
    if (input.corpus.documentCount !== input.sources.length) {
      throw new Error('KGD pipeline source count does not match the corpus snapshot documentCount.');
    }

    const extraction = await this.extractor.extract({
      sources: input.sources,
      topicIds: input.topicIds,
      dimensions: input.dimensions,
      provider: input.provider,
      model: input.model,
    });
    const crossCheck = await this.verifier.verify({
      claims: extraction.claims,
      provider: input.provider,
      model: input.model,
    });
    const claims = attachKgdContradictions(extraction.claims, crossCheck);
    const persistedExtraction: KgdClaimsExtractionResult = { ...extraction, claims };
    const analysis = await this.analysisService.analyze({
      corpus: input.corpus,
      topicIds: input.topicIds,
      dimensions: input.dimensions,
      thresholds: input.thresholds,
      evidence: { claims: persistedExtraction, crossCheck },
      claims: claims.map(({ claimId, topicId, dimension, text, sourceId, confidence, contradictsClaimIds }) => ({
        claimId, topicId, dimension, text, sourceId, confidence, contradictsClaimIds,
      })),
    });
    return { analysis, extraction, crossCheck };
  }
}
