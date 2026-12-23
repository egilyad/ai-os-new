import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./logger-service', () => ({
    rootLogger: {
        child: () => ({
            info: vi.fn(),
            warn: vi.fn(),
            error: vi.fn(),
            debug: vi.fn(),
        }),
    },
}));

import { GeminiLiveService } from './gemini-live-service';

describe('GeminiLiveService', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('sends prior user and model turns with the next utterance', async () => {
        const requests: Array<Array<{ role: string; content: string }>> = [];
        const streamContent = vi.fn().mockImplementation(async (messages, onChunk) => {
            requests.push(messages);
            const answer = requests.length === 1 ? 'First answer' : 'Second answer';
            onChunk(answer);
            return { content: answer, latency: 1, tokens: { prompt: 1, completion: 1, total: 2 } };
        });
        const service = new GeminiLiveService({ streamContent } as never);

        await service.sendText('First question');
        await service.sendText('Follow-up question');

        expect(requests[0]).toEqual([
            { role: 'user', content: 'First question' },
        ]);
        expect(requests[1]).toEqual([
            { role: 'user', content: 'First question' },
            { role: 'assistant', content: 'First answer' },
            { role: 'user', content: 'Follow-up question' },
        ]);
        expect(service.getSession().messages.map(({ role, text }) => [role, text])).toEqual([
            ['user', 'First question'],
            ['model', 'First answer'],
            ['user', 'Follow-up question'],
            ['model', 'Second answer'],
        ]);
    });

    it('does not turn an intentionally superseded request into a session error', async () => {
        let firstSignal: AbortSignal | undefined;
        const streamContent = vi.fn().mockImplementation((messages, onChunk, _model, _options, signal) => {
            if (messages[messages.length - 1]?.content === 'Slow question') {
                firstSignal = signal;
                return new Promise((_resolve, reject) => {
                    signal.addEventListener('abort', () => reject(signal.reason), { once: true });
                });
            }
            onChunk('Fresh answer');
            return Promise.resolve({
                content: 'Fresh answer',
                latency: 1,
                tokens: { prompt: 1, completion: 1, total: 2 },
            });
        });
        const service = new GeminiLiveService({ streamContent } as never);

        const slowRequest = service.sendText('Slow question');
        await service.sendText('New question');
        await slowRequest;

        expect(firstSignal?.aborted).toBe(true);
        expect(service.getSession().status).toBe('listening');
        expect(service.getSession().error).toBeUndefined();
        expect(service.getSession().messages.at(-1)).toEqual(
            expect.objectContaining({ role: 'model', text: 'Fresh answer' }),
        );
    });

    it('aborts an in-flight generation when the session is stopped', async () => {
        let requestSignal: AbortSignal | undefined;
        const streamContent = vi.fn().mockImplementation((_messages, _onChunk, _model, _options, signal) => {
            requestSignal = signal;
            return new Promise((_resolve, reject) => {
                signal.addEventListener('abort', () => reject(signal.reason), { once: true });
            });
        });
        const service = new GeminiLiveService({ streamContent } as never);

        const request = service.sendText('Cancel this request');
        service.stop();
        await request;

        expect(requestSignal?.aborted).toBe(true);
        expect(service.getSession().status).toBe('idle');
        expect(service.getSession().error).toBeUndefined();
    });
});
