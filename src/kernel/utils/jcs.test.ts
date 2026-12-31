import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { canonicalizeJson, sha256CanonicalJson } from './jcs';

interface GoldenVector {
    name: string;
    input: unknown;
    canonical: string;
    sha256: string;
}

const vectors = JSON.parse(
    readFileSync(new URL('./jcs-golden-vectors.json', import.meta.url), 'utf8'),
) as GoldenVector[];

describe('RFC 8785 JCS canonicalization', () => {
    it.each(vectors)('matches shared vector: $name', async (vector) => {
        expect(canonicalizeJson(vector.input)).toBe(vector.canonical);
        expect(await sha256CanonicalJson(vector.input)).toBe(vector.sha256);
    });

    it('rejects values that JSON serialization would silently omit or coerce', () => {
        expect(() => canonicalizeJson({ value: undefined })).toThrow();
        const sparse = new Array(2);
        sparse[1] = 1;
        expect(() => canonicalizeJson(sparse)).toThrow();
        expect(() => canonicalizeJson(Number.NaN)).toThrow();
        expect(() => canonicalizeJson(Number.POSITIVE_INFINITY)).toThrow();
        expect(() => canonicalizeJson(9007199254740992)).toThrow();
        expect(() => canonicalizeJson({ value: 1n })).toThrow();
    });

    it('rejects cycles, accessors, and malformed Unicode', () => {
        const circular: Record<string, unknown> = {};
        circular.self = circular;
        expect(() => canonicalizeJson(circular)).toThrow(/circular/);
        const accessor = Object.defineProperty({}, 'value', {
            enumerable: true,
            get: () => 1,
        });
        expect(() => canonicalizeJson(accessor)).toThrow(/data properties/);
        expect(() => canonicalizeJson('\ud800')).toThrow(/Unicode/);
    });
});
