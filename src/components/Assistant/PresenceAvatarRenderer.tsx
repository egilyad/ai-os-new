import React from 'react';
import type { PresenceState } from '../../kernel/contracts/presence';

interface PresenceAvatarRendererProps {
    state: PresenceState;
    size?: number;
    label?: string;
}

/** Lightweight SVG face. State is semantic; motion is CSS-driven and reduced-motion aware. */
export const PresenceAvatarRenderer: React.FC<PresenceAvatarRendererProps> = ({
    state,
    size = 54,
    label = 'Agent presence',
}) => {
    const eyesClosed = state === 'offline' || state === 'sleeping';
    const mouthPath =
        state === 'speaking' ? 'M25 40 Q32 50 39 40' :
        state === 'diagnosing' ? 'M25 43 Q32 37 39 43' :
        state === 'milestone_reached' ? 'M25 39 Q32 47 39 39' :
        'M26 41 H38';

    return (
        <span
            className={`presence-avatar presence-avatar--${state}`}
            style={{ width: size, height: size, flex: '0 0 auto' }}
            aria-label={label}
            role="img"
        >
            <svg viewBox="0 0 64 64" width="100%" height="100%" aria-hidden="true">
                <circle className="presence-avatar__halo" cx="32" cy="32" r="27" />
                <circle className="presence-avatar__face" cx="32" cy="32" r="23" />
                {eyesClosed ? (
                    <>
                        <path className="presence-avatar__eye" d="M19 28 Q23 31 27 28" />
                        <path className="presence-avatar__eye" d="M37 28 Q41 31 45 28" />
                    </>
                ) : (
                    <>
                        <circle className="presence-avatar__eye" cx="23" cy="28" r="2.8" />
                        <circle className="presence-avatar__eye" cx="41" cy="28" r="2.8" />
                    </>
                )}
                <path className="presence-avatar__mouth" d={mouthPath} />
                <circle className="presence-avatar__orbit" cx="32" cy="5" r="2.4" />
            </svg>
        </span>
    );
};

export default PresenceAvatarRenderer;
