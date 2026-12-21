import { z } from 'zod';
import type { KgdAnalysisRecord, KgdAnalysisStore } from '../../contracts/kgd';
import { getDexieDb } from '../database-service';

const ANALYSIS_PREFIX = 'kgd:analysis:';
const analysisKey = (id: string) => `${ANALYSIS_PREFIX}${id}`;
const nonEmpty = z.string().refine((value) => value.trim().length > 0);
const timestamp = nonEmpty.refine((value) => Number.isFinite(Date.parse(value)));
const confidence = z.number().finite().min(0).max(1);

const corpusSchema = z.object({
  corpusId: nonEmpty,
  snapshotId: nonEmpty,
  sourceIds: z.array(nonEmpty),
  documentCount: z.number().int().nonnegative(),
  createdAt: timestamp,
}).passthrough();

const coverageCellSchema = z.object({
  topicId: nonEmpty,
  dimension: nonEmpty,
  claimCount: z.number().int().nonnegative(),
  uniqueSourceCount: z.number().int().nonnegative(),
  avgConfidence: confidence,
  hasContradiction: z.boolean(),
  status: z.enum(['missing', 'thin', 'contradictory', 'covered']),
}).passthrough();

const coverageMapSchema = z.object({
  corpusId: nonEmpty,
  snapshotId: nonEmpty,
  dimensions: z.array(nonEmpty).min(1),
  cells: z.array(coverageCellSchema),
  generatedAt: timestamp,
}).passthrough();

const gapSchema = z.object({
  gapId: nonEmpty,
  corpusId: nonEmpty,
  topicId: nonEmpty,
  dimension: nonEmpty,
  kind: z.enum(['missing_coverage', 'single_source_bias', 'low_confidence', 'contradiction']),
  severity: z.enum(['low', 'medium', 'high', 'critical']),
  reason: nonEmpty,
  suggestedQuery: nonEmpty,
  status: z.enum(['open', 'queued_for_enrichment', 'resolved', 'dismissed']),
  createdAt: timestamp,
}).passthrough();

const claimEvidenceSchema = z.object({
  quote: nonEmpty,
  startOffset: z.number().int().nonnegative(),
  endOffset: z.number().int().positive(),
  sourceVersion: z.string().optional(),
  sourceHash: z.string().optional(),
}).passthrough().refine((value) => value.endOffset > value.startOffset && value.endOffset - value.startOffset === value.quote.length, 'Evidence offsets must exactly span the UTF-16 quote.');

const extractedClaimSchema = z.object({
  claimId: nonEmpty,
  topicId: nonEmpty,
  dimension: nonEmpty,
  text: nonEmpty,
  sourceId: nonEmpty,
  confidence,
  contradictsClaimIds: z.array(nonEmpty).optional(),
  category: z.enum(['fact', 'observation', 'hypothesis', 'interpretation', 'recommendation', 'limitation', 'question', 'other']),
  normalizedText: nonEmpty,
  qualifiers: z.string().nullable(),
  evidence: claimEvidenceSchema,
  extraction: z.object({
    provider: nonEmpty, model: nonEmpty, extractedAt: timestamp,
  }).passthrough(),
}).passthrough();

const claimsResultSchema = z.object({
  claims: z.array(extractedClaimSchema),
  provider: nonEmpty,
  model: nonEmpty,
  extractedAt: timestamp,
}).passthrough();

const assessmentSchema = z.object({
  assessmentId: nonEmpty,
  leftClaimId: nonEmpty,
  rightClaimId: nonEmpty,
  relation: z.enum(['supports', 'contradicts', 'related', 'insufficient_evidence']),
  rationale: nonEmpty,
  confidence,
  provider: nonEmpty,
  model: nonEmpty,
  assessedAt: timestamp,
}).passthrough();

const crossCheckSchema = z.object({
  assessments: z.array(assessmentSchema),
  provider: nonEmpty,
  model: nonEmpty,
  assessedAt: timestamp,
}).passthrough();

const evidenceSchema = z.object({
  claims: claimsResultSchema,
  crossCheck: crossCheckSchema,
}).passthrough();

const analysisRecordSchema = z.object({
  analysisId: nonEmpty,
  corpus: corpusSchema,
  topicIds: z.array(nonEmpty).min(1),
  coverageMap: coverageMapSchema,
  gaps: z.array(gapSchema),
  evidence: evidenceSchema.optional(),
  createdAt: timestamp,
  updatedAt: timestamp,
}).passthrough().superRefine((record, context) => {
  const issue = (path: (string | number)[], message: string) => context.addIssue({
    code: 'custom', path, message,
  });
  const unique = (values: readonly string[]) => new Set(values).size === values.length;
  if (!unique(record.corpus.sourceIds)) issue(['corpus', 'sourceIds'], 'Corpus source IDs must be unique.');
  if (record.corpus.documentCount !== record.corpus.sourceIds.length) {
    issue(['corpus', 'documentCount'], 'Document count must equal the unique source count.');
  }
  if (!unique(record.topicIds)) issue(['topicIds'], 'Topic IDs must be unique.');
  if (!unique(record.coverageMap.dimensions)) issue(['coverageMap', 'dimensions'], 'Coverage dimensions must be unique.');
  if (record.coverageMap.corpusId !== record.corpus.corpusId ||
      record.coverageMap.snapshotId !== record.corpus.snapshotId) {
    issue(['coverageMap'], 'Coverage map must belong to the record corpus snapshot.');
  }

  const topicSet = new Set(record.topicIds);
  const dimensionSet = new Set(record.coverageMap.dimensions);
  const expectedCells = record.topicIds.length * record.coverageMap.dimensions.length;
  if (record.coverageMap.cells.length !== expectedCells) {
    issue(['coverageMap', 'cells'], 'Coverage map must contain exactly one cell per topic/dimension pair.');
  }
  const cellKeys = new Set<string>();
  for (const [index, cell] of record.coverageMap.cells.entries()) {
    const key = `${cell.topicId}\u0000${cell.dimension}`;
    if (!topicSet.has(cell.topicId) || !dimensionSet.has(cell.dimension)) {
      issue(['coverageMap', 'cells', index], 'Coverage cell references an unknown topic or dimension.');
    }
    if (cellKeys.has(key)) issue(['coverageMap', 'cells', index], 'Coverage cell is duplicated.');
    cellKeys.add(key);
    if (cell.uniqueSourceCount > cell.claimCount) {
      issue(['coverageMap', 'cells', index, 'uniqueSourceCount'], 'Unique source count cannot exceed claim count.');
    }
    if (cell.status === 'missing' && (cell.claimCount !== 0 || cell.uniqueSourceCount !== 0 || cell.hasContradiction)) {
      issue(['coverageMap', 'cells', index], 'Missing cells cannot contain claims, sources or contradictions.');
    }
    if (cell.status === 'contradictory' && !cell.hasContradiction) {
      issue(['coverageMap', 'cells', index], 'Contradictory cells must declare a contradiction.');
    }
    if (cell.status !== 'contradictory' && cell.hasContradiction) {
      issue(['coverageMap', 'cells', index], 'Contradiction flag and coverage status disagree.');
    }
  }

  const gapIds = new Set<string>();
  const gapCells = new Set<string>();
  for (const [index, gap] of record.gaps.entries()) {
    const key = `${gap.topicId}\u0000${gap.dimension}`;
    const cell = record.coverageMap.cells.find((candidate) => candidate.topicId === gap.topicId && candidate.dimension === gap.dimension);
    if (gapIds.has(gap.gapId)) issue(['gaps', index, 'gapId'], 'Gap IDs must be unique.');
    gapIds.add(gap.gapId);
    if (gap.corpusId !== record.corpus.corpusId || !cell || cell.status === 'covered') {
      issue(['gaps', index], 'Gap must reference a non-covered cell in this corpus.');
    }
    if (gapCells.has(key)) issue(['gaps', index], 'Only one gap per topic/dimension cell is allowed.');
    gapCells.add(key);
    if (cell) {
      const expectedGap = cell.status === 'missing'
        ? { kind: 'missing_coverage', severity: 'high' }
        : cell.status === 'contradictory'
          ? { kind: 'contradiction', severity: 'critical' }
          : cell.status === 'thin' && cell.uniqueSourceCount < 2
            ? { kind: 'single_source_bias', severity: 'medium' }
            : cell.status === 'thin'
              ? { kind: 'low_confidence', severity: 'low' }
              : null;
      if (expectedGap && (gap.kind !== expectedGap.kind || gap.severity !== expectedGap.severity)) {
        issue(['gaps', index], 'Gap kind and severity must match the coverage cell classification.');
      }
    }
  }
  for (const cell of record.coverageMap.cells) {
    if (cell.status !== 'covered' && !gapCells.has(`${cell.topicId}\u0000${cell.dimension}`)) {
      issue(['gaps'], 'Every non-covered cell must have a corresponding gap.');
    }
  }

  if (!record.evidence) return;
  const evidenceClaims = record.evidence.claims.claims;
  const claimsById = new Map<string, (typeof evidenceClaims)[number]>();
  const sourceSet = new Set(record.corpus.sourceIds);
  for (const [index, claim] of evidenceClaims.entries()) {
    if (claimsById.has(claim.claimId)) issue(['evidence', 'claims', 'claims', index, 'claimId'], 'Evidence claim IDs must be unique.');
    claimsById.set(claim.claimId, claim);
    if (!sourceSet.has(claim.sourceId)) issue(['evidence', 'claims', 'claims', index, 'sourceId'], 'Evidence claim references a source outside the corpus snapshot.');
    if (!topicSet.has(claim.topicId) || !dimensionSet.has(claim.dimension)) {
      issue(['evidence', 'claims', 'claims', index], 'Evidence claim references an unknown topic or dimension.');
    }
    if (claim.extraction.provider !== record.evidence.claims.provider ||
        claim.extraction.model !== record.evidence.claims.model ||
        claim.extraction.extractedAt !== record.evidence.claims.extractedAt) {
      issue(['evidence', 'claims', 'claims', index, 'extraction'], 'Claim extraction metadata must match the extraction batch.');
    }
  }

  const contradictionPairs = new Set<string>();
  for (const [index, claim] of evidenceClaims.entries()) {
    const contradictionIds = claim.contradictsClaimIds ?? [];
    if (!unique(contradictionIds)) issue(['evidence', 'claims', 'claims', index, 'contradictsClaimIds'], 'Contradiction references must be unique.');
    for (const otherId of contradictionIds) {
      const other = claimsById.get(otherId);
      if (!other || otherId === claim.claimId ||
          other.topicId !== claim.topicId || other.dimension !== claim.dimension) {
        issue(['evidence', 'claims', 'claims', index, 'contradictsClaimIds'], 'Contradiction reference must point to another claim in the same cell.');
      } else {
        const [first, second] = [claim.claimId, otherId].sort();
        contradictionPairs.add(`${first}\u0000${second}`);
        if (!(other.contradictsClaimIds ?? []).includes(claim.claimId)) {
          issue(['evidence', 'claims', 'claims', index, 'contradictsClaimIds'], 'Contradiction references must be reciprocal.');
        }
      }
    }
  }

  const assessmentIds = new Set<string>();
  const assessmentPairs = new Set<string>();
  for (const [index, assessment] of record.evidence.crossCheck.assessments.entries()) {
    const left = claimsById.get(assessment.leftClaimId);
    const right = claimsById.get(assessment.rightClaimId);
    const [first, second] = [assessment.leftClaimId, assessment.rightClaimId].sort();
    const pair = `${first}\u0000${second}`;
    if (assessmentIds.has(assessment.assessmentId)) issue(['evidence', 'crossCheck', 'assessments', index, 'assessmentId'], 'Assessment IDs must be unique.');
    assessmentIds.add(assessment.assessmentId);
    if (!left || !right || left.claimId === right.claimId ||
        left.topicId !== right.topicId || left.dimension !== right.dimension) {
      issue(['evidence', 'crossCheck', 'assessments', index], 'Assessment must reference two distinct claims in the same cell.');
    }
    if (assessmentPairs.has(pair)) issue(['evidence', 'crossCheck', 'assessments', index], 'Claim pair may be assessed only once.');
    assessmentPairs.add(pair);
    if (assessment.provider !== record.evidence.crossCheck.provider ||
        assessment.model !== record.evidence.crossCheck.model ||
        assessment.assessedAt !== record.evidence.crossCheck.assessedAt) {
      issue(['evidence', 'crossCheck', 'assessments', index], 'Assessment metadata must match the cross-check batch.');
    }
    if ((assessment.relation === 'contradicts') !== contradictionPairs.has(pair)) {
      issue(['evidence', 'crossCheck', 'assessments', index, 'relation'], 'Contradiction assessment and claim references disagree.');
    }
  }
  for (const pair of contradictionPairs) {
    if (!assessmentPairs.has(pair)) issue(['evidence', 'crossCheck', 'assessments'], 'Every contradiction reference must have a cross-check assessment.');
  }
  const expectedAssessmentPairs = new Set<string>();
  for (let leftIndex = 0; leftIndex < evidenceClaims.length; leftIndex++) {
    for (let rightIndex = leftIndex + 1; rightIndex < evidenceClaims.length; rightIndex++) {
      const left = evidenceClaims[leftIndex]!;
      const right = evidenceClaims[rightIndex]!;
      if (left.topicId === right.topicId && left.dimension === right.dimension) {
        const [first, second] = [left.claimId, right.claimId].sort();
        expectedAssessmentPairs.add(`${first}\u0000${second}`);
      }
    }
  }
  if (assessmentPairs.size !== expectedAssessmentPairs.size ||
      [...expectedAssessmentPairs].some((pair) => !assessmentPairs.has(pair))) {
    issue(['evidence', 'crossCheck', 'assessments'], 'Cross-check evidence must contain exactly one assessment for every in-cell claim pair.');
  }
  for (const [index, cell] of record.coverageMap.cells.entries()) {
    const cellClaims = evidenceClaims.filter((claim) => claim.topicId === cell.topicId && claim.dimension === cell.dimension);
    const uniqueSources = new Set(cellClaims.map((claim) => claim.sourceId));
    const avg = cellClaims.length ? cellClaims.reduce((sum, claim) => sum + claim.confidence, 0) / cellClaims.length : 0;
    const hasContradiction = cellClaims.some((claim) => (claim.contradictsClaimIds?.length ?? 0) > 0);
    if (cell.claimCount !== cellClaims.length || cell.uniqueSourceCount !== uniqueSources.size ||
        Math.abs(cell.avgConfidence - avg) > 1e-9 || cell.hasContradiction !== hasContradiction) {
      issue(['coverageMap', 'cells', index], 'Coverage aggregates do not match persisted evidence claims.');
    }
  }
});

/** Validate persisted data at the storage boundary; TypeScript casts do not validate IndexedDB rows. */
function parseAnalysisRecord(value: unknown, expectedId: string): KgdAnalysisRecord {
  const parsed = analysisRecordSchema.safeParse(value);
  if (!parsed.success || parsed.data.analysisId !== expectedId) {
    throw new Error(`KGD history record is corrupted or incompatible: ${expectedId}`);
  }
  return parsed.data as KgdAnalysisRecord;
}

interface KgdKvRow {
  id: string;
  value: unknown;
  createdAt?: number;
  version?: number;
}

export class DexieKgdAnalysisStore implements KgdAnalysisStore {
  async create(record: KgdAnalysisRecord): Promise<void> {
    const validated = parseAnalysisRecord(record, record.analysisId);
    const db = getDexieDb();
    await db.transaction('rw', db.keyValue, async () => {
      const id = analysisKey(validated.analysisId);
      if (await db.keyValue.get(id)) {
        throw new Error(`KGD analysis already exists: ${validated.analysisId}`);
      }
      await db.keyValue.add({
        id,
        value: validated,
        createdAt: Date.parse(validated.createdAt) || Date.now(),
        version: 1,
      });
    });
  }

  async get(analysisId: string): Promise<KgdAnalysisRecord | null> {
    const row = await getDexieDb().keyValue.get(analysisKey(analysisId)) as KgdKvRow | undefined;
    if (!row) return null;
    return parseAnalysisRecord(row.value, analysisId);
  }

  async list(): Promise<KgdAnalysisRecord[]> {
    const rows = await getDexieDb().keyValue.toArray() as KgdKvRow[];
    return rows
      .filter((row) => row.id.startsWith(ANALYSIS_PREFIX))
      .map((row) => {
        const analysisId = row.id.slice(ANALYSIS_PREFIX.length);
        return parseAnalysisRecord(row.value, analysisId);
      })
      .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
  }

  async save(record: KgdAnalysisRecord, expectedUpdatedAt: string): Promise<void> {
    const validated = parseAnalysisRecord(record, record.analysisId);
    const db = getDexieDb();
    await db.transaction('rw', db.keyValue, async () => {
      const id = analysisKey(validated.analysisId);
      const row = await db.keyValue.get(id) as KgdKvRow | undefined;
      if (!row) throw new Error(`KGD analysis not found: ${validated.analysisId}`);
      const current = parseAnalysisRecord(row.value, validated.analysisId);
      if (current.updatedAt !== expectedUpdatedAt) {
        throw new Error('KGD analysis changed in another worker; stale write refused.');
      }
      const stableGapMetadata = (gaps: KgdAnalysisRecord['gaps']) => gaps
        .map((gap) => ({
          gapId: gap.gapId,
          corpusId: gap.corpusId,
          topicId: gap.topicId,
          dimension: gap.dimension,
          kind: gap.kind,
          severity: gap.severity,
          reason: gap.reason,
          suggestedQuery: gap.suggestedQuery,
          createdAt: gap.createdAt,
        }))
        .sort((a, b) => a.gapId.localeCompare(b.gapId));
      if (validated.analysisId !== current.analysisId ||
          JSON.stringify(validated.corpus) !== JSON.stringify(current.corpus) ||
          JSON.stringify(validated.topicIds) !== JSON.stringify(current.topicIds) ||
          validated.createdAt !== current.createdAt ||
          JSON.stringify(validated.coverageMap) !== JSON.stringify(current.coverageMap) ||
          JSON.stringify(validated.evidence) !== JSON.stringify(current.evidence) ||
          JSON.stringify(stableGapMetadata(validated.gaps)) !== JSON.stringify(stableGapMetadata(current.gaps))) {
        throw new Error('KGD corpus snapshot, topics, creation time, coverage, evidence and gap metadata are immutable.');
      }
      await db.keyValue.put({
        ...row,
        value: validated,
        version: (row.version ?? 0) + 1,
      });
    });
  }
}
