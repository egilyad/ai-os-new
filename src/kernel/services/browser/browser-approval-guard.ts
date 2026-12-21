/** Safe display projection for browser-derived values in approval UI. */
export function safeBrowserApprovalText(value: unknown, maxLength = 160): string {
    if (typeof value !== 'string') return '';
    return value
        .replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ')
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
        if (parsed.search || parsed.hash) return '[URL contains hidden query or fragment]';
        if (typeof expectedOrigin === 'string' && parsed.origin !== expectedOrigin) return '[destination origin mismatch]';
        return safeBrowserApprovalText(parsed.origin + parsed.pathname, 220);
    } catch {
        return '[invalid URL]';
    }
}
