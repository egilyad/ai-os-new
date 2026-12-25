export interface StochasticAnalysisSourceContext {
    id: string;
    provider: string;
    model: string;
}

/**
 * Supplies only the immutable execution metadata required by the shared
 * stochastic analysis algorithms. Implementations may read from SS research
 * records, role experiments, or another component-owned dataset without
 * creating synthetic rows in the Stochastic Search research table.
 */
export interface IStochasticAnalysisSourceReader {
    getSource(id: string): Promise<StochasticAnalysisSourceContext | undefined>;
}
