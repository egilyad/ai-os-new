/** 
 * RFC 8785 JSON Canonicalization Scheme (JCS) for JSON-compatible values.
 * Accepts only plain JSON data and never silently coerces unsupported values.
 */
function assertWellFormedUnicode(value: string): void {
    for (let index = 0; index < value.length; index += 1) {
        const code = value.charCodeAt(index);
        if (code >= 0xd800 && code <= 0xdbff) {
            const next = value.charCodeAt(index + 1);
            if (!(next >= 0xdc00 && next <= 0xdfff)) {
                throw new TypeError('JCS strings must contain well-formed Unicode');
            }
            index += 1;
        } else if (code >= 0xdc00 && code <= 0xdfff) {
            throw new TypeError('JCS strings must contain well-formed Unicode');
        }
    }
}

function quote(value: string): string {
    assertWellFormedUnicode(value);
    return JSON.stringify(value);
}

function serialize(value: unknown, ancestors: Set<object>): string {
    if (value === null) return 'null';
    if (typeof value === 'string') return quote(value);
    if (typeof value === 'boolean') return value ? 'true' : 'false';

    if (typeof value === 'number') {
        if (!Number.isFinite(value)) throw new TypeError('JCS does not permit non-finite numbers');
        // RFC 8785 serializes every finite IEEE 754 number using ECMAScript
        // number serialization. Safe-integer limits are an application-level
        // interoperability recommendation, not a restriction of the JCS algorithm.
        return JSON.stringify(value);
    }

    if (typeof value !== 'object' || value === undefined) {
        throw new TypeError('Value is not representable as JSON');
    }
    if (ancestors.has(value)) throw new TypeError('JCS input must not contain circular references');
    ancestors.add(value);

    try {
        if (Array.isArray(value)) {
            if (Object.getPrototypeOf(value) !== Array.prototype) {
                throw new TypeError('JCS arrays must use the standard array prototype');
            }
            const ownKeys = Reflect.ownKeys(value);
            if (ownKeys.some((key) => typeof key === 'symbol'
                || (key !== 'length' && !/^(0|[1-9][0-9]*)$/.test(key)))) {
                throw new TypeError('JCS arrays must not contain extra properties');
            }
            const items: string[] = [];
            for (let index = 0; index < value.length; index += 1) {
                if (!Object.prototype.hasOwnProperty.call(value, index)) {
                    throw new TypeError('JCS arrays must not contain sparse elements');
                }
                const descriptor = Object.getOwnPropertyDescriptor(value, String(index));
                if (!descriptor || !descriptor.enumerable || !('value' in descriptor)) {
                    throw new TypeError('JCS arrays must contain enumerable data elements only');
                }
                items.push(serialize(descriptor.value, ancestors));
            }
            return '[' + items.join(',') + ']';
        }

        const prototype = Object.getPrototypeOf(value);
        if (prototype !== Object.prototype && prototype !== null) {
            throw new TypeError('JCS objects must be plain objects');
        }
        const ownKeys = Reflect.ownKeys(value);
        if (ownKeys.some((key) => typeof key === 'symbol')) {
            throw new TypeError('JCS objects must not contain symbol keys');
        }

        const record = value as Record<string, unknown>;
        const keys = (ownKeys as string[]).sort();
        const entries = keys.map((key) => {
            assertWellFormedUnicode(key);
            const descriptor = Object.getOwnPropertyDescriptor(record, key);
            if (!descriptor || !descriptor.enumerable || !('value' in descriptor)) {
                throw new TypeError('JCS objects must contain enumerable data properties only');
            }
            return quote(key) + ':' + serialize(descriptor.value, ancestors);
        });
        return '{' + entries.join(',') + '}';
    } finally {
        ancestors.delete(value);
    }
}

/** Return the RFC 8785 canonical JSON representation of a JSON value. */
export function canonicalizeJson(value: unknown): string {
    return serialize(value, new Set<object>());
}

/** SHA-256 of the UTF-8 bytes of the RFC 8785 canonical JSON representation. */
export async function sha256CanonicalJson(value: unknown): Promise<string> {
    if (!globalThis.crypto?.subtle) throw new Error('Web Crypto SHA-256 is unavailable');
    const bytes = new TextEncoder().encode(canonicalizeJson(value));
    const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}
