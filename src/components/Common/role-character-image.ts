import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { RoleCharacter } from './RoleCharacter';
import type { RoleVisualKind } from '../../kernel/types/role-types';

// vis-network accepts image URLs rather than React elements. Keep the same
// portrait renderer as the rest of the UI, with no remote image dependency.
const cache = new Map<string, string>();

export function roleCharacterImage(seed: string, kind: RoleVisualKind): string {
    const key = JSON.stringify([seed, kind]);
    const existing = cache.get(key);
    if (existing) return existing;
    const svg = renderToStaticMarkup(React.createElement(RoleCharacter, { seed, kind, size: 64 }));
    const url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    if (cache.size >= 256) cache.clear();
    cache.set(key, url);
    return url;
}
