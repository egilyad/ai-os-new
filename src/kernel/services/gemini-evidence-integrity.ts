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
        return `${url.protocol}//${url.host.toLowerCase()}${url.pathname}${url.search}`;
    } catch {
        return null;
    }
}

function getSourceCluster(uri: string): { key: string; reason: 'doi' | 'arxiv' | 'domain' } {
    const url = new URL(uri);
    const doi = url.pathname.match(/(?:doi\.org\/|\/doi\/)(10\.\d{4,9}\/[^/?#]+)/i)?.[1];
    if (doi) return { key: `doi:${doi.toLowerCase()}`, reason: 'doi' };
    const arxiv = url.hostname.toLowerCase() === 'arxiv.org'
        ? url.pathname.match(/\/(?:abs|pdf)\/([\d.]+(?:v\d+)?)/i)?.[1]
        : null;
    if (arxiv) return { key: `arxiv:${arxiv.toLowerCase()}`, reason: 'arxiv' };
    const domain = url.hostname.toLowerCase().replace(/^www\./, '');
    return { key: `domain:${domain}`, reason: 'domain' };
}

function getRecordAgeDays(timestamp: number, asOf: number): number | null {
    if (!Number.isFinite(timestamp) || timestamp <= 0) return null;
    // Research adapters populate timestamp with Date.now() (milliseconds).
    const age = Math.floor((asOf - timestamp) / 86_400_000);
    return age < 0 ? null : age;
}

function getFreshness(ageDays: number | null): 'fresh' | 'recent' | 'stale' | 'unknown' {
    if (ageDays === null) return 'unknown';
    if (ageDays <= 7) return 'fresh';
    if (ageDays <= 30) return 'recent';
    return 'stale';
}

/**
 * Joins existing research outputs without another model call.
 * Cluster labels are conservative origin hints, not proof of publisher independence.
 */
export function buildGeminiEvidenceIntegrityReport(
    claims: GeminiClaimAnalysis[],
    anomalyResult: GeminiAnomalyResult,
    tensions: GeminiResearchTension[] = [],
    asOf = Date.now(),
): GeminiEvidenceIntegrityReport {
    const evidenceByUri = new Map<string, GeminiEvidenceIntegrityReport['evidence'][number]>();
    const clusterIds = new Map<string, string>();

    const register = (input: EvidenceInput): string | null => {
        const key = canonicalUri(input.uri);
        if (!key) return null;
        let item = evidenceByUri.get(key);
        if (!item) {
            const cluster = getSourceCluster(input.uri);
            let sourceClusterId = clusterIds.get(cluster.key);
            if (!sourceClusterId) {
                sourceClusterId = `SC${clusterIds.size + 1}`;
                clusterIds.set(cluster.key, sourceClusterId);
            }
            const ageDays = getRecordAgeDays(input.retrievedAt, asOf);
            item = {
                integrityId: `EI${evidenceByUri.size + 1}`,
                title: input.title,
                uri: input.uri,
                snippet: input.snippet.slice(0, 500),
                sourceType: input.sourceType,
                retrievedAt: input.retrievedAt,
                corroboration: 'not_independently_verified',
                ageDays,
                freshness: getFreshness(ageDays),
                sourceClusterId,
                sourceClusterReason: cluster.reason,
                references: [],
            };
            evidenceByUri.set(key, item);
        }
        if (!item.references.some((ref) =>
            ref.surface === input.reference.surface && ref.referenceId === input.reference.referenceId,
        )) item.references.push(input.reference);
        return item.integrityId;
    };

    const integrityClaims = claims.map((claim) => {
        const ids = claim.evidence.flatMap((source) => {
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
        });
        const uniqueIds = [...new Set(ids)];
        const sources = uniqueIds.flatMap((id) => {
            const source = [...evidenceByUri.values()].find((item) => item.integrityId === id);
            return source ? [source] : [];
        });
        const distinctDomains = new Set(sources.map((source) => {
            try {
                return new URL(source.uri).hostname.toLowerCase().replace(/^www\./, '');
            } catch {
                return '';
            }
        }).filter(Boolean)).size;
        const freshnessValues = sources.map((source) => source.freshness);
        const freshness: GeminiEvidenceIntegrityReport['claims'][number]['evidenceContext']['freshness'] = freshnessValues.includes('fresh') ? 'fresh'
            : freshnessValues.includes('recent') ? 'recent'
                : freshnessValues.length > 0 && freshnessValues.every((value) => value === 'stale') ? 'stale'
                    : 'unknown';
        return {
            claimId: claim.claimId,
            claim: claim.claim,
            assessment: claim.assessment,
            confidence: claim.confidence,
            evidenceContext: {
                citedSourceCount: uniqueIds.length,
                distinctDomainCount: distinctDomains,
                sourceDiversity: distinctDomains === 0 ? 'none' as const
                    : distinctDomains === 1 ? 'single_domain' as const
                        : 'multiple_domains_unverified' as const,
                freshness,
            },
            integrityEvidenceIds: uniqueIds,
        };
    });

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

    const integrityAnomalies = anomalyResult.anomalies.map((anomaly) => ({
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
