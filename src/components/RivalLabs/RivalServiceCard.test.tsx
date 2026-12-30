import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import RivalServiceCard from './RivalServiceCard';

vi.mock('../../i18n/useTranslation', () => ({
    useTranslation: () => ({ t: (key: string) => key }),
}));

describe('RivalServiceCard approval gate', () => {
    it('previews a high-impact action and waits for explicit confirmation', async () => {
        const run = vi.fn().mockResolvedValue({ delivered: 3 });
        const preview = vi.fn().mockResolvedValue({
            id: 'campaign-1', name: 'Launch', message: 'Hello', audienceCount: 8, recipientLimit: 8,
        });
        const def = {
            key: 'campaign', title: 'Campaign', svc: {}, method: 'broadcast', args: 'a' as const,
            map: (a: string) => [a], requiresApproval: true, preview,
            run: async (a: string) => run(a),
        };
        render(<RivalServiceCard def={def} />);
        fireEvent.change(screen.getByPlaceholderText('rivalLabs.inputA'), { target: { value: 'campaign-1' } });
        fireEvent.click(screen.getByRole('button', { name: 'rivalLabs.run' }));
        await waitFor(() => expect(preview).toHaveBeenCalledWith('campaign-1', '', {}));
        expect(run).not.toHaveBeenCalled();
        expect(screen.getByText(/audienceCount/)).toBeDefined();
        fireEvent.click(screen.getByRole('button', { name: 'Confirm and run' }));
        await waitFor(() => expect(run).toHaveBeenCalledWith('campaign-1'));
        expect(await screen.findByText(/delivered/)).toBeDefined();
    });

    it('allows cancellation without executing the action', async () => {
        const run = vi.fn().mockResolvedValue('sent');
        const def = {
            key: 'external', title: 'External action', svc: {}, method: 'send', args: 'a' as const,
            map: (a: string) => [a], requiresApproval: true, run: async (a: string) => run(a),
        };
        render(<RivalServiceCard def={def} />);
        fireEvent.change(screen.getByPlaceholderText('rivalLabs.inputA'), { target: { value: 'target-1' } });
        fireEvent.click(screen.getByRole('button', { name: 'rivalLabs.run' }));
        expect(await screen.findByText(/target-1/)).toBeDefined();
        fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
        expect(run).not.toHaveBeenCalled();
        expect(screen.queryByRole('button', { name: 'Confirm and run' })).toBeNull();
    });
});
