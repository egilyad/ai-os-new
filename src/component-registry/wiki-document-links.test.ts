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

  it('points all six source-pack Wiki articles to the verified Gmail thread', () => {
    const sourceSlugs = [
      'component-spec-ses',
      'component-spec-role-stochastic-search',
      'component-spec-concept-blending',
      'component-spec-kgd-ek',
      'component-spec-topic-research-system',
      'component-spec-agent-presence',
    ];
    const sourceThread = 'https://mail.google.com/mail/u/0/#all/1a290a506ea209ea';
    const articles = WIKI_ARTICLES.filter((article) => sourceSlugs.includes(article.slug));

    expect(articles).toHaveLength(sourceSlugs.length);
    for (const article of articles) {
      expect(article.body).toContain(sourceThread);
      expect(article.body).not.toContain('r8891524515415439900');
    }
  });

  it('keeps Wiki article slugs unique', () => {
    const slugs = WIKI_ARTICLES.map((article) => article.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
  });
});


describe('Component Registry source attachment inventory', () => {
  it('catalogues all 23 unique source attachments from the verified Gmail package', () => {
    const expected = [
      'STOCHASTIC_EXCLUSION_SEARCH_ENGINEERING_SPEC_RU.md',
      'ROLE_STOCHASTIC_SEARCH_ENGINEERING_SPEC_RU.md',
      'CONCEPT_BLENDING_IMPLEMENTATION_SPEC_RU.md',
      'CONCEPT_BLENDING_REPOSITORY_AUDIT_RU.md',
      'KNOWLEDGE_GAP_DISCOVERY_ENRICHED_KNOWLEDGE_ENGINEERING_SPEC_RU.md',
      'KGD_EK_COVERAGE_AND_COMPLETENESS.md',
      'KGD_EK_ARCHITECTURE.md',
      'KGD_EK_DATA_MODEL.md',
      'KGD_EK_IMPLEMENTATION_SPEC.md',
      'KGD_EK_EVENTS_AND_CONTRACTS.md',
      'KGD_EK_UI_SPEC.md',
      'KGD_EK_EXECUTION_PLAN.md',
      'KGD_EK_FILE_TREE.md',
      'KGD_EK_REPOSITORY_INTEGRATION.md',
      'KGD_EK_TESTING_SPEC.md',
      'KGD_EK_OPEN_QUESTIONS.md',
      'TOPIC_PROFILER_REPOSITORY_AUDIT_RU.md',
      'TOPIC_RESEARCH_SYSTEM_PRE_SPEC_RU.md',
      'QUESTION_GRID_COVERAGE_RESEARCH_RU.md',
      'AGENT_PRESENCE_SYSTEM_RESEARCH_RU.md',
      'AI Graph Builder для SuperAgents OS — ТЗ v1.1',
      'AI Graph Builder: пользовательские knowledge-графы',
      'SES + Role Stochastic Search — repository integration audit (R0)',
    ];
    const catalogued = new Set(
      listComponentPassports().flatMap((passport) => passport.documents.map((document) => document.title)),
    );

    expect(catalogued).toEqual(new Set(expected));
  });

  it('keeps the shared KGD/EK package aligned while assigning coverage exclusively to KGD', () => {
    const kgd = listComponentPassports().find((passport) => passport.id === 'knowledge-gap-discovery');
    const ek = listComponentPassports().find((passport) => passport.id === 'enriched-knowledge');
    expect(kgd).toBeTruthy();
    expect(ek).toBeTruthy();

    const kgdTitles = new Set(kgd!.documents.map((document) => document.title));
    const ekTitles = new Set(ek!.documents.map((document) => document.title));
    expect(kgdTitles.has('KGD_EK_COVERAGE_AND_COMPLETENESS.md')).toBe(true);
    expect(ekTitles.has('KGD_EK_COVERAGE_AND_COMPLETENESS.md')).toBe(false);

    const shared = [...ekTitles];
    expect(shared.every((title) => kgdTitles.has(title))).toBe(true);
    expect(shared).toHaveLength(11);
  });
});
