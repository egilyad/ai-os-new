import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import RivalServiceCard from './RivalServiceCard';
import { RivalInputValidationError } from './rivalLabsConfig';

vi.mock('../../i18n/useTranslation', () => ({
    useTranslation: () => ({ t: (key: string) => key }),
}));

describe('RivalServiceCard confirmation preview', () => {
    it('shows the actual campaign preview and waits for explicit confirmation', async () => {
        const run = vi.fn().mockResolvedValue({ delivered: 2 });
        const preview = vi.fn().mockResolvedValue({
            id: 'campaign-1', name: 'Launch', message: 'Hello', audienceCount: 8, recipientLimit: 8,
        });
        const def = {
            key: 'campaign', title: 'Campaign', svc: {}, method: 'broadcast', args: 'a' as const,
            map: (a: string) => [a], requiresConfirmation: true, preview,
            run: async (a: string) => run(a),
        };
        render(<RivalServiceCard def={def} />);
        fireEvent.change(screen.getByPlaceholderText('rivalLabs.inputA'), { target: { value: 'campaign-1' } });
        fireEvent.click(screen.getByRole('button', { name: 'rivalLabs.run' }));
        await waitFor(() => expect(preview).toHaveBeenCalledWith('campaign-1', '', {}));
        expect(run).not.toHaveBeenCalled();
        expect(screen.getByText(/audienceCount/)).toBeDefined();
        fireEvent.click(screen.getByRole('button', { name: 'Confirm action' }));
        await waitFor(() => expect(run).toHaveBeenCalledWith('campaign-1'));
    });


    it('locks inputs while preview is loading and invalidates approval after edits', async () => {
        const run = vi.fn().mockResolvedValue('sent');
        let resolvePreview!: (value: unknown) => void;
        const preview = vi.fn(() => new Promise<unknown>(resolve => { resolvePreview = resolve; }));
        const def = {
            key: 'external', title: 'External action', svc: {}, method: 'send', args: 'a' as const,
            map: (a: string) => [a], requiresConfirmation: true, preview,
            run: async (a: string) => run(a),
        };
        render(<RivalServiceCard def={def} />);
        const input = screen.getByPlaceholderText('rivalLabs.inputA') as HTMLInputElement;
        fireEvent.change(input, { target: { value: 'target-1' } });
        fireEvent.click(screen.getByRole('button', { name: 'rivalLabs.run' }));
        await waitFor(() => expect(preview).toHaveBeenCalled());
        expect(input.disabled).toBe(true);
        resolvePreview({ target: 'target-1' });
        expect(await screen.findByText(/target-1/)).toBeDefined();
        expect(input.disabled).toBe(false);
        fireEvent.change(input, { target: { value: 'target-2' } });
        expect(screen.queryByRole('button', { name: 'Confirm action' })).toBeNull();
        expect(run).not.toHaveBeenCalled();
    });


    it('renders typed input validation errors instead of a generic failure', async () => {
        const def = {
            key: 'typed', title: 'Typed action', svc: {}, method: 'run', args: 'none' as const,
            map: () => [], fields: [{ key: 'payload', label: 'Payload' }],
            mapFields: () => { throw new RivalInputValidationError('Scenario needs a non-empty modules array'); },
        };
        render(<RivalServiceCard def={def} />);
        fireEvent.click(screen.getByRole('button', { name: 'rivalLabs.run' }));
        expect(await screen.findByText('Scenario needs a non-empty modules array')).toBeDefined();
        expect(screen.queryByText('rivalLabs.error.generic')).toBeNull();
    });

    it('cancels a pending action without executing it', async () => {
        const run = vi.fn().mockResolvedValue('sent');
        const def = {
            key: 'external', title: 'External action', svc: {}, method: 'send', args: 'a' as const,
            map: (a: string) => [a], requiresConfirmation: true, run: async (a: string) => run(a),
        };
        render(<RivalServiceCard def={def} />);
        fireEvent.change(screen.getByPlaceholderText('rivalLabs.inputA'), { target: { value: 'target-1' } });
        fireEvent.click(screen.getByRole('button', { name: 'rivalLabs.run' }));
        expect(await screen.findByText(/target-1/)).toBeDefined();
        fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
        expect(run).not.toHaveBeenCalled();
        expect(screen.queryByRole('button', { name: 'Confirm action' })).toBeNull();
    });
});
