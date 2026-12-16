import { getDexieDb } from '../database-service';
import type {
    IStochasticFindingStorage,
    StochasticFindingRecord,
} from '../../contracts/stochastic-search';

export class StochasticFindingStorage implements IStochasticFindingStorage {
    getFindings(researchId: string, analysisVersion: number): Promise<StochasticFindingRecord[]> {
        return getDexieDb()
            .stochasticFindings.where('[researchId+analysisVersion]')
            .equals([researchId, analysisVersion])
            .sortBy('sequence');
    }

    async putFindings(findings: StochasticFindingRecord[]): Promise<void> {
        if (findings.length === 0) return;
        await getDexieDb().stochasticFindings.bulkPut(findings);
    }
}
