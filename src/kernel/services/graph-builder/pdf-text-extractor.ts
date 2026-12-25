import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

export interface GraphPdfPageText {
    pageNumber: number;
    text: string;
}

export const GRAPH_PDF_MAX_PAGES = 500;
export const GRAPH_PDF_MAX_TEXT_CHARS = 50_000;

/**
 * Extracts page-local text snapshots from a PDF.
 * Offsets computed later against each returned JS string are UTF-16 code-unit offsets.
 */
export async function extractGraphPdfPages(
    dataB64: string,
    signal?: AbortSignal,
): Promise<GraphPdfPageText[]> {
    if (signal?.aborted) throw new DOMException('PDF extraction aborted', 'AbortError');

    let binary: string;
    try {
        binary = atob(dataB64);
    } catch {
        throw new Error('GraphBuilder: PDF payload is not valid base64.');
    }
    const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
    const pdfjs = await import('pdfjs-dist');
    if (signal?.aborted) throw new DOMException('PDF extraction aborted', 'AbortError');
    pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
    const loadingTask = pdfjs.getDocument({ data: bytes, useSystemFonts: true, stopAtErrors: true });
    let destroyPromise: Promise<void> | undefined;
    const destroyTask = () => {
        destroyPromise ??= loadingTask.destroy();
        return destroyPromise;
    };
    const abortTask = () => { void destroyTask(); };
    signal?.addEventListener('abort', abortTask, { once: true });

    try {
        if (signal?.aborted) {
            abortTask();
            throw new DOMException('PDF extraction aborted', 'AbortError');
        }
        const document = await loadingTask.promise;
        if (document.numPages < 1) throw new Error('GraphBuilder: PDF contains no pages.');
        if (document.numPages > GRAPH_PDF_MAX_PAGES) {
            throw new Error('GraphBuilder: PDF exceeds the 500-page evidence extraction limit.');
        }

        const pages: GraphPdfPageText[] = [];
        let totalCharacters = 0;

        for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
            if (signal?.aborted) throw new DOMException('PDF extraction aborted', 'AbortError');
            const page = await document.getPage(pageNumber);
            try {
                const content = await page.getTextContent();
                if (signal?.aborted) throw new DOMException('PDF extraction aborted', 'AbortError');
                let text = '';
                for (const item of content.items) {
                    if (!('str' in item) || typeof item.str !== 'string') continue;
                    text += item.str;
                    text += item.hasEOL ? '\n' : ' ';
                }
                text = text.trim();
                totalCharacters += text.length;
                if (totalCharacters > GRAPH_PDF_MAX_TEXT_CHARS) {
                    throw new Error('GraphBuilder: extracted PDF text exceeds the 50,000-character evidence snapshot limit.');
                }
                pages.push({ pageNumber, text });
            } finally {
                page.cleanup();
            }
        }

        return pages;
    } finally {
        signal?.removeEventListener('abort', abortTask);
        await destroyTask();
    }
}
