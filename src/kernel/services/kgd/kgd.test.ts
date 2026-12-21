import { describe, expect, it } from 'vitest';
import { buildCoverageMap } from './coverage-map-builder';
import { detectGapsFromCoverage } from './gap-detector';

describe('KGD coverage & gap detection', () => {
  it('prioritizes contradictions over missing and thin cells', () => {
    const map = buildCoverageMap({
      corpusId: 'corp-1', snapshotId: 'snap-1', topicIds: ['auth', 'billing'], dimensions: ['security', 'pricing'],
      claims: [
        { claimId: 'c1', topicId: 'auth', dimension: 'security', text: 'Supports OAuth2 PKCE', sourceId: 's1', confidence: 0.9, contradictsClaimIds: ['c2'] },
        { claimId: 'c2', topicId: 'billing', dimension: 'pricing', text: 'Usage-based pricing', sourceId: 's2', confidence: 0.85 },
      ],
    });
    const gaps = detectGapsFromCoverage(map);
    expect(gaps[0]?.kind).toBe('contradiction');
    expect(gaps[0]?.severity).toBe('critical');
    expect(gaps.some((gap) => gap.kind === 'missing_coverage')).toBe(true);
    expect(gaps.some((gap) => gap.kind === 'single_source_bias')).toBe(true);
  });
  it('rejects invalid confidence rather than silently distorting coverage', () => {
    expect(() => buildCoverageMap({
      corpusId: 'c', snapshotId: 's', topicIds: ['t'], dimensions: ['d'],
      claims: [{ claimId: 'x', topicId: 't', dimension: 'd', text: 'x', sourceId: 's', confidence: 1.2 }],
    })).toThrow('between 0 and 1');
  });
});
