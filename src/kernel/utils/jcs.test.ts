import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { canonicalizeJson, sha256CanonicalJson } from './jcs';

interface GoldenVector {
    name: string;
    input: unknown;
    canonical: string;
    sha256: string;
}

// Vitest may expose import.meta.url through a non-file Vite URL. Resolve the
// fixture from the repository root instead of passing that URL to Node fs.
const vectors = JSON.parse(
    readFileSync(resolve(process.cwd(), 'src/kernel/utils/jcs-golden-vectors.json'), 'utf8'),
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
        expect(() => canonicalizeJson({ value: 1n })).toThrow();
    });

    it('serializes finite IEEE 754 numbers outside the safe-integer range per RFC 8785', () => {
        expect(canonicalizeJson(9007199254740992)).toBe('9007199254740992');
        expect(canonicalizeJson(295147905179352830000)).toBe('295147905179352830000');
        expect(canonicalizeJson(1e21)).toBe('1e+21');
    });

    it('rejects cycles, accessors, hidden properties, and malformed Unicode', () => {
        const circular: Record<string, unknown> = {};
        circular.self = circular;
        expect(() => canonicalizeJson(circular)).toThrow(/circular/);

        const accessor = Object.defineProperty({}, 'value', {
            enumerable: true,
            get: () => 1,
        });
        expect(() => canonicalizeJson(accessor)).toThrow(/data properties/);

        const hidden = Object.defineProperty({}, 'secret', {
            enumerable: false,
            value: 'not serialized',
        });
        expect(() => canonicalizeJson(hidden)).toThrow(/data properties/);

        expect(() => canonicalizeJson('\\ud800')).toThrow(/Unicode/);
    });

    it('rejects array accessors and non-enumerable array elements', () => {
        const accessor: unknown[] = [];
        Object.defineProperty(accessor, '0', {
            configurable: true,
            enumerable: true,
            get: () => 1,
        });
        accessor.length = 1;
        expect(() => canonicalizeJson(accessor)).toThrow(/data elements/);

        const hidden: unknown[] = [];
        Object.defineProperty(hidden, '0', {
            configurable: true,
            enumerable: false,
            value: 1,
        });
        hidden.length = 1;
        expect(() => canonicalizeJson(hidden)).toThrow(/data elements/);
    });
});
