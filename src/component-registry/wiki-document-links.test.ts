import { describe, expect, it } from 'vitest';
import { listComponentPassports } from './selectors';
import { WIKI_ARTICLES } from '../components/WikiPanel/wiki-articles';

describe('Component Registry Wiki document links', () => {
  it('resolves every Wiki slug referenced by a component document', () => {
    const wikiSlugs = new Set(WIKI_ARTICLES.map((article) => article.slug));
    const missing = listComponentPassports().flatMap((passport) =>
      passport.documents
        .filter((document) => document.wikiSlug && !wikiSlugs.has(document.wikiSlug))
        .map((document) => `${passport.id}:${document.title} -> ${document.wikiSlug}`),
    );

    expect(missing).toEqual([]);
  });

  it('registers all six VisualMind source-pack index articles', () => {
    const slugs = WIKI_ARTICLES.map((article) => article.slug);
    expect(slugs).toEqual(expect.arrayContaining([
      'component-spec-ses',
      'component-spec-role-stochastic-search',
      'component-spec-concept-blending',
      'component-spec-kgd-ek',
      'component-spec-topic-research-system',
      'component-spec-agent-presence',
    ]));
  });

  it('keeps Wiki article slugs unique', () => {
    const slugs = WIKI_ARTICLES.map((article) => article.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
  });
});
