import type { EnrichmentMaterial } from '../../contracts/ek';

function fingerprint(text: string): Set<string> {
  return new Set(
    text.toLocaleLowerCase()
      .normalize('NFKC')
      .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
      .split(/\s+/)
      .filter((token) => token.length > 3),
  );
}

function similarity(left: ReadonlySet<string>, right: ReadonlySet<string>): number {
  if (!left.size || !right.size) return 0;
  let intersection = 0;
  for (const token of left) if (right.has(token)) intersection += 1;
  return intersection / (left.size + right.size - intersection);
}

function stableHash(value: string): string {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

/** Groups near-identical copies so syndicated pages are not counted as independent evidence. */
export function clusterSyndicatedMaterials(
  materials: readonly EnrichmentMaterial[],
  threshold = 0.72,
): EnrichmentMaterial[] {
  if (!Number.isFinite(threshold) || threshold <= 0 || threshold > 1) {
    throw new Error('Syndication similarity threshold must be in (0, 1].');
  }
  const clusters: { id: string; tokens: Set<string> }[] = [];
  return materials.map((material) => {
    const tokens = fingerprint(`${material.title} ${material.excerpt}`);
    const match = clusters.find((cluster) => similarity(tokens, cluster.tokens) >= threshold);
    if (match) return { ...material, clusterId: match.id };
    const clusterId = `syndication:${stableHash([...tokens].sort().join(' '))}`;
    clusters.push({ id: clusterId, tokens });
    return { ...material, clusterId };
  });
}
