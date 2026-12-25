import type { TopicClaimEvidenceMatch } from './topic-claim-evidence-matcher';

export interface VerificationClaim { readonly id: string; readonly text: string }
export type EvidenceRelation = 'supports' | 'contradicts' | 'insufficient';
export interface EvidenceAssessment {
  readonly claimId: string;
  readonly sourceRefId: string;
  readonly start: number;
  readonly end: number;
  readonly relation: EvidenceRelation;
  readonly rationale: string;
}
export interface ClaimVerification {
  readonly claimId: string;
  readonly status: 'supported' | 'contradicted' | 'conflicting' | 'insufficient';
  readonly assessments: readonly EvidenceAssessment[];
}
/** Assessors are untrusted: their output is checked against exact-match evidence. */
export interface EvidenceAssessor {
  assess(claim: VerificationClaim, evidence: readonly TopicClaimEvidenceMatch[]): Promise<unknown>;
}
export function aggregateEvidence(claimId: string, assessments: readonly EvidenceAssessment[]): ClaimVerification {
  const supports = assessments.some(a => a.relation === 'supports');
  const contradicts = assessments.some(a => a.relation === 'contradicts');
  return { claimId, status: supports && contradicts ? 'conflicting' : contradicts ? 'contradicted'
    : supports ? 'supported' : 'insufficient', assessments };
}
/** A semantic assessment is provisional, never a promotion of answer epistemic status. */
export async function verifyTopicEvidence(
  claims: readonly VerificationClaim[], matches: readonly TopicClaimEvidenceMatch[], assessor: EvidenceAssessor,
): Promise<readonly ClaimVerification[]> {
  const ids = new Set<string>();
  for (const claim of claims) {
    if (!claim.id.trim() || !claim.text.trim() || ids.has(claim.id)) throw new Error('Invalid or duplicate claim.');
    ids.add(claim.id);
  }
  if (matches.some(m => !ids.has(m.claimId) || m.status !== 'exact_match')) throw new Error('Unknown claim or invalid evidence.');
  const results: ClaimVerification[] = [];
  for (const claim of claims) {
    const evidence = matches.filter(m => m.claimId === claim.id);
    if (!evidence.length) { results.push(aggregateEvidence(claim.id, [])); continue; }
    const raw = await assessor.assess(claim, evidence);
    if (!Array.isArray(raw)) throw new Error('Invalid evidence assessment.');
    const seen = new Set<string>();
    const assessments: EvidenceAssessment[] = [];
    for (const item of raw) {
      if (!item || typeof item !== 'object') throw new Error('Invalid evidence assessment.');
      const a = item as Record<string, unknown>;
      const match = evidence.find(m => m.sourceRefId === a.sourceRefId && m.start === a.start && m.end === a.end);
      if (a.claimId !== claim.id || !match || !['supports','contradicts','insufficient'].includes(String(a.relation))
        || typeof a.rationale !== 'string' || !a.rationale.trim()) throw new Error('Assessment references invalid evidence.');
      const key = JSON.stringify([match.sourceRefId, match.start, match.end]);
      if (seen.has(key)) throw new Error('Duplicate evidence assessment.');
      seen.add(key);
      assessments.push({ claimId: claim.id, sourceRefId: match.sourceRefId, start: match.start, end: match.end,
        relation: a.relation as EvidenceRelation, rationale: a.rationale.trim() });
    }
    // Omitted evidence is not silently treated as supportive.
    for (const m of evidence) {
      const key = JSON.stringify([m.sourceRefId, m.start, m.end]);
      if (!seen.has(key)) {
        seen.add(key);
        assessments.push({ claimId: claim.id, sourceRefId: m.sourceRefId, start: m.start, end: m.end,
          relation: 'insufficient', rationale: 'No assessment returned.' });
      }
    }
    results.push(aggregateEvidence(claim.id, assessments));
  }
  return results;
}
