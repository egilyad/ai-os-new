import { describe, expect, it } from 'vitest';
import { COMPONENT_REGISTRY } from '../component-registry/registry';
import { NAV_SECTIONS } from '../route-registry';
import { PANEL_COMPONENTS } from '../route-imports';

const navigationItems = NAV_SECTIONS.flatMap((section) => section.items);

describe('component passport navigation integrity', () => {
    it('gives every visible passport exactly one matching navigation route', () => {
        const visiblePassports = Object.values(COMPONENT_REGISTRY).filter(
            (passport) => passport.statuses.menu === 'visible',
        );

        for (const passport of visiblePassports) {
            const matchingRoutes = navigationItems.filter(
                (item) => item.componentId === passport.id,
            );

            expect(matchingRoutes, passport.id).toHaveLength(1);
            if (passport.implementation.routeId) {
                expect(matchingRoutes[0].id, passport.id).toBe(passport.implementation.routeId);
            }
        }
    });

    it('maps every visible passport panel ID to a registered panel component', () => {
        const visiblePassports = Object.values(COMPONENT_REGISTRY).filter(
            (passport) => passport.statuses.menu === 'visible',
        );

        for (const passport of visiblePassports) {
            const panelId = passport.implementation.panelId;
            expect(panelId, passport.id).toBeTruthy();
            expect(PANEL_COMPONENTS[panelId!], passport.id).toBeDefined();
        }
    });

    it('does not expose hidden or planned passports as component navigation entries', () => {
        const unavailablePassports = Object.values(COMPONENT_REGISTRY).filter(
            (passport) => passport.statuses.menu !== 'visible',
        );

        for (const passport of unavailablePassports) {
            expect(
                navigationItems.filter((item) => item.componentId === passport.id),
                passport.id,
            ).toHaveLength(0);
        }
    });
});
