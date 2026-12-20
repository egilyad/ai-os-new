import { create, insert, search, type AnyOrama } from '@orama/orama';
import type { IEmbeddingPort } from '../../contracts/parity';
import type { ILLMClientService } from '../../contracts/provider-adapter';
import type { IEventBus } from '../../types/interfaces';
import type { StochasticFindingRecord } from '../../contracts/stochastic-search';
import type {
    IStochasticAnalysisSourceReader,
    StochasticAnalysisSourceContext,
} from '../../contracts/stochastic-analysis-source';
import type {
    ContradictionVerdict,
    SimilarityCandidate,
    StochasticAnalysisConfigRecord,
    StochasticClusterRecord,
    StochasticContradictionRecord,
    StochasticEmbeddingRecord,
    StochasticMergeGroupRecord,
    StochasticSimilarityPairRecord,
} from '../../contracts/stochastic-search-analysis';
import { EVENTS } from '../../events/event-names';
import { DexieStochasticAnalysisSourceReader } from './dexie-analysis-source-reader';
import { StochasticAnalysisStorage } from './stochastic-analysis-storage';
import { StochasticFindingStorage } from './stochastic-finding-storage';
import { scoreCosinePairs, type CosineVectorInput } from '../../workers/stochastic-cosine.worker';

const DEFAULT_TAU_MID = 0.8;
const DEFAULT_TAU_HIGH = 0.92;
const DEFAULT_JUDGE_BUDGET = 2000;
const yieldToUi = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

function vectorKey(researchId: string, version: number, findingId: string): string {
    return `${researchId}:${version}:${findingId}`;
}
function pairKey(researchId: string, version: number, left: string, right: string): string {
    const ids = [left, right].sort();
    return `${researchId}:${version}:${ids[0]}:${ids[1]}`;
}
function normalizeVector(values: number[]): Float32Array {
    const vector = Float32Array.from(values);
    let norm = 0;
    for (const value of vector) norm += value * value;
    norm = Math.sqrt(norm);
    if (!norm) throw new Error('Embedding provider returned an empty vector');
    for (let i = 0; i < vector.length; i++) vector[i] = (vector[i] ?? 0) / norm;
    return vector;
}
const NEGATIONS = [
    'не',
    'нет',
    'нельзя',
    'без',
    'только',
    'кроме',
    'not',
    'no',
    'never',
    'without',
    'only',
    'except',
];
export function hasNegationMismatch(left: string, right: string): boolean {
    const tokens = (text: string) => new Set(text.toLocaleLowerCase().match(/[\p{L}]+/gu) ?? []);
    const a = tokens(left);
    const b = tokens(right);
    return NEGATIONS.some((word) => a.has(word) !== b.has(word));
}
function jaccard(left: string, right: string): number {
    const words = (text: string) =>
        new Set(
            (text.toLocaleLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter(
                (word) => word.length > 1,
            ),
        );
    const a = words(left);
    const b = words(right);
    if (!a.size || !b.size) return 0;
    let overlap = 0;
    for (const word of a) if (b.has(word)) overlap++;
    return overlap / (a.size + b.size - overlap);
}
function sharesNamedEntityOrNumber(left: string, right: string): boolean {
    const values = (text: string) =>
        new Set(text.match(/\b\d+(?:[.,]\d+)?%?|\b[A-ZА-ЯЁ][\p{L}\p{N}_-]{2,}/gu) ?? []);
    const a = values(left);
    const b = values(right);
    return [...a].some((value) => b.has(value));
}
function dot(left: Float32Array, right: Float32Array): number {
    if (left.length !== right.length) return 0;
    let score = 0;
    for (let i = 0; i < left.length; i++) score += (left[i] ?? 0) * (right[i] ?? 0);
    return score;
}

interface JudgeResult {
    id: string;
    verdict: ContradictionVerdict;
    confidence: number;
    reason: string;
}

/** Versioned analysis pipeline; original answers and finding records are never modified. */
export class StochasticSearchAnalysisService {
    constructor(
        private readonly llm: ILLMClientService,
        private readonly embeddings: IEmbeddingPort,
        private readonly eventBus: IEventBus,
        private readonly storage = new StochasticAnalysisStorage(),
        private readonly findingStorage = new StochasticFindingStorage(),
        private readonly sourceReader: IStochasticAnalysisSourceReader =
            new DexieStochasticAnalysisSourceReader(),
    ) {}

    async createAnalysisVersion(
        researchId: string,
        sourceVersion: number,
        thresholds: { tauMid: number; tauHigh: number },
    ): Promise<number> {
        if (!(
            thresholds.tauMid >= 0 &&
            thresholds.tauMid < thresholds.tauHigh &&
            thresholds.tauHigh <= 1
        ))
            throw new Error('Similarity thresholds must satisfy 0 ≤ τmid < τhigh ≤ 1.');
        const sourceConfig = await this.storage.getConfig(researchId, sourceVersion);
        if (!sourceConfig) throw new Error('Run the analysis before calibrating its thresholds.');
        const nextVersion = sourceVersion + 1;
        const sourceFindings = await this.storage.getFindings(researchId, sourceVersion);
        const idMap = new Map<string, string>();
        const cloned = sourceFindings.map((item) => {
            const id = `${researchId}:a${nextVersion}:${item.runId}:${item.sequence % 100000}`;
            idMap.set(item.id, id);
            return {
                ...item,
                id,
                analysisVersion: nextVersion,
            };
        });
        await this.findingStorage.putFindings(cloned);
        const sourceEmbeddings = await this.storage.getEmbeddings(researchId, sourceVersion);
        await this.storage.putEmbeddings(
            sourceEmbeddings.flatMap((item) => {
                const findingId = idMap.get(item.findingId);
                if (!findingId) return [];
                return [
                    {
                        ...item,
                        id: vectorKey(researchId, nextVersion, findingId),
                        findingId,
                        analysisVersion: nextVersion,
                        vector: item.vector.slice(),
                        createdAt: Date.now(),
                    },
                ];
            }),
        );
        await this.storage.putConfig({
            ...sourceConfig,
            id: `${researchId}:${nextVersion}`,
            analysisVersion: nextVersion,
            ...thresholds,
            createdAt: Date.now(),
        });
        return nextVersion;
    }

    async getSnapshot(researchId: string, analysisVersion = 1) {
        const [config, similarityPairs, mergeGroups, contradictions, clusters, syntheses] =
            await Promise.all([
                this.storage.getConfig(researchId, analysisVersion),
                this.storage.getSimilarityPairs(researchId, analysisVersion),
                this.storage.getMergeGroups(researchId, analysisVersion),
                this.storage.getContradictions(researchId, analysisVersion),
                this.storage.getClusters(researchId, analysisVersion),
                this.storage.getSyntheses(researchId, analysisVersion),
            ]);
        return { config, similarityPairs, mergeGroups, contradictions, clusters, syntheses };
    }

    async synthesize(researchId: string, analysisVersion = 1): Promise<void> {
        const research = await this.sourceReader.getSource(researchId);
        if (!research) throw new Error(`Research not found: ${researchId}`);
        const [findings, clusters] = await Promise.all([
            this.storage.getFindings(researchId, analysisVersion),
            this.storage.getClusters(researchId, analysisVersion),
        ]);
        if (!findings.length) throw new Error('Extract findings before synthesis');
        const saved = await this.storage.getSyntheses(researchId, analysisVersion);
        if (saved.some((item) => item.sectionId === 'final')) return;
        const savedById = new Map(saved.map((item) => [item.id, item]));
        const summaries: string[] = [];
        let totalTokens = 0;
        const work = clusters.length
            ? clusters
            : [{ label: 'All findings', memberFindingIds: findings.map((item) => item.id) }];
        for (let index = 0; index < work.length; index++) {
            const cluster = work[index];
            if (!cluster) continue;
            const members = cluster.memberFindingIds
                .map((id) => findings.find((item) => item.id === id))
                .filter((item): item is StochasticFindingRecord => item !== undefined);
            for (let offset = 0; offset < members.length; offset += 40) {
                const batch = members.slice(offset, offset + 40);
                const savedId = `${researchId}:${analysisVersion}:map:${index}:${offset}`;
                const savedSummary = savedById.get(savedId);
                if (savedSummary) {
                    summaries.push(`### ${cluster.label}\n\n${savedSummary.content}`);
                    totalTokens += savedSummary.tokens;
                    continue;
                }
                const response = await this.llm.chat(
                    [
                        {
                            role: 'user',
                            content: `Составь компактную сводку темы «${cluster.label}» из находок. Сохраняй условия и различай факты, гипотезы и рекомендации. Не разрешай и не скрывай расхождения.\n${batch.map((item) => `- [${item.category}] ${item.verbatim}${item.qualifiers ? ` (${item.qualifiers})` : ''}`).join('\n')}`,
                        },
                    ],
                    {
                        provider: research.provider,
                        model: research.model,
                        temperature: 0.2,
                        maxTokens: 1000,
                        priority: 'low',
                        cacheScope: {
                            sessionId: `${researchId}:${analysisVersion}:synthesis:${index}:${offset}`,
                            role: 'stochastic-search-synthesis',
                        },
                    },
                );
                if (response.error) throw new Error(response.error);
                totalTokens += response.tokens;
                summaries.push(`### ${cluster.label}\n\n${response.content}`);
                const record = {
                    id: savedId,
                    researchId,
                    analysisVersion,
                    sectionId: `map-${index}-${offset}`,
                    content: response.content,
                    tokens: response.tokens,
                    model: research.model,
                    createdAt: Date.now(),
                };
                await this.storage.putSyntheses([record]);
            }
        }
        const reduced = await this.llm.chat(
            [
                {
                    role: 'user',
                    content: `Собери итоговое резюме из тематических сводок. Сохрани важные оговорки и противоречия; не добавляй неподтверждённые факты.\n${summaries.join('\n\n')}`,
                },
            ],
            {
                provider: research.provider,
                model: research.model,
                temperature: 0.2,
                maxTokens: 2000,
                priority: 'low',
                cacheScope: {
                    sessionId: `${researchId}:${analysisVersion}:synthesis:reduce`,
                    role: 'stochastic-search-synthesis',
                },
            },
        );
        if (reduced.error) throw new Error(reduced.error);
        totalTokens += reduced.tokens;
        await this.storage.putSyntheses([
            {
                id: `${researchId}:${analysisVersion}:final`,
                researchId,
                analysisVersion,
                sectionId: 'final',
                content: reduced.content,
                tokens: totalTokens,
                model: research.model,
                createdAt: Date.now(),
            },
        ]);
        await this.storage.putStage({
            id: `${researchId}:${analysisVersion}:synthesis`,
            researchId,
            analysisVersion,
            stage: 'synthesis',
            status: 'completed',
            processed: work.length,
            total: work.length,
            updatedAt: Date.now(),
        });
        this.emit(researchId, 'synthesis');
    }

    async analyzeDuplicates(
        researchId: string,
        analysisVersion = 1,
        thresholds?: { tauMid: number; tauHigh: number },
    ): Promise<void> {
        const db = getDexieDb();
        const research = await db.stochasticResearches.get(researchId);
        if (!research) throw new Error(`Research not found: ${researchId}`);
        const findings = await this.storage.getFindings(researchId, analysisVersion);
        if (!findings.length) throw new Error('Extract findings before semantic deduplication');
        const config = await this.ensureConfig(research, analysisVersion, thresholds);
        this.emit(researchId, 'embedding');
        const embeddings = await this.ensureEmbeddings(
            researchId,
            analysisVersion,
            findings,
            config,
        );
        await this.storage.putStage({
            id: `${researchId}:${analysisVersion}:embedding`,
            researchId,
            analysisVersion,
            stage: 'embedding',
            status: 'completed',
            processed: findings.length,
            total: findings.length,
            updatedAt: Date.now(),
        });
        this.emit(researchId, 'deduplication');
        const vectors = findings
            .map((finding) => ({ id: finding.id, vector: embeddings.get(finding.id)?.vector }))
            .filter(
                (item): item is { id: string; vector: Float32Array } => item.vector !== undefined,
            );
        const cosinePairs = await this.cosinePairs(vectors, config.tauMid);
        const candidates = await this.hybridCandidates(findings, cosinePairs, embeddings);
        const pairs = await this.judgeSimilarities(research, analysisVersion, candidates, config);
        await this.storage.putSimilarityPairs(pairs);
        await this.storage.putMergeGroups(
            this.makeMergeGroups(researchId, analysisVersion, findings, pairs),
        );
        await this.storage.putStage({
            id: `${researchId}:${analysisVersion}:deduplication`,
            researchId,
            analysisVersion,
            stage: 'deduplication',
            status: 'completed',
            processed: pairs.length,
            total: candidates.length,
            updatedAt: Date.now(),
        });
        this.emit(researchId, 'deduplication');
    }

    async detectContradictions(researchId: string, analysisVersion = 1): Promise<void> {
        const db = getDexieDb();
        const research = await db.stochasticResearches.get(researchId);
        if (!research) throw new Error(`Research not found: ${researchId}`);
        const findings = await this.storage.getFindings(researchId, analysisVersion);
        const [pairs, clusters, mergeGroups, embeddingRecords] = await Promise.all([
            this.storage.getSimilarityPairs(researchId, analysisVersion),
            this.storage.getClusters(researchId, analysisVersion),
            this.storage.getMergeGroups(researchId, analysisVersion),
            this.storage.getEmbeddings(researchId, analysisVersion),
        ]);
        const config = await this.storage.getConfig(researchId, analysisVersion);
        const tauMid = config?.tauMid ?? DEFAULT_TAU_MID;
        const byId = new Map(findings.map((finding) => [finding.id, finding]));
        const vectorById = new Map(embeddingRecords.map((item) => [item.findingId, item.vector]));
        const candidates = new Map<string, SimilarityCandidate>();
        for (const pair of pairs) {
            const isMerged = pair.decision === 'auto_merge' || pair.decision === 'llm_merge';
            if (!isMerged && pair.decision !== 'keep' && pair.decision !== 'pending') continue;
            if (!isMerged && pair.cosine < tauMid && !pair.negationGuard) continue;
            const left = byId.get(pair.leftFindingId);
            const right = byId.get(pair.rightFindingId);
            if (left && right)
                candidates.set(pair.id, {
                    left,
                    right,
                    cosine: pair.cosine,
                    negationGuard: pair.negationGuard,
                });
        }
        for (const group of mergeGroups) {
            const members = group.memberFindingIds
                .map((id) => byId.get(id))
                .filter((item): item is StochasticFindingRecord => item !== undefined);
            const perFindingCount = new Map<string, number>();
            for (let i = 0; i < members.length; i++) {
                const left = members[i];
                if (!left || (perFindingCount.get(left.id) ?? 0) >= 10) continue;
                let selected = 0;
                for (let j = i + 1; j < members.length && selected < 10; j++) {
                    const right = members[j];
                    if (!right || (perFindingCount.get(right.id) ?? 0) >= 10) continue;
                    const id = pairKey(researchId, analysisVersion, left.id, right.id);
                    const leftVector = vectorById.get(left.id);
                    const rightVector = vectorById.get(right.id);
                    candidates.set(id, {
                        left,
                        right,
                        cosine: leftVector && rightVector ? dot(leftVector, rightVector) : 1,
                        negationGuard: hasNegationMismatch(left.verbatim, right.verbatim),
                    });
                    perFindingCount.set(left.id, (perFindingCount.get(left.id) ?? 0) + 1);
                    perFindingCount.set(right.id, (perFindingCount.get(right.id) ?? 0) + 1);
                    selected++;
                }
            }
        }
        const clusterOf = new Map<string, string>();
        for (const cluster of clusters)
            for (const findingId of cluster.memberFindingIds) clusterOf.set(findingId, cluster.id);
        const lexicalIndex = await create({ schema: { id: 'string', text: 'string' } });
        for (let index = 0; index < findings.length; index++) {
            const finding = findings[index];
            if (!finding) continue;
            await insert(lexicalIndex as AnyOrama, { id: finding.id, text: finding.normalized });
            if (index > 0 && index % 100 === 0) await yieldToUi();
        }
        const perFinding = new Map<string, number>();
        for (let index = 0; index < findings.length; index++) {
            const finding = findings[index];
            if (!finding) continue;
            const result = await search(lexicalIndex as AnyOrama, {
                term: finding.normalized,
                properties: ['text'],
                limit: 11,
            });
            for (const hit of result.hits) {
                const hitCluster = clusterOf.get(hit.id);
                const findingCluster = clusterOf.get(finding.id);
                if (
                    hit.id === finding.id ||
                    (hitCluster && findingCluster && hitCluster === findingCluster)
                )
                    continue;
                const other = byId.get(hit.id);
                if (
                    !other ||
                    (!sharesNamedEntityOrNumber(finding.verbatim, other.verbatim) &&
                        jaccard(finding.normalized, other.normalized) < 0.25)
                )
                    continue;
                if ((perFinding.get(finding.id) ?? 0) >= 10) break;
                const id = pairKey(researchId, analysisVersion, finding.id, other.id);
                if (candidates.has(id)) continue;
                candidates.set(id, {
                    left: finding,
                    right: other,
                    cosine: 0,
                    negationGuard: hasNegationMismatch(finding.normalized, other.normalized),
                });
                perFinding.set(finding.id, (perFinding.get(finding.id) ?? 0) + 1);
            }
            if (index > 0 && index % 100 === 0) await yieldToUi();
        }
        const result: StochasticContradictionRecord[] = [];
        const budget = config?.maxJudgeCalls ?? DEFAULT_JUDGE_BUDGET;
        const shortlist = [...candidates.values()].slice(0, budget);
        for (let index = 0; index < shortlist.length; index += 10) {
            const batch = shortlist.slice(index, index + 10);
            let decisions = new Map<string, JudgeResult>();
            try {
                decisions = await this.judgeContradictions(research, analysisVersion, batch);
            } catch {
                /* Keep budgeted pairs pending if the judge is unavailable. */
            }
            for (const item of batch) {
                const id = pairKey(researchId, analysisVersion, item.left.id, item.right.id);
                const decision = decisions.get(id);
                result.push({
                    id,
                    researchId,
                    analysisVersion,
                    leftFindingId: item.left.id,
                    rightFindingId: item.right.id,
                    verdict: decision?.verdict ?? 'pending',
                    confidence: decision?.confidence ?? 0,
                    reason: decision?.reason ?? 'Judge did not return a valid classification.',
                    status:
                        decision?.verdict === 'contradicting' && decision.confidence >= 50
                            ? 'potential_contradiction'
                            : 'pending',
                    updatedAt: Date.now(),
                });
            }
        }
        await this.storage.putContradictions(result);
        await this.storage.putStage({
            id: `${researchId}:${analysisVersion}:contradictions`,
            researchId,
            analysisVersion,
            stage: 'contradictions',
            status: 'completed',
            processed: result.length,
            total: candidates.size,
            updatedAt: Date.now(),
        });
        this.emit(researchId, 'contradictions');
    }

    async reviewContradiction(
        id: string,
        status: 'confirmed_contradiction' | 'dismissed',
    ): Promise<void> {
        await this.storage.updateContradiction(id, status);
    }

    async clusterFindings(researchId: string, analysisVersion = 1): Promise<void> {
        const findings = await this.storage.getFindings(researchId, analysisVersion);
        const embeddings = await this.storage.getEmbeddings(researchId, analysisVersion);
        const vectorMap = new Map(embeddings.map((item) => [item.findingId, item.vector]));
        const config = await this.storage.getConfig(researchId, analysisVersion);
        const tauMidForClusters = config?.tauMid ?? DEFAULT_TAU_MID;
        const neighbors = new Map<string, Array<{ id: string; weight: number }>>();
        for (const finding of findings) neighbors.set(finding.id, []);
        const clusterPairs = await this.cosinePairs(
            findings
                .map((item) => ({ id: item.id, vector: vectorMap.get(item.id) }))
                .filter(
                    (item): item is { id: string; vector: Float32Array } =>
                        item.vector !== undefined,
                ),
            tauMidForClusters,
            10,
        );
        for (const pair of clusterPairs) {
            neighbors.get(pair.leftId)?.push({ id: pair.rightId, weight: pair.score });
            neighbors.get(pair.rightId)?.push({ id: pair.leftId, weight: pair.score });
        }
        const community = louvainCommunities(
            findings.map((item) => item.id),
            neighbors,
        );
        const grouped = new Map<string, StochasticFindingRecord[]>();
        for (const finding of findings) {
            const communityId = community.get(finding.id);
            const members =
                communityId && communityId !== 'unclustered'
                    ? (grouped.get(communityId) ?? [])
                    : [];
            if (communityId && communityId !== 'unclustered') {
                members.push(finding);
                grouped.set(communityId, members);
            }
        }
        const clusters: StochasticClusterRecord[] = [];
        for (const [id, members] of grouped) {
            const terms = topTerms(
                members.map((item) => item.normalized),
                findings.map((item) => item.normalized),
            );
            clusters.push({
                id: `${researchId}:${analysisVersion}:${id}`,
                researchId,
                analysisVersion,
                label: terms.join(' · ') || 'Unclustered',
                memberFindingIds: members.map((item) => item.id),
                createdAt: Date.now(),
            });
        }
        for (const finding of findings)
            if (community.get(finding.id) === 'unclustered') {
                clusters.push({
                    id: `${researchId}:${analysisVersion}:unclustered:${finding.id}`,
                    researchId,
                    analysisVersion,
                    label: 'Unclustered',
                    memberFindingIds: [finding.id],
                    createdAt: Date.now(),
                });
            }
        await this.storage.putClusters(clusters);
        await this.storage.putStage({
            id: `${researchId}:${analysisVersion}:clustering`,
            researchId,
            analysisVersion,
            stage: 'clustering',
            status: 'completed',
            processed: findings.length,
            total: findings.length,
            updatedAt: Date.now(),
        });
        this.emit(researchId, 'clustering');
    }

    private async ensureConfig(
        research: StochasticAnalysisSourceContext,
        version: number,
        thresholds?: { tauMid: number; tauHigh: number },
    ): Promise<StochasticAnalysisConfigRecord> {
        const existing = await this.storage.getConfig(research.id, version);
        const embeddingModel =
            this.embeddings.describe?.().model ?? 'configured-provider-embedding';
        if (existing) {
            if (existing.embeddingModel !== embeddingModel)
                throw new Error(
                    'Embedding model changed; start a new analysis version to preserve cached vectors.',
                );
            if (
                thresholds &&
                (thresholds.tauMid !== existing.tauMid || thresholds.tauHigh !== existing.tauHigh)
            )
                throw new Error('Threshold changes require a new analysis version.');
            return existing;
        }
        const config: StochasticAnalysisConfigRecord = {
            id: `${research.id}:${version}`,
            researchId: research.id,
            analysisVersion: version,
            tauMid: thresholds?.tauMid ?? DEFAULT_TAU_MID,
            tauHigh: thresholds?.tauHigh ?? DEFAULT_TAU_HIGH,
            maxJudgeCalls: DEFAULT_JUDGE_BUDGET,
            embeddingModel,
            createdAt: Date.now(),
        };
        await this.storage.putConfig(config);
        return config;
    }

    private async ensureEmbeddings(
        researchId: string,
        version: number,
        findings: StochasticFindingRecord[],
        config: StochasticAnalysisConfigRecord,
    ): Promise<Map<string, StochasticEmbeddingRecord>> {
        const records = await this.storage.getEmbeddings(researchId, version);
        const cache = new Map(
            records
                .filter((item) => item.model === config.embeddingModel)
                .map((item) => [item.findingId, item]),
        );
        const missing = findings.filter((item) => !cache.has(item.id));
        for (let index = 0; index < missing.length; index += 100) {
            const batch = missing.slice(index, index + 100);
            const output = await this.embeddings.embed(batch.map((item) => item.normalized));
            if (output.length !== batch.length)
                throw new Error(
                    'Embedding provider returned a different number of vectors than requested.',
                );
            const createdAt = Date.now();
            const saved = batch.map((finding, position) => {
                const values = output[position];
                if (!values) throw new Error(`Missing embedding for finding ${finding.id}`);
                const record: StochasticEmbeddingRecord = {
                    id: vectorKey(researchId, version, finding.id),
                    researchId,
                    analysisVersion: version,
                    findingId: finding.id,
                    model: config.embeddingModel,
                    vector: normalizeVector(values),
                    createdAt,
                };
                cache.set(finding.id, record);
                return record;
            });
            await this.storage.putEmbeddings(saved);
        }
        return cache;
    }

    private async cosinePairs(vectors: CosineVectorInput[], threshold: number, topK = 5) {
        if (typeof Worker === 'undefined') return scoreCosinePairs(vectors, threshold, topK);
        const worker = new Worker(
            new URL('../../workers/stochastic-cosine.worker.ts', import.meta.url),
            { type: 'module' },
        );
        try {
            return await new Promise<ReturnType<typeof scoreCosinePairs>>((resolve, reject) => {
                const requestId = globalThis.crypto.randomUUID();
                worker.onmessage = (
                    event: MessageEvent<{
                        requestId: string;
                        pairs?: ReturnType<typeof scoreCosinePairs>;
                        error?: string;
                    }>,
                ) => {
                    if (event.data.requestId !== requestId) return;
                    if (event.data.error) reject(new Error(event.data.error));
                    else resolve(event.data.pairs ?? []);
                };
                worker.onerror = () => reject(new Error('Cosine similarity worker failed'));
                worker.postMessage({
                    requestId,
                    vectors: vectors.map((item) => ({ id: item.id, vector: item.vector.slice() })),
                    threshold,
                    topK,
                });
            });
        } finally {
            worker.terminate();
        }
    }

    private async hybridCandidates(
        findings: StochasticFindingRecord[],
        cosinePairs: Array<{ leftId: string; rightId: string; score: number }>,
        embeddings: Map<string, StochasticEmbeddingRecord>,
    ): Promise<SimilarityCandidate[]> {
        const byId = new Map(findings.map((item) => [item.id, item]));
        const candidatePairs = new Map<
            string,
            { left: StochasticFindingRecord; right: StochasticFindingRecord; cosine: number }
        >();
        for (const pair of cosinePairs) {
            const left = byId.get(pair.leftId);
            const right = byId.get(pair.rightId);
            if (left && right)
                candidatePairs.set(
                    pairKey(left.researchId, left.analysisVersion, left.id, right.id),
                    { left, right, cosine: pair.score },
                );
        }
        const orama = await create({ schema: { id: 'string', text: 'string' } });
        for (let index = 0; index < findings.length; index++) {
            const finding = findings[index];
            if (!finding) continue;
            await insert(orama as AnyOrama, { id: finding.id, text: finding.normalized });
            if (index > 0 && index % 100 === 0) await yieldToUi();
        }
        for (let index = 0; index < findings.length; index++) {
            const finding = findings[index];
            if (!finding) continue;
            const result = await search(orama as AnyOrama, {
                term: finding.normalized,
                properties: ['text'],
                limit: 6,
            });
            for (const hit of result.hits) {
                if (hit.id === finding.id) continue;
                const other = byId.get(hit.id);
                if (!other) continue;
                const key = pairKey(
                    finding.researchId,
                    finding.analysisVersion,
                    finding.id,
                    other.id,
                );
                if (candidatePairs.has(key)) continue;
                const leftVector = embeddings.get(finding.id)?.vector;
                const rightVector = embeddings.get(other.id)?.vector;
                candidatePairs.set(key, {
                    left: finding,
                    right: other,
                    cosine: leftVector && rightVector ? dot(leftVector, rightVector) : 0,
                });
            }
            if (index > 0 && index % 100 === 0) await yieldToUi();
        }
        return [...candidatePairs.values()].map((pair) => ({
            ...pair,
            negationGuard: hasNegationMismatch(pair.left.normalized, pair.right.normalized),
        }));
    }

    private async judgeSimilarities(
        research: StochasticAnalysisSourceContext,
        version: number,
        candidates: SimilarityCandidate[],
        config: StochasticAnalysisConfigRecord,
    ): Promise<StochasticSimilarityPairRecord[]> {
        const pairs: StochasticSimilarityPairRecord[] = [];
        const toJudge: SimilarityCandidate[] = [];
        for (const candidate of candidates) {
            const id = pairKey(research.id, version, candidate.left.id, candidate.right.id);
            if (!candidate.negationGuard && candidate.cosine >= config.tauHigh) {
                pairs.push({
                    id,
                    researchId: research.id,
                    analysisVersion: version,
                    leftFindingId: candidate.left.id,
                    rightFindingId: candidate.right.id,
                    cosine: candidate.cosine,
                    negationGuard: false,
                    decision: 'auto_merge',
                    confidence: 100,
                });
            } else if (candidate.negationGuard || candidate.cosine >= config.tauMid)
                toJudge.push(candidate);
            else
                pairs.push({
                    id,
                    researchId: research.id,
                    analysisVersion: version,
                    leftFindingId: candidate.left.id,
                    rightFindingId: candidate.right.id,
                    cosine: candidate.cosine,
                    negationGuard: false,
                    decision: 'keep',
                });
        }
        let budget = config.maxJudgeCalls;
        let judgedCount = 0;
        for (let index = 0; index < toJudge.length && budget > 0; index += 10) {
            const batch = toJudge.slice(index, index + Math.min(10, budget));
            budget -= batch.length;
            judgedCount += batch.length;
            let verdicts = new Map<string, JudgeResult>();
            try {
                verdicts = await this.judgeSimilaritiesBatch(research, version, batch);
            } catch {
                /* Leave each pair unresolved for safe review. */
            }
            for (const candidate of batch) {
                const id = pairKey(research.id, version, candidate.left.id, candidate.right.id);
                const forward = verdicts.get(`${id}:forward`);
                const reverse = verdicts.get(`${id}:reverse`);
                const equivalent =
                    forward?.verdict === 'equivalent' && reverse?.verdict === 'equivalent';
                const differences =
                    equivalent && forward.reason !== reverse.reason
                        ? `${forward.reason}; ${reverse.reason}`
                        : undefined;
                pairs.push({
                    id,
                    researchId: research.id,
                    analysisVersion: version,
                    leftFindingId: candidate.left.id,
                    rightFindingId: candidate.right.id,
                    cosine: candidate.cosine,
                    negationGuard: candidate.negationGuard,
                    decision: equivalent ? 'llm_merge' : forward && reverse ? 'keep' : 'pending',
                    confidence: Math.min(forward?.confidence ?? 0, reverse?.confidence ?? 0),
                    differences,
                });
            }
        }
        for (const candidate of toJudge.slice(judgedCount)) {
            const id = pairKey(research.id, version, candidate.left.id, candidate.right.id);
            pairs.push({
                id,
                researchId: research.id,
                analysisVersion: version,
                leftFindingId: candidate.left.id,
                rightFindingId: candidate.right.id,
                cosine: candidate.cosine,
                negationGuard: candidate.negationGuard,
                decision: 'pending',
            });
        }
        return pairs;
    }

    private async judgeSimilaritiesBatch(
        research: StochasticAnalysisSourceContext,
        version: number,
        batch: SimilarityCandidate[],
    ): Promise<Map<string, JudgeResult>> {
        const pairLines = batch
            .flatMap((item) => {
                const id = pairKey(research.id, version, item.left.id, item.right.id);
                return [
                    `{"id":"${id}:forward","a":${JSON.stringify(item.left.verbatim)},"b":${JSON.stringify(item.right.verbatim)}}`,
                    `{"id":"${id}:reverse","a":${JSON.stringify(item.right.verbatim)},"b":${JSON.stringify(item.left.verbatim)}}`,
                ];
            })
            .join('\n');
        const response = await this.llm.chat(
            [
                {
                    role: 'user',
                    content: `Определи, выражают ли утверждения один смысл. Верни JSON {"pairs":[{"id":"...","verdict":"equivalent|not_equivalent|unclear","confidence":0,"reason":"..."}]}. Внимательно сравни отрицания, условия, даты и область действия. Порядок A/B проверяется отдельно.\n${pairLines}`,
                },
            ],
            {
                provider: research.provider,
                model: research.model,
                temperature: 0,
                maxTokens: 4096,
                responseFormat: { type: 'json_object' },
                priority: 'low',
                cacheScope: {
                    sessionId: `${research.id}:${version}:dedup-judge:${globalThis.crypto.randomUUID()}`,
                    role: 'stochastic-search-judge',
                },
            },
        );
        return this.parseJudge(response.content, ['equivalent', 'not_equivalent', 'unclear']);
    }

    private async judgeContradictions(
        research: StochasticAnalysisSourceContext,
        version: number,
        batch: SimilarityCandidate[],
    ): Promise<Map<string, JudgeResult>> {
        const lines = batch.map((item) => ({
            id: pairKey(research.id, version, item.left.id, item.right.id),
            a: { text: item.left.verbatim, context: item.left.qualifiers },
            b: { text: item.right.verbatim, context: item.right.qualifiers },
        }));
        const response = await this.llm.chat(
            [
                {
                    role: 'user',
                    content: `Классифицируй каждую пару: equivalent, contradicting, complementary-different-conditions, version-or-time-specific, perspective-difference или unrelated. Верни JSON {"pairs":[{"id":"...","verdict":"...","confidence":0,"reason":"..."}]}. Утверждения contradicting только если не могут быть одновременно истинны при одинаковых условиях, версиях и времени. Сравни полярность, квантификаторы, условия, версии, даты. Не разрешай противоречия.\n${JSON.stringify(lines)}`,
                },
            ],
            {
                provider: research.provider,
                model: research.model,
                temperature: 0,
                maxTokens: 4096,
                responseFormat: { type: 'json_object' },
                priority: 'low',
                cacheScope: {
                    sessionId: `${research.id}:${version}:contradiction-judge:${globalThis.crypto.randomUUID()}`,
                    role: 'stochastic-search-judge',
                },
            },
        );
        return this.parseJudge(response.content, [
            'equivalent',
            'contradicting',
            'complementary-different-conditions',
            'version-or-time-specific',
            'perspective-difference',
            'unrelated',
        ]);
    }

    private parseJudge(content: string, allowed: string[]): Map<string, JudgeResult> {
        try {
            const parsed: unknown = JSON.parse(content);
            if (
                !parsed ||
                typeof parsed !== 'object' ||
                !('pairs' in parsed) ||
                !Array.isArray(parsed.pairs)
            )
                return new Map();
            const results = new Map<string, JudgeResult>();
            for (const raw of parsed.pairs) {
                if (!raw || typeof raw !== 'object') continue;
                const row = raw as Record<string, unknown>;
                if (
                    typeof row.id !== 'string' ||
                    typeof row.verdict !== 'string' ||
                    !allowed.includes(row.verdict)
                )
                    continue;
                results.set(row.id, {
                    id: row.id,
                    verdict: row.verdict as ContradictionVerdict,
                    confidence:
                        typeof row.confidence === 'number'
                            ? Math.max(0, Math.min(100, row.confidence))
                            : 0,
                    reason: typeof row.reason === 'string' ? row.reason : '',
                });
            }
            return results;
        } catch {
            return new Map();
        }
    }

    private makeMergeGroups(
        researchId: string,
        version: number,
        findings: StochasticFindingRecord[],
        pairs: StochasticSimilarityPairRecord[],
    ): StochasticMergeGroupRecord[] {
        const parent = new Map(findings.map((item) => [item.id, item.id]));
        const root = (id: string): string => {
            const p = parent.get(id);
            if (!p || p === id) return id;
            const r = root(p);
            parent.set(id, r);
            return r;
        };
        for (const pair of pairs)
            if (pair.decision === 'auto_merge' || pair.decision === 'llm_merge') {
                const a = root(pair.leftFindingId);
                const b = root(pair.rightFindingId);
                if (a !== b) parent.set(b, a);
            }
        const groups = new Map<string, StochasticFindingRecord[]>();
        for (const finding of findings) {
            const key = root(finding.id);
            const list = groups.get(key) ?? [];
            list.push(finding);
            groups.set(key, list);
        }
        const output: StochasticMergeGroupRecord[] = [];
        for (const group of groups.values()) {
            const frequencies = new Map<string, number>();
            for (const finding of group)
                frequencies.set(finding.runId, (frequencies.get(finding.runId) ?? 0) + 1);
            const representative = [...group].sort(
                (a, b) =>
                    (frequencies.get(b.runId) ?? 0) - (frequencies.get(a.runId) ?? 0) ||
                    a.id.localeCompare(b.id),
            )[0];
            if (!representative) continue;
            const groupId = `${researchId}:${version}:${representative.id}`;
            const memberIds = group.map((item) => item.id).sort();
            const pairDifferences = pairs
                .filter(
                    (pair) =>
                        memberIds.includes(pair.leftFindingId) &&
                        memberIds.includes(pair.rightFindingId),
                )
                .map((pair) => pair.differences)
                .filter((value): value is string => Boolean(value));
            const record: StochasticMergeGroupRecord = {
                id: groupId,
                researchId,
                analysisVersion: version,
                representativeId: representative.id,
                memberFindingIds: memberIds,
                occurrenceCount: new Set(group.map((item) => item.runId)).size,
                verbatimVariants: [...new Set(group.map((item) => item.verbatim))],
                differences: [...new Set(pairDifferences)],
            };
            output.push(record);
        }
        return output;
    }

    private emit(researchId: string, stage: string): void {
        this.eventBus.emit(EVENTS.STOCHASTIC_SEARCH_UPDATED, { researchId, stage });
    }
}

function louvainCommunities(
    ids: string[],
    neighbors: Map<string, Array<{ id: string; weight: number }>>,
): Map<string, string> {
    const graph = new Map(ids.map((id) => [id, new Map<string, number>()]));
    for (const [id, edges] of neighbors)
        for (const edge of edges) {
            const a = graph.get(id);
            const b = graph.get(edge.id);
            if (!a || !b || id === edge.id) continue;
            const weight = Math.max(0, edge.weight);
            a.set(edge.id, Math.max(a.get(edge.id) ?? 0, weight));
            b.set(id, Math.max(b.get(id) ?? 0, weight));
        }
    const degree = new Map<string, number>();
    for (const id of ids)
        degree.set(
            id,
            [...(graph.get(id)?.values() ?? [])].reduce((sum, value) => sum + value, 0),
        );
    const totalWeight = [...degree.values()].reduce((sum, value) => sum + value, 0);
    const labels = new Map(ids.map((id) => [id, id]));
    const communityWeight = new Map(ids.map((id) => [id, degree.get(id) ?? 0]));
    let moved = true;
    let pass = 0;
    // Louvain modularity local-moving phase with deterministic node/community tie breaks.
    while (moved && pass++ < 20) {
        moved = false;
        for (const id of ids) {
            const current = labels.get(id);
            const nodeDegree = degree.get(id) ?? 0;
            if (!current || nodeDegree === 0) continue;
            const weights = new Map<string, number>();
            for (const [neighbor, weight] of graph.get(id) ?? []) {
                const label = labels.get(neighbor);
                if (label) weights.set(label, (weights.get(label) ?? 0) + weight);
            }
            communityWeight.set(current, (communityWeight.get(current) ?? 0) - nodeDegree);
            const score = (community: string) =>
                (weights.get(community) ?? 0) -
                (nodeDegree * (communityWeight.get(community) ?? 0)) /
                    Math.max(totalWeight, Number.EPSILON);
            const candidates = [...weights.keys(), current].filter(
                (value, index, all) => all.indexOf(value) === index,
            );
            const best = candidates
                .map((community) => ({ community, gain: score(community) }))
                .sort((a, b) => b.gain - a.gain || a.community.localeCompare(b.community))[0];
            const next = best && best.gain > score(current) + 1e-12 ? best.community : current;
            labels.set(id, next);
            communityWeight.set(next, (communityWeight.get(next) ?? 0) + nodeDegree);
            if (next !== current) moved = true;
        }
    }
    const sizes = new Map<string, number>();
    for (const label of labels.values()) sizes.set(label, (sizes.get(label) ?? 0) + 1);
    for (const id of ids) {
        const label = labels.get(id);
        if (label && (sizes.get(label) ?? 0) < 3) labels.set(id, 'unclustered');
    }
    return labels;
}

function topTerms(texts: string[], corpus: string[]): string[] {
    const termFrequency = new Map<string, number>();
    const documentFrequency = new Map<string, number>();
    for (const text of corpus) {
        const terms = new Set(text.match(/[\p{L}\p{N}]{3,}/gu) ?? []);
        for (const term of terms)
            documentFrequency.set(term, (documentFrequency.get(term) ?? 0) + 1);
    }
    for (const text of texts)
        for (const term of text.match(/[\p{L}\p{N}]{3,}/gu) ?? [])
            termFrequency.set(term, (termFrequency.get(term) ?? 0) + 1);
    return [...termFrequency]
        .map(
            ([term, count]) =>
                [
                    term,
                    count *
                        (Math.log((corpus.length + 1) / ((documentFrequency.get(term) ?? 0) + 1)) +
                            1),
                ] as const,
        )
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .slice(0, 5)
        .map(([term]) => term);
}
