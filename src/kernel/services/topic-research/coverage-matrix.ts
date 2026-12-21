import type {
  CoverageCellState, CoverageDimension, CoverageEvidenceRecord, CoverageMatrixCell,
  CoverageMatrixInput, CoverageMatrixSnapshot, EpistemicResearchStatus,
} from '../../contracts/topic-research-system';

export const COVERAGE_DIMENSIONS: readonly CoverageDimension[] = [
  'topic', 'question', 'evidence', 'source', 'depth', 'perspective', 'temporal', 'implementation', 'uncertainty',
] as const;

const ANSWERED_STATES = new Set<EpistemicResearchStatus>([
  'answered_shallow', 'answered_unverified', 'verified_single', 'verified_multi',
  'complete', 'contradicted', 'outdated', 'partial', 'hypothesis_flagged',
]);

function uniqueSorted(values: readonly string[]): string[] {
  return [...new Set(values.map((value) => value.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
}

function cell(
  profileNodeId: string, dimension: CoverageDimension, state: CoverageCellState,
  records: readonly CoverageEvidenceRecord[], explanation: string,
): CoverageMatrixCell {
  return {
    id: `coverage:v1:${profileNodeId}:${dimension}`,
    profileNodeId, dimension, state,
    questionIds: uniqueSorted(records.map((record) => record.questionId)),
    answerRevisionIds: uniqueSorted(records.flatMap((record) => record.answerRevisionId ? [record.answerRevisionId] : [])),
    claimIds: uniqueSorted(records.flatMap((record) => record.claimIds)),
    sourceRefIds: uniqueSorted(records.flatMap((record) => record.sources.map((source) => source.sourceId))),
    explanation,
    knownUnknowns: uniqueSorted(records.flatMap((record) => record.knownUnknowns)),
  };
}

function evaluateNodeDimension(
  input: CoverageMatrixInput, profileNodeId: string, dimension: CoverageDimension,
): CoverageMatrixCell {
  const records = input.evidence.filter((record) => record.profileNodeId === profileNodeId);

  if (dimension === 'topic') {
    return cell(profileNodeId, dimension, records.length ? 'supported' : 'gap', records,
      records.length ? 'This profile direction has at least one linked research question.' : 'No research question is linked to this profile direction.');
  }

  if (dimension === 'question') {
    if (!records.length) return cell(profileNodeId, dimension, 'gap', records, 'No question records exist for this profile direction.');
    if (records.some((record) => record.epistemicStatus === 'contradicted')) {
      return cell(profileNodeId, dimension, 'conflicted', records, 'At least one linked question has unresolved contradictory evidence.');
    }
    const answered = records.filter((record) => ANSWERED_STATES.has(record.epistemicStatus)).length;
    const state: CoverageCellState = answered === 0 ? 'gap' : answered === records.length ? 'supported' : 'partial';
    return cell(profileNodeId, dimension, state, records, `${answered} of ${records.length} linked questions have a recorded research result.`);
  }

  if (dimension === 'evidence') {
    const claims = uniqueSorted(records.flatMap((record) => record.claimIds));
    const sources = uniqueSorted(records.flatMap((record) => record.sources.map((source) => source.sourceId)));
    const linkedClaims = new Set(records.flatMap((record) => record.claimSourceLinks.map((link) => link.claimId)));
    const linkedSources = new Set(records.flatMap((record) => record.claimSourceLinks.map((link) => link.sourceId)));
    const linksComplete = claims.length > 0 && claims.every((claimId) => linkedClaims.has(claimId))
      && sources.length > 0 && sources.every((sourceId) => linkedSources.has(sourceId));
    const crossChecked = records.some((record) => record.crossCheckRecorded);
    const state: CoverageCellState = linksComplete && crossChecked ? 'supported'
      : claims.length || sources.length ? 'partial' : 'gap';
    return cell(profileNodeId, dimension, state, records,
      state === 'supported' ? 'Claims are linked to sources and at least one cross-check is recorded.'
        : state === 'partial' ? 'Some claim/source evidence exists, but linkage or cross-check evidence is incomplete.'
          : 'No claim or source evidence is linked to this profile direction.');
  }

  if (dimension === 'source') {
    const clusters = uniqueSorted(records.flatMap((record) =>
      record.sources.flatMap((source) => source.originClusterId ? [source.originClusterId] : [])));
    const sourceCount = uniqueSorted(records.flatMap((record) => record.sources.map((source) => source.sourceId))).length;
    const state: CoverageCellState = clusters.length >= 2 ? 'supported' : clusters.length === 1 ? 'partial' : sourceCount ? 'unknown' : 'gap';
    return cell(profileNodeId, dimension, state, records,
      clusters.length >= 2 ? `Evidence spans ${clusters.length} distinct source-origin clusters.`
        : clusters.length === 1 ? 'Only one source-origin cluster is represented; independent corroboration is not established.'
          : sourceCount ? 'Source references exist, but origin clusters are not known; independence cannot be assessed.' : 'No source references are recorded.');
  }

  if (dimension === 'depth') {
    const maxDepth = records.reduce((max, record) => Math.max(max, record.depthLevel), 0);
    const state: CoverageCellState = maxDepth >= 3 ? 'supported' : maxDepth >= 2 ? 'partial' : 'gap';
    return cell(profileNodeId, dimension, state, records, `Maximum recorded research depth is level ${maxDepth} (target level 3).`);
  }

  if (dimension === 'perspective') {
    const perspectives = uniqueSorted(records.flatMap((record) => record.perspectiveTags));
    const state: CoverageCellState = perspectives.length >= 2 ? 'supported' : perspectives.length === 1 ? 'partial' : 'gap';
    return cell(profileNodeId, dimension, state, records,
      perspectives.length >= 2 ? `Recorded perspectives: ${perspectives.join(', ')}.`
        : perspectives.length === 1 ? `Only one perspective is recorded: ${perspectives[0]}.`
          : 'No perspective tags are recorded.');
  }

  if (dimension === 'temporal') {
    const dates = records.flatMap((record) => record.sources.map((source) => source.publicationDate).filter((date): date is string => Boolean(date)));
    if (!dates.length) return cell(profileNodeId, dimension, 'unknown', records, 'Publication dates are absent or unknown; freshness cannot be inferred.');
    const asOf = Date.parse(input.calculatedAt);
    const maxAgeMs = input.freshnessWindowDays * 24 * 60 * 60 * 1000;
    const parsed = dates.map((date) => Date.parse(date));
    if (parsed.some((date) => !Number.isFinite(date))) {
      return cell(profileNodeId, dimension, 'unknown', records, 'At least one publication date is invalid; freshness cannot be reliably evaluated.');
    }
    if (parsed.some((date) => date > asOf)) {
      return cell(profileNodeId, dimension, 'unknown', records, 'At least one publication date is later than the snapshot date.');
    }
    if (parsed.some((date) => asOf - date > maxAgeMs)) {
      return cell(profileNodeId, dimension, 'stale', records, `At least one source is older than the configured ${input.freshnessWindowDays}-day freshness window.`);
    }
    const sourceCount = records.reduce((count, record) => count + record.sources.length, 0);
    return cell(profileNodeId, dimension, dates.length < sourceCount ? 'unknown' : 'supported', records,
      dates.length < sourceCount ? 'Some sources have no publication date; freshness is only partially known.' : 'All recorded source publication dates fall within the configured freshness window.');
  }

  if (dimension === 'implementation') {
    const refs = uniqueSorted(records.flatMap((record) => record.implementationEvidenceIds));
    return cell(profileNodeId, dimension, refs.length ? 'supported' : 'gap', records,
      refs.length ? `${refs.length} implementation evidence reference(s) are recorded.` : 'No implementation evidence references are recorded.');
  }

  const contradictions = uniqueSorted(records.flatMap((record) => record.unresolvedContradictionIds));
  if (contradictions.length) return cell(profileNodeId, dimension, 'conflicted', records, `${contradictions.length} unresolved contradiction(s) are recorded.`);
  const unknowns = uniqueSorted(records.flatMap((record) => record.knownUnknowns));
  return cell(profileNodeId, dimension, unknowns.length ? 'supported' : 'unknown', records,
    unknowns.length ? `${unknowns.length} known unknown(s) are explicitly recorded.`
      : 'No uncertainty record is present; absence of a record is not proof that uncertainty is absent.');
}

/** Pure deterministic calculation; no provider, network, embedding, DB or wall-clock dependency. */
export function computeCoverageMatrix(input: CoverageMatrixInput): CoverageMatrixSnapshot {
  if (!input.sessionId.trim()) throw new Error('Coverage Matrix sessionId must be non-empty.');
  if (!Number.isInteger(input.cycleNumber) || input.cycleNumber < 0) throw new Error('Coverage Matrix cycleNumber must be a non-negative integer.');
  if (!Number.isInteger(input.profileVersion) || input.profileVersion < 1) throw new Error('Coverage Matrix profileVersion must be a positive integer.');
  if (!Number.isInteger(input.gridVersion) || input.gridVersion < 1) throw new Error('Coverage Matrix gridVersion must be a positive integer.');
  if (!Number.isFinite(Date.parse(input.calculatedAt))) throw new Error('Coverage Matrix calculatedAt must be a valid ISO timestamp.');
  if (!Number.isFinite(input.freshnessWindowDays) || input.freshnessWindowDays <= 0) throw new Error('Coverage Matrix freshnessWindowDays must be positive.');

  const profileNodeIds = uniqueSorted(input.profileNodeIds);
  if (profileNodeIds.length !== input.profileNodeIds.length || input.profileNodeIds.some((id) => !id.trim() || id !== id.trim())) {
    throw new Error('Coverage Matrix profileNodeIds must be unique, trimmed and non-empty.');
  }
  const profileSet = new Set(profileNodeIds);
  for (const record of input.evidence) {
    if (!record.profileNodeId.trim() || !profileSet.has(record.profileNodeId)) {
      throw new Error(`Coverage Matrix evidence references unknown profile node: ${record.profileNodeId}`);
    }
    if (!record.questionId.trim()) throw new Error('Coverage Matrix evidence questionId must be non-empty.');
    const sourceIds = new Set(record.sources.map((source) => source.sourceId));
    const claimIds = new Set(record.claimIds);
    if (record.sources.some((source) => !source.sourceId.trim()) || record.claimIds.some((id) => !id.trim())) {
      throw new Error(`Coverage Matrix source/claim IDs for question ${record.questionId} must be non-empty.`);
    }
    for (const link of record.claimSourceLinks) {
      if (!claimIds.has(link.claimId) || !sourceIds.has(link.sourceId)) {
        throw new Error(`Coverage Matrix claim/source link on question ${record.questionId} references missing evidence.`);
      }
    }
    if (!Number.isInteger(record.depthLevel) || record.depthLevel < 0 || record.depthLevel > 3) {
      throw new Error(`Coverage Matrix depthLevel for question ${record.questionId} must be 0..3.`);
    }
  }

  const cells = profileNodeIds.flatMap((profileNodeId) =>
    COVERAGE_DIMENSIONS.map((dimension) => evaluateNodeDimension(input, profileNodeId, dimension)));

  return {
    id: `coverage-snapshot:v1:${input.sessionId}:c${input.cycleNumber}:p${input.profileVersion}:g${input.gridVersion}`,
    sessionId: input.sessionId, cycleNumber: input.cycleNumber,
    profileVersion: input.profileVersion, gridVersion: input.gridVersion,
    calculationVersion: 1, calculatedAt: input.calculatedAt,
    dimensions: COVERAGE_DIMENSIONS, cells,
    knownUnknowns: uniqueSorted(input.evidence.flatMap((record) => record.knownUnknowns)),
  };
}
