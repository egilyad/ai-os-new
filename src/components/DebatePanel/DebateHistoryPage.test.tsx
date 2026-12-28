import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import DebateHistoryPage from './DebateHistoryPage';

const { mockGetDebateHistory } = vi.hoisted(() => ({
    mockGetDebateHistory: vi.fn(),
}));

vi.mock('../../kernel/instances', () => {
    const makeLogger = () => ({ error: vi.fn(), info: vi.fn(), warn: vi.fn(), debug: vi.fn() });
    return {
        rootLogger: { ...makeLogger(), child: vi.fn(() => makeLogger()) },
        eventBus: {
            emit: vi.fn(),
            on: vi.fn(() => vi.fn()),
            onSafe: vi.fn(() => vi.fn()),
            off: vi.fn(),
        },
        sessionManager: {
            getDebateHistory: mockGetDebateHistory,
            getTerminalHistory: async () => [],
        },
    };
});

vi.mock('./DebateHistoryPanel', () => ({
    default: ({ history }: { history: Array<{ id: string; topic: string }> }) => (
        <div>{history.map((session) => <span key={session.id}>{session.topic}</span>)}</div>
    ),
}));

vi.mock('../../i18n/useTranslation', () => ({
    useTranslation: () => ({ t: (k: string) => k, lang: 'en' }),
}));

afterEach(() => {
    cleanup();
    mockGetDebateHistory.mockReset();
});

describe('DebateHistoryPage', () => {
    it('says History, not a generic title', () => {
        mockGetDebateHistory.mockReturnValue([]);
        render(
            <MemoryRouter>
                <DebateHistoryPage />
            </MemoryRouter>,
        );
        expect(screen.getAllByText('debate.history_title').length).toBeGreaterThanOrEqual(1);
        expect(screen.queryByText('debate_runtime.title')).toBeNull();
    });

    it('re-reads history after subscribing when the initial load event may already have fired', () => {
        mockGetDebateHistory
            .mockReturnValueOnce([])
            .mockReturnValue([{ id: 'restored-session', topic: 'restored debate topic' }]);

        render(
            <MemoryRouter>
                <DebateHistoryPage />
            </MemoryRouter>,
        );

        expect(screen.getByText('restored debate topic')).toBeTruthy();
    });
});
