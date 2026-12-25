import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import StrategySelector from './StrategySelector';
import type { DebateSessionStrategy } from '../../kernel/contracts/debate-types';

describe('StrategySelector light theme', () => {
    it('uses semantic light-theme tokens for the dropdown and helper link', () => {
        render(
            <StrategySelector
                value={'round_robin' as DebateSessionStrategy}
                onChange={vi.fn()}
                t={(key) => key}
            />,
        );

        const select = screen.getByRole('combobox');
        expect((select as HTMLSelectElement).style.background).toBe(
            'var(--bg-elevated, var(--surface))',
        );
        expect((select as HTMLSelectElement).style.color).toBe('var(--text-main)');
        expect((select as HTMLSelectElement).style.border).toBe('1px solid var(--border)');
        expect(screen.getByText('📖 Шпаргалка стратегий →').getAttribute('style')).toContain(
            'var(--text-secondary)',
        );
        expect(screen.getAllByRole('option')).toHaveLength(7);
    });

    it('emits the selected strategy', () => {
        const onChange = vi.fn();
        render(
            <StrategySelector
                value={'round_robin' as DebateSessionStrategy}
                onChange={onChange}
                t={(key) => key}
            />,
        );

        fireEvent.change(screen.getByRole('combobox'), {
            target: { value: 'socratic' },
        });

        expect(onChange).toHaveBeenCalledWith('socratic');
    });
});
