import type { EnrichmentMaterial } from '../../contracts/ek';
function fingerprint(text: string): Set<string> {
  return new Set(text.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}\s]+/gu, ' ').split(/\s+/).filter((token) => token.length > 3));
}
function similarity(a: Set<string>, b: Set<string>): number {
  if (!a.size || !b.size) return 0;
  let common = 0;
  for (const token of a) if (b.has(token)) common += 1;
  return common / (a.size + b.size - common);
}
/** Groups near-identical reposts so they are not counted as independent evidence. */
export function clusterSyndicatedMaterials(materials: readonly EnrichmentMaterial[], threshold = 0.72): EnrichmentMaterial[] {
  if (!Number.isFinite(threshold) || threshold < 0 || threshold > 1) throw new Error('Syndication threshold must be between 0 and 1.');
  const clusters: { id: string; tokens: Set<string> }[] = [];
  return materials.map((item) => {
    const tokens = fingerprint(`${item.title} ${item.excerpt}`);
    const match = clusters.find((cluster) => similarity(tokens, cluster.tokens) >= threshold);
    if (match) return { ...item, clusterId: match.id };
    const clusterId = `cluster-${clusters.length + 1}`;
    clusters.push({ id: clusterId, tokens });
    return { ...item, clusterId };
  });
}
