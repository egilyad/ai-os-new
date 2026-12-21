/** Source content is untrusted data. Exact quotation is not semantic verification. */
export interface TopicSourceDocument {
  readonly sourceRefId: string;
  readonly uri: string;
  readonly retrievedAt: string;
  readonly text: string;
  readonly truncated: boolean;
}
export interface TopicSourceReader {
  /** Implementations must enforce their own URL, redirect and network access policy. */
  read(uri: string, signal?: AbortSignal): Promise<{ uri: string; text: string }>;
}
export interface TopicSourceContentResult {
  readonly sourceRefId: string;
  readonly status: 'read' | 'unavailable';
  readonly document?: TopicSourceDocument;
  readonly error?: string;
}
export interface TopicQuoteMatch {
  readonly sourceRefId: string;
  readonly quote: string;
  readonly start: number;
  readonly end: number;
  readonly status: 'exact_match';
}
/** No network access is performed by this class except through the injected reader. */
export class TopicSourceContentExtractor {
  constructor(private readonly reader: TopicSourceReader, private readonly maxChars = 24000) {
    if (!Number.isSafeInteger(maxChars) || maxChars < 1) throw new Error('Invalid source content limit.');
  }
  async extract(input: { sourceRefId: string; uri: string; at: string; signal?: AbortSignal }): Promise<TopicSourceContentResult> {
    try {
      const url = new URL(input.uri);
      if (url.protocol !== 'https:' || url.username || url.password) throw new Error('Source URI must use HTTPS without credentials.');
      if (input.signal?.aborted) throw new Error('Source extraction aborted.');
      const result = await this.reader.read(url.toString(), input.signal);
      if (input.signal?.aborted) throw new Error('Source extraction aborted.');
      // The reader must validate redirects before following them; reject changed identity here too.
      if (new URL(result.uri).href !== url.href) throw new Error('Source URI changed.');
      if (!result.text.trim()) throw new Error('Source content is empty.');
      return { sourceRefId: input.sourceRefId, status: 'read', document: {
        sourceRefId: input.sourceRefId, uri: url.toString(), retrievedAt: input.at,
        text: result.text.slice(0, this.maxChars), truncated: result.text.length > this.maxChars,
      } };
    } catch (error) {
      return { sourceRefId: input.sourceRefId, status: 'unavailable', error: error instanceof Error ? error.message : String(error) };
    }
  }
}
/** Offsets refer to the stored document text (UTF-16). No entailment is inferred. */
export function matchTopicSourceQuote(document: TopicSourceDocument, quote: string): TopicQuoteMatch | null {
  if (!quote.trim()) return null;
  const start = document.text.indexOf(quote);
  if (start < 0) return null;
  return { sourceRefId: document.sourceRefId, quote, start, end: start + quote.length, status: 'exact_match' };
}
