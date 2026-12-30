import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import RivalServiceCard from './RivalServiceCard';
import { RivalInputValidationError } from './rivalInputValidationError';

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



    it('previews the exact mapped method arguments before execution', async () => {
        const run = vi.fn().mockResolvedValue('done');
        const def = {
            key: 'mapped', title: 'Mapped action', svc: {}, method: 'apply',
            args: 'none' as const, map: () => [], fields: [{ key: 'count', label: 'Count' }],
            mapFields: (values: Record<string, string>) => [Number(values.count)],
            requiresConfirmation: true, run: async () => run(),
        };
        render(<RivalServiceCard def={def} />);
        fireEvent.change(screen.getByLabelText('Count'), { target: { value: '7' } });
        fireEvent.click(screen.getByRole('button', { name: 'rivalLabs.run' }));
        expect(await screen.findByText(/"method": "apply"/)).toBeDefined();
        expect(screen.getByText(/"arguments": \[/)).toBeDefined();
        expect(screen.getByText(/7/)).toBeDefined();
        expect(run).not.toHaveBeenCalled();
    });

    it('rejects invalid mapped arguments before producing an approval preview', async () => {
        const preview = vi.fn().mockResolvedValue({ target: 'should-not-be-shown' });
        const run = vi.fn();
        const def = {
            key: 'mapped', title: 'Mapped action', svc: {}, method: 'apply',
            args: 'none' as const, map: () => [], fields: [{ key: 'payload', label: 'Payload' }],
            mapFields: () => { throw new RivalInputValidationError('Invalid structured payload'); },
            requiresConfirmation: true, preview, run: async () => run(),
        };
        render(<RivalServiceCard def={def} />);
        fireEvent.click(screen.getByRole('button', { name: 'rivalLabs.run' }));
        expect(await screen.findByText('Invalid structured payload')).toBeDefined();
        expect(preview).not.toHaveBeenCalled();
        expect(run).not.toHaveBeenCalled();
        expect(screen.queryByRole('button', { name: 'Confirm action' })).toBeNull();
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

    it('shows a capability note for simulated and fallback behavior', () => {
        const def = {
            key: 'demo', title: 'Demo adapter', svc: {}, method: 'run', args: 'none' as const,
            map: () => [], behaviorNote: 'This adapter stores local demo state only.',
        };
        render(<RivalServiceCard def={def} />);
        expect(screen.getByText('Capability note: This adapter stores local demo state only.')).toBeDefined();
    });

    it('shows a setup precondition before the action controls', () => {
        const def = {
            key: 'setup', title: 'Stateful action', svc: {}, method: 'run', args: 'none' as const,
            map: () => [], precondition: 'Create the resource before running this action.',
        };
        render(<RivalServiceCard def={def} />);
        expect(screen.getByText('Before running: Create the resource before running this action.')).toBeDefined();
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
