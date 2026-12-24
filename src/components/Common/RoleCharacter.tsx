import React from 'react';
import type { RoleVisualKind } from '../../kernel/types/role-types';

export const ROLE_VISUAL_KINDS: readonly RoleVisualKind[] = [
    'general', 'research', 'chemistry', 'coding', 'analysis', 'creative', 'management',
];

const palettes = [
    ['#d9a27f', '#704734', '#f5e3cd'],
    ['#b9c4a3', '#465b47', '#edf0dd'],
    ['#c8a9bc', '#69475f', '#f3e2ec'],
    ['#9fb9c2', '#385865', '#e2eef0'],
    ['#d9b875', '#705324', '#f8edcf'],
] as const;

function seedHash(seed: string): number {
    let hash = 2166136261;
    for (let i = 0; i < seed.length; i++) hash = Math.imul(hash ^ seed.charCodeAt(i), 16777619);
    return hash >>> 0;
}

interface RoleCharacterProps {
    /** Stable agent identity, not the role ID, when rendering an assigned agent. */
    seed: string;
    kind?: RoleVisualKind;
    size?: number;
    label?: string;
}

/** Local, deterministic portrait. Outfit changes do not change the base face. */
export const RoleCharacter: React.FC<RoleCharacterProps> = ({ seed, kind = 'general', size = 48, label }) => {
    const hash = seedHash(seed || 'agent');
    const [skin, ink, paper] = palettes[hash % palettes.length]!;
    const hair = (hash >>> 4) % 3;
    const glasses = ((hash >>> 8) & 1) === 1;
    const outfit: Record<RoleVisualKind, string> = {
        general: '#a65d40', research: '#53766c', chemistry: '#537c9b',
        coding: '#596a92', analysis: '#846790', creative: '#b77742', management: '#79604c',
    };
    const color = outfit[kind] || outfit.general;
    return (
        <svg viewBox="0 0 64 64" width={size} height={size} role={label ? 'img' : undefined}
            aria-label={label} aria-hidden={label ? undefined : true} style={{ flexShrink: 0 }}>
            <rect x="1" y="1" width="62" height="62" rx="16" fill={paper} stroke={ink} strokeOpacity=".25" />
            <path d="M9 62 Q10 45 24 43 L40 43 Q54 45 55 62Z" fill={color} />
            <path d="M27 39 H37 V48 Q32 52 27 48Z" fill={skin} stroke={ink} strokeWidth="1.5" />
            <path d="M18 23 Q18 10 32 10 Q46 10 46 23 V32 Q45 43 32 44 Q19 43 18 32Z" fill={skin} stroke={ink} strokeWidth="1.6" />
            {hair === 0 ? <path d="M17 26 Q13 8 31 8 Q48 7 47 25 Q39 22 34 16 Q28 25 17 26Z" fill={ink} /> :
             hair === 1 ? <path d="M17 25 Q14 10 30 8 Q46 7 47 23 Q39 15 32 18 Q24 22 17 25Z" fill={ink} /> :
             <path d="M17 24 Q14 12 24 10 Q32 4 41 11 Q49 14 47 25 L41 19 Q29 24 17 24Z" fill={ink} />}
            <g fill={ink}><circle cx="25" cy="29" r="2" /><circle cx="39" cy="29" r="2" /></g>
            {glasses && <g fill="none" stroke={ink} strokeWidth="1.5"><rect x="19" y="25" width="12" height="9" rx="3" /><rect x="33" y="25" width="12" height="9" rx="3" /><path d="M31 28 H33" /></g>}
            <path d="M27 37 Q32 40 37 37" fill="none" stroke={ink} strokeWidth="1.5" strokeLinecap="round" />
            <g transform="translate(44 43)">
                <circle cx="8" cy="8" r="8" fill={paper} stroke={ink} strokeWidth=".8" />
                <g fill="none" stroke={ink} strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
                    {kind === 'chemistry' ? <path d="M6 3 H10 M7 3 V7 L4 12 H12 L9 7 V3 M6 10 H10" /> :
                     kind === 'research' ? <><circle cx="7" cy="7" r="3.5" /><path d="M10 10 L13 13" /></> :
                     kind === 'coding' ? <path d="M6 5 L3 8 L6 11 M10 5 L13 8 L10 11" /> :
                     kind === 'analysis' ? <path d="M4 12 V9 M8 12 V6 M12 12 V3" /> :
                     kind === 'creative' ? <path d="M4 12 L6 8 L11 3 L13 5 L8 10Z" /> :
                     kind === 'management' ? <path d="M3 5 H13 M3 8 H10 M3 11 H7" /> :
                     <path d="M8 3 L10 6 L13 8 L10 10 L8 13 L6 10 L3 8 L6 6Z" />}
                </g>
            </g>
        </svg>
    );
};
