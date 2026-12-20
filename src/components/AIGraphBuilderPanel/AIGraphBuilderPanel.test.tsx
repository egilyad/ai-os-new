import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const { state } = vi.hoisted(() => ({ state: { graphs: [] as any[] } }));

vi.mock('../../kernel/instances/services-extras', () => ({
    graphBuilderService: {
        list: vi.fn(async () => state.graphs),
        get: vi.fn(async (id: string) => state.graphs.find((item) => item.id === id)),
        autoExpand: vi.fn(async (id: string, options: any) => {
            options?.onStep?.({ step: 1, nodeId: 'root', nodeTitle: 'New knowledge graph', added: 2, rationale: 'test' });
            return { graphId: id, stepsCompleted: 1, nodesAdded: 2, stopped: false };
        }),
        create: vi.fn(async (input: any) => {
            const timestamp = Date.now();
            const graph = {
                ...input,
                id: 'graph-test',
                version: 1,
                createdAt: timestamp,
                updatedAt: timestamp,
            };
            state.graphs.push(graph);
            return graph;
        }),
        generateFromPrompt: vi.fn(),
        update: vi.fn(async (id: string, changes: any) => {
            const index = state.graphs.findIndex((item) => item.id === id);
            if (index < 0) return undefined;
            state.graphs[index] = {
                ...state.graphs[index],
                ...changes,
                version: state.graphs[index].version + 1,
                updatedAt: Date.now(),
            };
            return state.graphs[index];
        }),
        delete: vi.fn(async (id: string) => {
            const before = state.graphs.length;
            state.graphs = state.graphs.filter((item) => item.id !== id);
            return state.graphs.length < before;
        }),
    },
}));

import AIGraphBuilderPanel from './AIGraphBuilderPanel';

describe('AIGraphBuilderPanel', () => {
    beforeEach(() => {
        state.graphs = [];
        vi.clearAllMocks();
    });

    afterEach(() => cleanup());

    it('creates a local graph and renders its outline', async () => {
        render(<AIGraphBuilderPanel />);

        await waitFor(() => expect(screen.getByText(/No graphs yet/)).toBeTruthy());
        fireEvent.click(screen.getByRole('button', { name: /New graph/ }));

        await waitFor(() => expect(screen.getAllByText('New knowledge graph').length).toBeGreaterThan(0));
        expect(screen.getByRole('tree', { name: 'Knowledge graph outline' })).toBeTruthy();
        expect(screen.getByLabelText('Knowledge graph canvas')).toBeTruthy();
    });

    it('adds a child node and saves edits to the selected node', async () => {
        render(<AIGraphBuilderPanel />);
        fireEvent.click(await screen.findByRole('button', { name: /New graph/ }));

        const addChild = await screen.findByRole('button', { name: 'Add child to New knowledge graph' });
        fireEvent.click(addChild);
        await waitFor(() => expect(screen.getAllByText('New topic').length).toBeGreaterThan(0));

        fireEvent.change(screen.getByRole('textbox', { name: 'Node title' }), {
            target: { value: 'Research branch' },
        });
        fireEvent.change(screen.getByRole('textbox', { name: 'Node notes' }), {
            target: { value: 'A note about this branch.' },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Save node' }));

        await waitFor(() => expect(state.graphs[0].nodes[Object.keys(state.graphs[0].nodes)[1]].title).toBe('Research branch'));
        expect(state.graphs[0].nodes[Object.keys(state.graphs[0].nodes)[1]].content).toBe('A note about this branch.');
    });
    it('starts bounded auto-expand and displays step progress', async () => {
        render(<AIGraphBuilderPanel />);
        fireEvent.click(await screen.findByRole('button', { name: /New graph/ }));
        fireEvent.click(await screen.findByRole('button', { name: /Auto-Expand/ }));
        await waitFor(() => expect(screen.getByRole('status').textContent).toContain('Finished · 2 topic(s) added'));
    });

});
