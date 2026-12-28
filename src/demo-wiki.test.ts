import { describe, expect, it } from 'vitest';
import { DEMO_WIKI_ARTICLES, searchDemoWiki } from './demo-wiki';

describe('public Demo Wiki', () => {
    it('contains a small curated explanatory corpus', () => {
        expect(DEMO_WIKI_ARTICLES.length).toBeGreaterThanOrEqual(5);
        expect(new Set(DEMO_WIKI_ARTICLES.map((article) => article.id)).size).toBe(DEMO_WIKI_ARTICLES.length);
    });

    it('searches titles and article content', () => {
        expect(searchDemoWiki('cognitive').map((article) => article.id)).toContain('cognitive-processes');
        expect(searchDemoWiki('local PC').map((article) => article.id)).toContain('public-demo-boundary');
    });

    it('returns the full curated corpus for an empty query', () => {
        expect(searchDemoWiki('')).toHaveLength(DEMO_WIKI_ARTICLES.length);
    });

    it('does not embed runtime paths, credentials or local storage identifiers', () => {
        const corpus = JSON.stringify(DEMO_WIKI_ARTICLES);
        expect(corpus).not.toMatch(/localStorage|api.?key|token|gmail|src\//i);
    });
});
