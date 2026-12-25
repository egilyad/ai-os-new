import type { ClaimVerification } from './topic-evidence-verification';

export interface TopicContradiction {
  readonly id: string;
  readonly claimId: string;
  readonly status: 'open';
  readonly supporting: readonly { sourceRefId: string; start: number; end: number }[];
  readonly opposing: readonly { sourceRefId: string; start: number; end: number }[];
  readonly followUpQuestion: string;
}
/** Detect opposing assessments for the SAME claim only. Different claims may
 * differ in scope or time; do not infer contradictions from wording alone. */
export function detectTopicContradictions(
  verifications: readonly ClaimVerification[], claims: readonly { readonly id: string; readonly text: string }[],
): readonly TopicContradiction[] {
  const byId = new Map(claims.map(c => [c.id, c.text]));
  const conflicts: TopicContradiction[] = [];
  for (const v of verifications) {
    if (v.status !== 'conflicting') continue;
    const text = byId.get(v.claimId);
    if (!text) throw new Error('Unknown claim in contradiction detection.');
    const refs = (relation: 'supports' | 'contradicts') => v.assessments
      .filter(a => a.claimId === v.claimId && a.relation === relation)
      .map(a => ({ sourceRefId: a.sourceRefId, start: a.start, end: a.end }));
    const supporting = refs('supports');
    const opposing = refs('contradicts');
    if (!supporting.length || !opposing.length) continue;
    conflicts.push({ id: 'conflict:' + v.claimId, claimId: v.claimId, status: 'open', supporting, opposing,
      followUpQuestion: 'Which evidence resolves the conflicting assessments of: ' + text
        + '? Compare scope, dates, primary sources and assumptions.' });
  }
  return conflicts;
}
