/** Builds the in-app deep link for a confirmed Wiki article slug. */
export function resolveWikiArticleHref(wikiSlug?: string): string | null {
    const slug = wikiSlug?.trim();
    if (!slug) return null;
    return `/wiki?wiki=${encodeURIComponent(slug)}`;
}
