import { describe, expect, it, vi } from 'vitest';
import { TopicSourceContentExtractor, matchTopicSourceQuote } from './topic-research-source-content';
const input = { sourceRefId: 's1', uri: 'https://example.org/a', at: '2026-12-21T00:00:00Z' };
describe('source content extraction', () => {
  it('bounds text and matches exact quotes with offsets', async () => {
    const read = vi.fn().mockResolvedValue({ uri: input.uri, text: 'Hello world, more' });
    const result = await new TopicSourceContentExtractor({ read }, 11).extract(input);
    expect(result.status).toBe('read');
    expect(result.document?.text).toBe('Hello world');
    expect(result.document?.truncated).toBe(true);
    expect(matchTopicSourceQuote(result.document!, 'world')).toEqual({
      sourceRefId: 's1', quote: 'world', start: 6, end: 11, status: 'exact_match',
    });
    expect(matchTopicSourceQuote(result.document!, 'World')).toBeNull();
    expect(matchTopicSourceQuote(result.document!, ' ')).toBeNull();
  });
  it('rejects unsafe schemes, credentials, changed identity and failed reads', async () => {
    const read = vi.fn().mockResolvedValue({ uri: 'https://other.org/', text: 'text' });
    const extractor = new TopicSourceContentExtractor({ read });
    expect((await extractor.extract({ ...input, uri: 'http://example.org/' })).status).toBe('unavailable');
    expect((await extractor.extract({ ...input, uri: 'https://user@example.org/' })).status).toBe('unavailable');
    expect(read).not.toHaveBeenCalled();
    expect((await extractor.extract(input)).status).toBe('unavailable');
    read.mockRejectedValue(new Error('offline'));
    expect((await extractor.extract(input)).error).toBe('offline');
  });
  it('honors cancellation and rejects invalid limits', async () => {
    const read = vi.fn();
    const controller = new AbortController(); controller.abort();
    expect((await new TopicSourceContentExtractor({ read }).extract({ ...input, signal: controller.signal })).status).toBe('unavailable');
    expect(read).not.toHaveBeenCalled();
    expect(() => new TopicSourceContentExtractor({ read }, 0)).toThrow();
  });
});
