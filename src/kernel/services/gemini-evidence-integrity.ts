import type {
    GeminiAnomalyResult,
    GeminiClaimAnalysis,
    GeminiEvidenceIntegrityReport,
    GeminiResearchTension,
} from '../contracts/gemini-research';

interface EvidenceInput {
    reference: { surface: 'fact_check' | 'tension' | 'anomaly'; referenceId: string };
    title: string;
    uri: string;
    snippet: string;
    sourceType: string;
    retrievedAt: number;
    corroboration: 'not_independently_verified';
}

function canonicalUri(value: string): string | null {
    try {
        const url = new URL(value);
        if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
        url.hash = '';
        url.pathname = url.pathname.replace(/\/+$/, '') || '/';
        const host = url.host.toLowerCase();
        return `${url.protocol}//${host}${url.pathname}${url.search}`;
    } catch {
        return null;
    }
}

/**
 * Joins independently produced Gemini Research outputs without another model call.
 * Original per-surface IDs are retained as references; integrity IDs are request-local.
 */
export function buildGeminiEvidenceIntegrityReport(
    claims: GeminiClaimAnalysis[],
    anomalyResult: GeminiAnomalyResult,
    tensions: GeminiResearchTension[] = [],
): GeminiEvidenceIntegrityReport {
    const evidenceByUri = new Map<string, {
        integrityId: string;
        title: string;
        uri: string;
        snippet: string;
        sourceType: string;
        retrievedAt: number;
        corroboration: 'not_independently_verified';
        references: Array<{ surface: 'fact_check' | 'tension' | 'anomaly'; referenceId: string }>;
    }>();

    const register = (input: EvidenceInput): string | null => {
        const key = canonicalUri(input.uri);
        if (!key) return null;
        let item = evidenceByUri.get(key);
        if (!item) {
            item = {
                integrityId: `EI${evidenceByUri.size + 1}`,
                title: input.title,
                uri: input.uri,
                snippet: input.snippet.slice(0, 500),
                sourceType: input.sourceType,
                retrievedAt: input.retrievedAt,
                corroboration: 'not_independently_verified',
                references: [],
            };
            evidenceByUri.set(key, item);
        }
        if (!item.references.some((ref) =>
            ref.surface === input.reference.surface && ref.referenceId === input.reference.referenceId,
        )) item.references.push(input.reference);
        return item.integrityId;
    };

    const integrityClaims = claims.map((claim) => ({
        claimId: claim.claimId,
        claim: claim.claim,
        assessment: claim.assessment,
        confidence: claim.confidence,
        integrityEvidenceIds: claim.evidence.flatMap((source) => {
            const id = register({
                reference: { surface: 'fact_check', referenceId: `${claim.claimId}:${source.evidenceId}` },
                title: source.title,
                uri: source.uri,
                snippet: source.snippet,
                sourceType: source.sourceType,
                retrievedAt: source.retrievedAt,
                corroboration: source.corroboration,
            });
            return id ? [id] : [];
        }),
    }));

    const integrityTensions = tensions.map((tension) => ({
        topic: tension.topic,
        status: 'unresolved' as const,
        positions: tension.positions.map((position) => ({
            label: position.label,
            summary: position.summary,
            integrityEvidenceIds: position.evidence.flatMap((item) => {
                const id = register({
                    reference: { surface: 'tension', referenceId: item.evidenceId },
                    ...item.source,
                });
                return id ? [id] : [];
            }),
        })),
    }));

    const integrityAnomalies = anomalyResult.anomalies.map((anomaly, index) => ({
        type: anomaly.type,
        severity: anomaly.severity,
        evidenceBasis: anomaly.evidenceBasis,
        description: anomaly.description,
        integrityEvidenceIds: anomaly.evidence.flatMap((item) => {
            const id = register({
                reference: { surface: 'anomaly', referenceId: item.evidenceId },
                ...item.source,
            });
            return id ? [id] : [];
        }),
        affectedClaimIds: anomaly.affectedClaims.map((claim) => claim.claimId),
        unresolvedQuestions: anomaly.unresolvedQuestions,
    }));

    return {
        status: anomalyResult.status === 'complete' ? 'complete' : 'inconclusive',
        evidence: [...evidenceByUri.values()],
        claims: integrityClaims,
        tensions: integrityTensions,
        anomalies: integrityAnomalies,
    };
}
