import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import ComponentInfoPage from './ComponentInfoPage';
import { listComponentPassports } from '../../component-registry/selectors';

const renderPage = (componentId: string) =>
    render(<MemoryRouter><ComponentInfoPage componentId={componentId} /></MemoryRouter>);

describe('ComponentInfoPage', () => {
    it('renders the passport identity, purpose, independent statuses, and documents', () => {
        renderPage('knowledge-gap-discovery');

        expect(screen.getByRole('heading', { name: 'Knowledge Gap Discovery (KGD)' })).toBeTruthy();
        expect(screen.getByText('Назначение компонента')).toBeTruthy();
        expect(screen.getByText('Документация')).toBeTruthy();
        expect(screen.getByText('Аудит репозитория')).toBeTruthy();
        expect(screen.getByText('Реализация')).toBeTruthy();
        expect(screen.getByText('Пункт меню')).toBeTruthy();
        expect(screen.getByText('KGD_EK_ARCHITECTURE.md')).toBeTruthy();
    });

    it('groups source materials into research, audit, preparation, planning and testing sections', () => {
        render(<ComponentInfoPage componentId="knowledge-gap-discovery" />);

        expect(screen.getByRole('heading', { name: 'Материалы компонента' })).toBeTruthy();
        expect(screen.getByRole('heading', { name: 'Аудит репозитория' })).toBeTruthy();
        expect(screen.getByRole('heading', { name: 'Подготовка и архитектура' })).toBeTruthy();
        expect(screen.getByRole('heading', { name: 'План реализации' })).toBeTruthy();
        expect(screen.getByRole('heading', { name: 'Тестирование' })).toBeTruthy();
        expect(screen.getByRole('link', { name: 'KGD_EK_ARCHITECTURE.md' })).toBeTruthy();
    });


    it('shows the full planned material structure even when a component has missing documents', () => {
        renderPage('stochastic-exclusion-search');

        for (const heading of [
            'Исследование',
            'Аудит репозитория',
            'Подготовка и архитектура',
            'Техническое задание',
            'План реализации',
            'Тестирование',
            'Открытые вопросы',
        ]) {
            expect(screen.getByRole('heading', { name: heading })).toBeTruthy();
        }
        expect(screen.getAllByText('Материалы этого раздела пока не зарегистрированы.').length).toBeGreaterThan(0);
    });

    it('shows a safe not-found state for an unknown component ID', () => {
        renderPage('unknown-component');

        expect(screen.getByRole('heading', { name: 'Паспорт компонента не найден' })).toBeTruthy();
        expect(screen.getByText(/unknown-component/)).toBeTruthy();
    });
});


  it('opens a distinct passport workspace for every registered component', () => {
    for (const passport of listComponentPassports()) {
      const { container, unmount } = renderPage(passport.id);
      const page = container.querySelector('[data-testid="component-info-page"]');

      expect(page?.getAttribute('data-component-id')).toBe(passport.id);
      expect(screen.getByRole('heading', { name: passport.name })).toBeTruthy();
      unmount();
    }
  });
