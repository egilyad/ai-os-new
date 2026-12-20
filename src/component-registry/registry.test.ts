import { describe, expect, it } from 'vitest';
import { listComponentPassports } from './selectors';
import { validateComponentRegistry } from './validation';

describe('initial Component Registry inventory', () => {
    it('contains all 20 source attachments across the registered passports', () => {
        const passports = listComponentPassports();
        const sourceDocuments = passports.flatMap((passport) =>
            passport.documents.filter((doc) => Boolean(doc.wikiSlug) && doc.id !== 'ai-graph-builder-wiki'),
        );
        const sourceFiles = new Set(sourceDocuments.map((doc) => doc.title));

        expect(passports).toHaveLength(8);
        expect(passports.find((item) => item.id === 'ai-graph-builder')?.documents.some((doc) => doc.id === 'ai-graph-builder-wiki' && doc.wikiSlug === 'panel-ai-graph-builder')).toBe(true);
        expect(sourceFiles.size).toBe(20);
        expect(
            passports
                .find((item) => item.id === 'knowledge-gap-discovery')
                ?.documents.filter((doc) => doc.wikiSlug),
        ).toHaveLength(12);
        expect(
            passports
                .find((item) => item.id === 'enriched-knowledge')
                ?.documents.filter((doc) => doc.wikiSlug),
        ).toHaveLength(11);
        expect(
            passports
                .find((item) => item.id === 'topic-research-system')
                ?.documents.filter((doc) => doc.wikiSlug),
        ).toHaveLength(3);
        expect(
            passports
                .find((item) => item.id === 'stochastic-exclusion-search')
                ?.documents.some((doc) => doc.id === 'ses-repository-integration-audit' && doc.externalUrl),
        ).toBe(true);
        expect(
            passports
                .find((item) => item.id === 'role-stochastic-search')
                ?.documents.some((doc) => doc.id === 'role-stochastic-search-integration-audit' && doc.externalUrl),
        ).toBe(true);
    });

    it('keeps the registry structurally valid after inventory expansion', () => {
        expect(validateComponentRegistry()).toEqual([]);
    });
});
