/** Safe display projection for browser-derived values in approval UI. */
function replaceControlCharacters(value: string): string {
    return Array.from(value, char => {
        const code = char.codePointAt(0) ?? 0;
        return code <= 0x1f || (code >= 0x7f && code <= 0x9f) ? ' ' : char;
    }).join('');
}

export function safeBrowserApprovalText(value: unknown, maxLength = 160): string {
    if (typeof value !== 'string') return '';
    return replaceControlCharacters(value)
        .replace(/[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '�')
        .replace(/\s+/g, ' ')
        .slice(0, maxLength);
}

/** Only show an unambiguous HTTP(S) origin/path in approval UI. */
export function safeBrowserApprovalUrl(value: unknown, expectedOrigin?: unknown): string {
    if (typeof value !== 'string') return '[invalid URL]';
    try {
        const parsed = new URL(value);
        if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password) return '[invalid URL]';
        if (typeof expectedOrigin === 'string' && parsed.origin !== expectedOrigin) return '[destination origin mismatch]';
        const hiddenSuffix = parsed.search || parsed.hash ? ' [query/fragment hidden]' : '';
        return safeBrowserApprovalText(parsed.origin + parsed.pathname, 190) + hiddenSuffix;
    } catch {
        return '[invalid URL]';
    }
}
