import { describe, expect, it } from 'vitest';
import { listComponentPassports } from './selectors';
import { validateComponentRegistry } from './validation';

describe('initial Component Registry inventory', () => {
    it('contains all 20 source attachments across the seven passports', () => {
        const passports = listComponentPassports();
        const sourceFiles = new Set(passports.flatMap((passport) => passport.documents.map((doc) => doc.title)));

        expect(passports).toHaveLength(7);
        expect(sourceFiles.size).toBe(20);
        expect(passports.find((item) => item.id === 'knowledge-gap-discovery')?.documents).toHaveLength(12);
        expect(passports.find((item) => item.id === 'enriched-knowledge')?.documents).toHaveLength(11);
        expect(passports.find((item) => item.id === 'topic-research-system')?.documents).toHaveLength(3);
    });

    it('keeps the registry structurally valid after inventory expansion', () => {
        expect(validateComponentRegistry()).toEqual([]);
    });
});
