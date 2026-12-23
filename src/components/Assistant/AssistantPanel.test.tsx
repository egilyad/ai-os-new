import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const { handlers, ask, confirmNav, browserHealth, presenceSnapshots } = vi.hoisted(() => ({
    handlers: new Map<string, (payload: unknown) => void>(),
    ask: vi.fn(),
    confirmNav: vi.fn(),
    browserHealth: vi.fn(async () => ({ ok: true, via: 'sidecar', detail: 'ready' })),
    presenceSnapshots: [] as Array<{ agentId: string; state: string }>,
}));

vi.mock('../../kernel/instances/services-extras', () => ({ browserUseService: { health: () => browserHealth() } }));

vi.mock('../../kernel/instances/services-core', () => ({
    projectAssistantService: {
        ask: (...args: unknown[]) => ask(...args),
        describeSelf: () => ({
            id: 'assistant',
            name: 'Project Assistant',
            status: 'ready',
            mode: 'guarded',
            preset: 'guarded',
            denials: 0,
        }),
    },
    assistantNavigationService: { confirm: (...args: unknown[]) => confirmNav(...args) },
    projectKnowledgeService: { setCorpusProvider: vi.fn() },
    assistantActionRegistry: { attachUiActions: vi.fn() },
    capabilityTrustService: { list: () => [] },
    presenceStore: {
        subscribe: () => () => {},
        getSnapshot: () => presenceSnapshots,
    },
    keyService: { getKeys: () => [], checkHealth: async () => ({ id: 'k', status: 'ok' }) },
    mcpService: { getServers: () => [] },
    skillService: { getSkills: () => [] },
}));

vi.mock('../../kernel/instances', () => ({
    getDexieDb: () => ({ tables: [], apiKeys: { toArray: async () => [] } }),
    rootLogger: {
        child: () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() }),
    },
    eventBus: {
        on: (name: string, handler: (payload: unknown) => void) => {
            handlers.set(name, handler);
            return () => handlers.delete(name);
        },
    },
    EVENTS: {
        ASSISTANT_NAVIGATION: 'assistant:navigation',
        ASSISTANT_CHUNK: 'assistant:chunk',
        ASSISTANT_TOOL_CALL: 'assistant:tool:call',
        ASSISTANT_DONE: 'assistant:done',
    },
}));

import AssistantPanel from './AssistantPanel';
import { useAssistantStore } from '../../stores/assistant-store';

function renderPanel() {
    return render(
        <MemoryRouter>
            <AssistantPanel />
        </MemoryRouter>,
    );
}

describe('AssistantPanel', () => {
    beforeEach(() => {
        ask.mockReset();
        ask.mockResolvedValue({ content: 'Панель памяти — /memory.', toolCalls: [], rounds: 1 });
        confirmNav.mockClear();
        browserHealth.mockReset();
        browserHealth.mockResolvedValue({ ok: true, via: 'sidecar', detail: 'ready' });
        localStorage.removeItem('browserUse.sidecarUrl');
        localStorage.removeItem('assistant.faceStyle');
        useAssistantStore.setState({ messages: [], busy: false, error: null });
    });

    afterEach(() => cleanup());

    it('renders the assistant surface with suggestions', () => {
        renderPanel();
        expect(screen.getByText('Помощник проекта')).toBeDefined();
        expect(screen.getByRole('button', { name: /Где находится панель памяти/ })).toBeDefined();
    });

    it('persists and restores each assistant character', () => {
        const { unmount } = renderPanel();
        const select = screen.getByLabelText('Лицо ассистента');
        expect((select as HTMLSelectElement).value).toBe('classic');
        for (const style of ['robot', 'orb', 'muse', 'anthropic', 'classic']) {
            fireEvent.change(select, { target: { value: style } });
            expect(localStorage.getItem('assistant.faceStyle')).toBe(style);
        }
        fireEvent.change(select, { target: { value: 'muse' } });
        unmount();
        const { container } = renderPanel();
        expect((screen.getByLabelText('Лицо ассистента') as HTMLSelectElement).value).toBe('muse');
        expect(container.querySelector('.presence-avatar--muse')).not.toBeNull();
    });

    it('shows the assistant as an agent node of the topology', () => {
        const { container } = renderPanel();
        const badge = container.querySelector('.assistant-self');
        expect(badge?.textContent).toContain('assistant');
        expect(badge?.textContent).toContain('ready');
        expect(badge?.textContent).toContain('guarded');
    });

    it('sends a question and shows the answer', async () => {
        renderPanel();
        const input = screen.getByLabelText('Вопрос помощнику');
        fireEvent.change(input, { target: { value: 'где память?' } });
        fireEvent.click(screen.getByLabelText('Отправить'));

        await waitFor(() => {
            expect(screen.getByText('Панель памяти — /memory.')).toBeDefined();
        });
        expect(ask).toHaveBeenCalledWith(
            expect.objectContaining({ text: 'где память?', keyId: undefined }),
        );
        expect(ask.mock.calls[0][0].signal).toBeInstanceOf(AbortSignal);
        expect(screen.getByText('где память?')).toBeDefined();
    });

    it('shows an error face when the last turn failed', () => {
        useAssistantStore.setState({ messages: [], busy: false, error: 'Нет ключа' });
        const { container } = renderPanel();
        expect(container.querySelector('.presence-avatar--diagnosing')).not.toBeNull();
        expect(screen.getByText(/Не получилось — причина ниже/)).toBeDefined();
    });

    it('confirms a navigation request coming from the kernel', () => {
        renderPanel();
        const nav = handlers.get('assistant:navigation');
        expect(nav).toBeDefined();
        act(() => {
            nav?.({ id: 'nav-1', route: '/memory' });
        });
        expect(confirmNav).toHaveBeenCalledWith('nav-1');
    });
    it('exposes Browser Use controls and checks the configured sidecar connection', async () => {
        renderPanel();
        const browserToggle = screen.getByRole('button', { name: 'Browser Use' });
        expect(browserToggle.textContent).toContain('Browser Use');
        fireEvent.click(browserToggle);
        expect(screen.getByRole('region', { name: 'Управление Browser Use' })).toBeDefined();
        fireEvent.click(screen.getByRole('button', { name: 'Сохранить и проверить' }));
        await waitFor(() => expect(screen.getByText(/Подключён · sidecar/)).toBeDefined());
        expect(localStorage.getItem('browserUse.sidecarUrl')).toBe('http://localhost:3100/execute');
        expect(browserHealth).toHaveBeenCalledTimes(1);
        expect(screen.getByRole('button', { name: 'Прочитать текущую страницу' })).not.toBeDisabled();
    });

});
