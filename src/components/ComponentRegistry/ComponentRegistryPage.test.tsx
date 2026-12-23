import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import ComponentRegistryPage from './ComponentRegistryPage';
import { listComponentPassports } from '../../component-registry/selectors';

describe('ComponentRegistryPage', () => {
    it('lists each registered passport once and links to its detail page', () => {
        render(
            <MemoryRouter>
                <ComponentRegistryPage />
            </MemoryRouter>,
        );

        const passports = listComponentPassports();
        expect(screen.getByTestId('component-registry-page')).toBeTruthy();

        for (const passport of passports) {
            const link = screen.getByRole('link', { name: new RegExp(passport.name) });
            expect(link.getAttribute('href')).toBe(`/components/${passport.id}`);
        }

        expect(screen.getAllByRole('link')).toHaveLength(passports.length);
    });
});
