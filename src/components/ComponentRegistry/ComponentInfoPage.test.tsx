import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import ComponentInfoPage from './ComponentInfoPage';

describe('ComponentInfoPage', () => {
    it('renders the passport identity, purpose, independent statuses, and documents', () => {
        render(<ComponentInfoPage componentId="knowledge-gap-discovery" />);

        expect(screen.getByRole('heading', { name: 'Knowledge Gap Discovery (KGD)' })).toBeTruthy();
        expect(screen.getByText('Component purpose')).toBeTruthy();
        expect(screen.getByText('Documentation')).toBeTruthy();
        expect(screen.getByText('Repository audit')).toBeTruthy();
        expect(screen.getByText('Implementation')).toBeTruthy();
        expect(screen.getByText('Menu')).toBeTruthy();
        expect(screen.getByText('KGD_EK_ARCHITECTURE.md')).toBeTruthy();
    });

    it('shows a safe not-found state for an unknown component ID', () => {
        render(<ComponentInfoPage componentId="unknown-component" />);

        expect(screen.getByRole('heading', { name: 'Component passport not found' })).toBeTruthy();
        expect(screen.getByText(/unknown-component/)).toBeTruthy();
    });
});
