import { describe, it, expect, vi } from 'vitest';
import { RagService } from './rag-service';
import type { IEventBus } from '../../types/interfaces';
import type { ILLMClientService } from '../../contracts/provider-adapter';
import type { IKnowledgeService } from '../../contracts/parity';

describe('RAG refinement verdict', () => {
    it('does not treat insufficient as sufficient', async () => {
        const chat = vi.fn()
            .mockResolvedValueOnce({ content: 'query' })
            .mockResolvedValueOnce({ content: 'draft' })
            .mockResolvedValueOnce({ content: 'INSUFFICIENT: missing context' })
            .mockResolvedValueOnce({ content: 'refined' });
        const retrieve = vi.fn().mockResolvedValue([{ title: 'Source', chunk: 'passage' }]);
        const service = new RagService({ emit: vi.fn() } as unknown as IEventBus,
            { retrieve } as unknown as IKnowledgeService, { chat } as unknown as ILLMClientService);
        const result = await service.answer('question', 1);
        expect(result.answer).toBe('refined');
        expect(retrieve).toHaveBeenCalledTimes(2);
        expect(result.rounds).toBe(1);
    });
    it('stops on an explicit sufficient verdict', async () => {
        const chat = vi.fn()
            .mockResolvedValueOnce({ content: 'query' })
            .mockResolvedValueOnce({ content: 'draft' })
            .mockResolvedValueOnce({ content: 'SUFFICIENT' });
        const retrieve = vi.fn().mockResolvedValue([{ title: 'Source', chunk: 'passage' }]);
        const service = new RagService({ emit: vi.fn() } as unknown as IEventBus,
            { retrieve } as unknown as IKnowledgeService, { chat } as unknown as ILLMClientService);
        expect((await service.answer('question', 1)).answer).toBe('draft');
        expect(retrieve).toHaveBeenCalledTimes(1);
    });
    it('does not infer a positive verdict when no critic is configured', async () => {
        const retrieve = vi.fn().mockResolvedValue([{ title: 'Source', chunk: 'passage' }]);
        const emit = vi.fn();
        const service = new RagService({ emit } as unknown as IEventBus,
            { retrieve } as unknown as IKnowledgeService);
        const result = await service.answer('question', 1);
        expect(result.answer).toContain('Source');
        expect(result.rounds).toBe(0);
        expect(emit).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ criticEvaluated: false }));
        expect(retrieve).toHaveBeenCalledTimes(1);
    });
});
