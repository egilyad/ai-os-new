import type {
  CorpusRef,
  ExtractedClaim,
  GapRecord,
  KgdAnalysisRecord,
  KgdAnalysisStore,
} from '../../contracts/kgd';
import { buildCoverageMap, type CoverageThresholds } from './coverage-map-builder';
import { detectGapsFromCoverage } from './gap-detector';

export interface CreateKgdAnalysisInput {
  readonly corpus: CorpusRef;
  readonly topicIds: readonly string[];
  readonly dimensions: readonly string[];
  readonly claims: readonly ExtractedClaim[];
  readonly thresholds?: Partial<CoverageThresholds>;
  readonly evidence?: import('../../contracts/kgd').KgdAnalysisEvidence;
}

function requireUniqueNonEmpty(values: readonly string[], label: string): void {
  if (!Array.isArray(values) || values.some((value) => typeof value !== 'string' || !value.trim())) {
    throw new Error(`KGD ${label} must contain non-empty strings.`);
  }
  if (new Set(values).size !== values.length) {
    throw new Error(`KGD ${label} must be unique.`);
  }
}

export class KgdService {
  private readonly now: () => string;
  private readonly createId: () => string;

  constructor(
    private readonly store: KgdAnalysisStore,
    options: { now?: () => string; createId?: () => string } = {},
  ) {
    this.now = options.now ?? (() => new Date().toISOString());
    this.createId = options.createId ?? (() => globalThis.crypto.randomUUID());
  }

  async analyze(input: CreateKgdAnalysisInput): Promise<KgdAnalysisRecord> {
    const { corpus } = input;
    if (!corpus || !corpus.corpusId?.trim() || !corpus.snapshotId?.trim()) {
      throw new Error('KGD requires a concrete corpus and immutable snapshot reference.');
    }
    if (!Number.isInteger(corpus.documentCount) || corpus.documentCount < 0) {
      throw new Error('KGD corpus documentCount must be a non-negative integer.');
    }
    requireUniqueNonEmpty(corpus.sourceIds, 'corpus source IDs');
    if (corpus.documentCount !== corpus.sourceIds.length) {
      throw new Error('KGD corpus documentCount must equal the unique source ID count.');
    }
    requireUniqueNonEmpty(input.topicIds, 'topic IDs');
    requireUniqueNonEmpty(input.dimensions, 'dimensions');
    if (input.topicIds.length === 0 || input.dimensions.length === 0) {
      throw new Error('KGD analysis requires at least one topic and one dimension.');
    }

    const sourceIds = new Set(corpus.sourceIds);
    const topicIds = new Set(input.topicIds);
    const dimensions = new Set(input.dimensions);
    const claimIds = new Set<string>();
    for (const claim of input.claims) {
      if (!claim.claimId?.trim() || claimIds.has(claim.claimId)) {
        throw new Error('KGD claim IDs must be non-empty and unique within an analysis.');
      }
      claimIds.add(claim.claimId);
      if (!sourceIds.has(claim.sourceId)) {
        throw new Error(`KGD claim references a source outside the selected corpus snapshot: ${claim.sourceId}`);
      }
      if (!topicIds.has(claim.topicId) || !dimensions.has(claim.dimension)) {
        throw new Error(`KGD claim references an unknown topic or dimension: ${claim.claimId}`);
      }
      if (typeof claim.text !== 'string' || !claim.text.trim()) {
        throw new Error(`KGD claim text is required: ${claim.claimId}`);
      }
    }
    for (const claim of input.claims) {
      for (const contradictedId of claim.contradictsClaimIds ?? []) {
        if (!claimIds.has(contradictedId)) {
          throw new Error(`KGD contradiction references an unknown claim: ${contradictedId}`);
        }
      }
    }

    const timestamp = this.now();
    const coverageMap = buildCoverageMap({
      corpusId: corpus.corpusId,
      snapshotId: corpus.snapshotId,
      topicIds: input.topicIds,
      dimensions: input.dimensions,
      claims: input.claims,
      thresholds: input.thresholds,
      now: timestamp,
    });
    const record: KgdAnalysisRecord = {
      analysisId: this.createId(),
      corpus: { ...corpus, sourceIds: [...corpus.sourceIds] },
      topicIds: [...input.topicIds],
      coverageMap,
      gaps: detectGapsFromCoverage(coverageMap, timestamp),
      ...(input.evidence ? { evidence: structuredClone(input.evidence) } : {}),
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    await this.store.create(record);
    return record;
  }

  getAnalysis(analysisId: string): Promise<KgdAnalysisRecord | null> {
    return this.store.get(analysisId);
  }

  listAnalyses(): Promise<KgdAnalysisRecord[]> {
    return this.store.list();
  }

  async updateGapStatus(
    analysisId: string,
    gapId: string,
    status: GapRecord['status'],
  ): Promise<KgdAnalysisRecord> {
    const current = await this.store.get(analysisId);
    if (!current) throw new Error(`KGD analysis not found: ${analysisId}`);
    if (!['open', 'queued_for_enrichment', 'resolved', 'dismissed'].includes(status)) {
      throw new Error('KGD gap status is invalid.');
    }
    if (!current.gaps.some((gap) => gap.gapId === gapId)) {
      throw new Error(`KGD gap not found in analysis: ${gapId}`);
    }
    const updated: KgdAnalysisRecord = {
      ...current,
      gaps: current.gaps.map((gap) => gap.gapId === gapId ? { ...gap, status } : gap),
      updatedAt: (() => {
        const candidate = Date.parse(this.now());
        const previous = Date.parse(current.updatedAt);
        if (!Number.isFinite(candidate) || !Number.isFinite(previous)) {
          throw new Error('KGD update timestamps must be valid ISO timestamps.');
        }
        return new Date(Math.max(candidate, previous + 1)).toISOString();
      })(),
    };
    await this.store.save(updated, current.updatedAt);
    return updated;
  }
}
