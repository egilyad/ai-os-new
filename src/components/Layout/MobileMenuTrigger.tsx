import React from 'react';
import { Menu } from 'lucide-react';

export const MOBILE_NAVIGATION_DRAWER_ID = 'mobile-navigation-drawer';

interface MobileMenuTriggerProps {
    label: string;
    expanded: boolean;
    onClick: () => void;
}

export const MobileMenuTrigger: React.FC<MobileMenuTriggerProps> = ({
    label,
    expanded,
    onClick,
}) => (
    <button
        type="button"
        onClick={onClick}
        aria-label={label}
        aria-expanded={expanded}
        aria-controls={MOBILE_NAVIGATION_DRAWER_ID}
        data-sidebar-trigger
        style={{
            width: 44,
            minWidth: 44,
            minHeight: 44,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: 'none',
            border: 'none',
            color: 'var(--text-muted)',
            cursor: 'pointer',
            padding: 0,
            marginRight: '0.5rem',
            touchAction: 'manipulation',
        }}
    >
        <Menu size={20} />
    </button>
);
