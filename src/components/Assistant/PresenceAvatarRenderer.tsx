import React from 'react';
import type { PresenceState } from '../../kernel/contracts/presence';

export type AssistantFaceStyle = 'classic' | 'robot' | 'orb' | 'muse' | 'anthropic';

interface PresenceAvatarRendererProps {
    faceStyle?: AssistantFaceStyle;
    state: PresenceState;
    size?: number;
    label?: string;
}

/** Lightweight SVG face. State is semantic; motion is CSS-driven and reduced-motion aware. */
export const PresenceAvatarRenderer: React.FC<PresenceAvatarRendererProps> = ({
    state,
    faceStyle = 'classic',
    size = 54,
    label = 'Agent presence',
}) => {
    const eyesClosed = state === 'offline';
    const mouthPath =
        state === 'speaking' ? 'M25 40 Q32 50 39 40' :
        state === 'diagnosing' ? 'M25 43 Q32 37 39 43' :
        state === 'milestone_reached' ? 'M25 39 Q32 47 39 39' :
        'M26 41 H38';

    return (
        <span
            className={`presence-avatar presence-avatar--${state} presence-avatar--${faceStyle}`}
            style={{ width: size, height: size, flex: '0 0 auto' }}
            aria-label={label}
            role="img"
        >
            <svg viewBox="0 0 64 64" width="100%" height="100%" aria-hidden="true">
                {faceStyle === 'muse' || faceStyle === 'anthropic' ? (
                    <g>
                        {faceStyle === 'muse' ? (
                            <>
                                <path d="M32 3 L39 19 L56 10 L49 28 L62 34 L47 40 L53 56 L37 49 L32 61 L26 49 L10 56 L16 40 L2 34 L16 28 L9 10 L26 19 Z" fill="#8b5cf6" opacity=".85" />
                                <circle cx="32" cy="32" r="19" fill="#ddd6fe" stroke="#6d28d9" strokeWidth="2" />
                            </>
                        ) : (
                            <>
                                {Array.from({ length: 12 }, (_, i) => (
                                    <path key={i} d="M29 5 L35 5 L37 22 L27 22 Z" transform={`rotate(${i * 30} 32 32)`} fill="#d97757" />
                                ))}
                                <circle cx="32" cy="32" r="19" fill="#f4d2bd" stroke="#b85e43" strokeWidth="2" />
                            </>
                        )}
                        {eyesClosed ? (
                            <path d="M20 28 Q24 31 28 28 M36 28 Q40 31 44 28" fill="none" stroke="#49342f" strokeWidth="2.5" strokeLinecap="round" />
                        ) : (
                            <g fill="#49342f"><circle cx="24" cy="28" r="2.7" /><circle cx="40" cy="28" r="2.7" /></g>
                        )}
                        <path d={mouthPath} fill="none" stroke="#49342f" strokeWidth="2.5" strokeLinecap="round" />
                    </g>
                ) : <>
                <circle className="presence-avatar__halo" cx="32" cy="32" r="27" />
                {faceStyle === 'robot' ? (
                    <rect className="presence-avatar__face" x="8" y="10" width="48" height="44" rx="12" />
                ) : faceStyle === 'orb' ? (
                    <ellipse className="presence-avatar__face" cx="32" cy="32" rx="22" ry="25" />
                ) : (
                    <circle className="presence-avatar__face" cx="32" cy="32" r="23" />
                )}
                {faceStyle === 'robot' && (
                    <path className="presence-avatar__mouth" d="M32 10 V6 M4 25 V36 M60 25 V36" />
                )}
                {eyesClosed ? (
                    <>
                        <path className="presence-avatar__eye" d="M19 28 Q23 31 27 28" />
                        <path className="presence-avatar__eye" d="M37 28 Q41 31 45 28" />
                    </>
                ) : (
                    <>
                        <circle className="presence-avatar__eye" cx="23" cy="28" r={faceStyle === 'orb' ? 4 : 2.8} />
                        <circle className="presence-avatar__eye" cx="41" cy="28" r={faceStyle === 'orb' ? 4 : 2.8} />
                    </>
                )}
                <path className="presence-avatar__mouth" d={mouthPath} />
                <circle className="presence-avatar__orbit" cx="32" cy="5" r="2.4" />
                </>}
            </svg>
        </span>
    );
};

export default PresenceAvatarRenderer;
