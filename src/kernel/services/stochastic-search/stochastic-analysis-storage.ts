import { getDexieDb } from '../database-service';
import type { StochasticFindingRecord } from '../../contracts/stochastic-search';
import type {
    StochasticAnalysisConfigRecord,
    StochasticEmbeddingRecord,
    StochasticSimilarityPairRecord,
    StochasticMergeGroupRecord,
    StochasticContradictionRecord,
    StochasticClusterRecord,
    StochasticAnalysisStageRecord,
} from '../../contracts/stochastic-search-analysis';

export class StochasticAnalysisStorage {
    getFindings(researchId: string, version: number): Promise<StochasticFindingRecord[]> {
        return getDexieDb()
            .stochasticFindings.where('[researchId+analysisVersion]')
            .equals([researchId, version])
            .sortBy('sequence');
    }
    getEmbeddings(researchId: string, version: number): Promise<StochasticEmbeddingRecord[]> {
        return getDexieDb()
            .stochasticEmbeddings.where('[researchId+analysisVersion]')
            .equals([researchId, version])
            .toArray();
    }
    putEmbeddings(records: StochasticEmbeddingRecord[]): Promise<number> {
        return getDexieDb()
            .stochasticEmbeddings.bulkPut(records)
            .then(() => records.length);
    }
    putConfig(config: StochasticAnalysisConfigRecord): Promise<string> {
        return getDexieDb().stochasticAnalysisConfigs.put(config);
    }
    async getConfig(
        researchId: string,
        version: number,
    ): Promise<StochasticAnalysisConfigRecord | undefined> {
        return getDexieDb()
            .stochasticAnalysisConfigs.where('[researchId+analysisVersion]')
            .equals([researchId, version])
            .first();
    }
    putSimilarityPairs(records: StochasticSimilarityPairRecord[]): Promise<number> {
        return getDexieDb()
            .stochasticSimilarityPairs.bulkPut(records)
            .then(() => records.length);
    }
    getSimilarityPairs(
        researchId: string,
        version: number,
    ): Promise<StochasticSimilarityPairRecord[]> {
        return getDexieDb()
            .stochasticSimilarityPairs.where('[researchId+analysisVersion]')
            .equals([researchId, version])
            .toArray();
    }
    putMergeGroups(records: StochasticMergeGroupRecord[]): Promise<number> {
        return getDexieDb()
            .stochasticMergeGroups.bulkPut(records)
            .then(() => records.length);
    }
    getMergeGroups(researchId: string, version: number): Promise<StochasticMergeGroupRecord[]> {
        return getDexieDb()
            .stochasticMergeGroups.where('[researchId+analysisVersion]')
            .equals([researchId, version])
            .toArray();
    }
    putContradictions(records: StochasticContradictionRecord[]): Promise<number> {
        return getDexieDb()
            .stochasticContradictions.bulkPut(records)
            .then(() => records.length);
    }
    getContradictions(
        researchId: string,
        version: number,
    ): Promise<StochasticContradictionRecord[]> {
        return getDexieDb()
            .stochasticContradictions.where('[researchId+analysisVersion]')
            .equals([researchId, version])
            .toArray();
    }
    async updateContradiction(
        id: string,
        status: StochasticContradictionRecord['status'],
    ): Promise<void> {
        await getDexieDb().stochasticContradictions.update(id, { status, updatedAt: Date.now() });
    }
    putClusters(records: StochasticClusterRecord[]): Promise<number> {
        return getDexieDb()
            .stochasticClusters.bulkPut(records)
            .then(() => records.length);
    }
    getClusters(researchId: string, version: number): Promise<StochasticClusterRecord[]> {
        return getDexieDb()
            .stochasticClusters.where('[researchId+analysisVersion]')
            .equals([researchId, version])
            .toArray();
    }
    putStage(record: StochasticAnalysisStageRecord): Promise<string> {
        return getDexieDb().stochasticAnalysisStages.put(record);
    }
    getSyntheses(researchId: string, version: number) {
        return getDexieDb()
            .stochasticSyntheses.where('[researchId+analysisVersion]')
            .equals([researchId, version])
            .toArray();
    }
    putSyntheses(
        records: import('../../contracts/stochastic-search-analysis').StochasticSynthesisRecord[],
    ): Promise<number> {
        return getDexieDb()
            .stochasticSyntheses.bulkPut(records)
            .then(() => records.length);
    }
}
