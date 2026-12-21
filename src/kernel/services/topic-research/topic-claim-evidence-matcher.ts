import { matchTopicSourceQuote, type TopicSourceDocument } from './topic-research-source-content';

export interface TopicClaimEvidenceProposal {
  readonly claimId: string;
  readonly sourceRefId: string;
  readonly quote: string;
}
export interface TopicClaimEvidenceMatch extends TopicClaimEvidenceProposal {
  readonly status: 'exact_match';
  readonly start: number;
  readonly end: number;
  readonly uri: string;
  readonly retrievedAt: string;
}
export interface TopicClaimEvidenceResult {
  readonly matches: readonly TopicClaimEvidenceMatch[];
  readonly rejected: readonly { readonly proposal: TopicClaimEvidenceProposal; readonly reason: 'missing_document' | 'ambiguous_document' | 'quote_not_found' }[];
}
/** Lexical provenance only: an exact quote does not establish claim entailment. */
export function matchTopicClaimEvidence(
  proposals: readonly TopicClaimEvidenceProposal[], documents: readonly TopicSourceDocument[],
): TopicClaimEvidenceResult {
  const byId = new Map<string, TopicSourceDocument[]>();
  for (const document of documents) {
    const list = byId.get(document.sourceRefId) ?? [];
    list.push(document);
    byId.set(document.sourceRefId, list);
  }
  const matches: TopicClaimEvidenceMatch[] = [];
  const rejected: { proposal: TopicClaimEvidenceProposal; reason: 'missing_document' | 'ambiguous_document' | 'quote_not_found' }[] = [];
  const seen = new Set<string>();
  for (const proposal of proposals) {
    const key = JSON.stringify([proposal.claimId, proposal.sourceRefId, proposal.quote]);
    if (seen.has(key)) continue;
    seen.add(key);
    const docs = byId.get(proposal.sourceRefId);
    if (!docs?.length) { rejected.push({ proposal, reason: 'missing_document' }); continue; }
    if (docs.length !== 1) { rejected.push({ proposal, reason: 'ambiguous_document' }); continue; }
    const document = docs[0]!;
    const match = matchTopicSourceQuote(document, proposal.quote);
    if (!match) { rejected.push({ proposal, reason: 'quote_not_found' }); continue; }
    matches.push({ ...proposal, status: 'exact_match', start: match.start, end: match.end,
      uri: document.uri, retrievedAt: document.retrievedAt });
  }
  return { matches, rejected };
}
