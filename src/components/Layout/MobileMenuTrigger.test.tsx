import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { MOBILE_NAVIGATION_DRAWER_ID, MobileMenuTrigger } from './MobileMenuTrigger';

describe('MobileMenuTrigger', () => {
    it('exposes a 44px touch target and an explicit relationship to the drawer', () => {
        render(<MobileMenuTrigger label="Open menu" expanded={false} onClick={() => undefined} />);
        const trigger = screen.getByRole('button', { name: 'Open menu' });

        expect(trigger).toHaveStyle({ width: '44px', minWidth: '44px', minHeight: '44px' });
        expect(trigger).toHaveAttribute('aria-expanded', 'false');
        expect(trigger).toHaveAttribute('aria-controls', MOBILE_NAVIGATION_DRAWER_ID);
    });

    it('forwards activation to the menu state owner', () => {
        const onClick = vi.fn();
        render(<MobileMenuTrigger label="Open menu" expanded onClick={onClick} />);
        fireEvent.click(screen.getByRole('button', { name: 'Open menu' }));

        expect(onClick).toHaveBeenCalledTimes(1);
        expect(screen.getByRole('button', { name: 'Open menu' })).toHaveAttribute('aria-expanded', 'true');
    });
});
