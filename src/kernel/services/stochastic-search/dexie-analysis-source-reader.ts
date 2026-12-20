import type { IStochasticAnalysisSourceReader } from '../../contracts/stochastic-analysis-source';
import { getDexieDb } from '../database-service';

/** Default source adapter for the existing Stochastic Search research records. */
export class DexieStochasticAnalysisSourceReader implements IStochasticAnalysisSourceReader {
    async getSource(id: string) {
        const research = await getDexieDb().stochasticResearches.get(id);
        if (!research) return undefined;
        return {
            id: research.id,
            provider: research.provider,
            model: research.model,
        };
    }
}
