import { describe, expect, it } from 'vitest';
import { resolveWikiArticleHref } from './wiki-link-resolver';

describe('resolveWikiArticleHref', () => {
    it('returns the Wiki deep link for a confirmed slug', () => {
        expect(resolveWikiArticleHref('research-d3')).toBe('/wiki?wiki=research-d3');
    });

    it('encodes slugs and rejects missing values', () => {
        expect(resolveWikiArticleHref('article with spaces')).toBe('/wiki?wiki=article%20with%20spaces');
        expect(resolveWikiArticleHref('  ')).toBeNull();
        expect(resolveWikiArticleHref(undefined)).toBeNull();
    });
});
