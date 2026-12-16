export interface CosineVectorInput {
    id: string;
    vector: Float32Array;
}
export interface CosinePairOutput {
    leftId: string;
    rightId: string;
    score: number;
}

export function scoreCosinePairs(
    vectors: CosineVectorInput[],
    threshold: number,
    topK = 5,
): CosinePairOutput[] {
    const best = new Map<string, Array<{ other: string; score: number }>>();
    const keepTop = (id: string, other: string, score: number) => {
        const neighbors = best.get(id) ?? [];
        if (neighbors.length < topK || score > (neighbors[neighbors.length - 1]?.score ?? -1)) {
            neighbors.push({ other, score });
            neighbors.sort((a, b) => b.score - a.score);
            if (neighbors.length > topK) neighbors.pop();
            best.set(id, neighbors);
        }
    };
    for (let leftIndex = 0; leftIndex < vectors.length; leftIndex++) {
        const left = vectors[leftIndex];
        if (!left) continue;
        for (let rightIndex = leftIndex + 1; rightIndex < vectors.length; rightIndex++) {
            const right = vectors[rightIndex];
            if (!right || left.vector.length !== right.vector.length) continue;
            let score = 0;
            for (let i = 0; i < left.vector.length; i++)
                score += (left.vector[i] ?? 0) * (right.vector[i] ?? 0);
            score = Math.min(1, Math.max(-1, score));
            if (score < threshold) continue;
            keepTop(left.id, right.id, score);
            keepTop(right.id, left.id, score);
        }
    }
    const pairs = new Map<string, CosinePairOutput>();
    for (const [id, neighbors] of best)
        for (const neighbor of neighbors) {
            const key = [id, neighbor.other].sort().join('\u0000');
            pairs.set(key, {
                leftId: [id, neighbor.other].sort()[0] ?? '',
                rightId: [id, neighbor.other].sort()[1] ?? '',
                score: neighbor.score,
            });
        }
    return [...pairs.values()];
}

if (typeof self !== 'undefined' && typeof document === 'undefined') {
    self.addEventListener(
        'message',
        (
            event: MessageEvent<{
                requestId: string;
                vectors: CosineVectorInput[];
                threshold: number;
                topK?: number;
            }>,
        ) => {
            try {
                self.postMessage({
                    requestId: event.data.requestId,
                    pairs: scoreCosinePairs(
                        event.data.vectors,
                        event.data.threshold,
                        event.data.topK,
                    ),
                });
            } catch (error) {
                self.postMessage({
                    requestId: event.data.requestId,
                    error: error instanceof Error ? error.message : String(error),
                });
            }
        },
    );
}
