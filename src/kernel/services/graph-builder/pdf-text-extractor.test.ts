import { beforeEach, describe, expect, it, vi } from 'vitest';

const pdfjs = vi.hoisted(() => ({
    getDocument: vi.fn(),
    GlobalWorkerOptions: { workerSrc: '' as string },
}));

vi.mock('pdfjs-dist', () => pdfjs);

import {
    extractGraphPdfPages,
    GRAPH_PDF_MAX_PAGES,
    GRAPH_PDF_MAX_TEXT_CHARS,
} from './pdf-text-extractor';

function mockPdf(pages: Array<Array<{ str: string; hasEOL?: boolean }>>) {
    const pageMocks = pages.map((items) => ({
        getTextContent: vi.fn(async () => ({ items })),
        cleanup: vi.fn(),
    }));
    const document = {
        numPages: pages.length,
        getPage: vi.fn(async (pageNumber: number) => pageMocks[pageNumber - 1]),
    };
    const loadingTask = {
        promise: Promise.resolve(document),
        destroy: vi.fn(async () => undefined),
    };
    vi.mocked(pdfjs.getDocument).mockReturnValue(loadingTask as never);
    return { document, pageMocks, loadingTask };
}

describe('extractGraphPdfPages', () => {
    beforeEach(() => vi.clearAllMocks());

    it('extracts text into 1-based page snapshots and preserves line boundaries', async () => {
        const mocked = mockPdf([
            [{ str: 'First page heading', hasEOL: true }, { str: 'First page body' }],
            [{ str: 'Second page evidence', hasEOL: true }],
        ]);

        const pages = await extractGraphPdfPages('JVBERi0xLjQ=');

        expect(pages).toEqual([
            { pageNumber: 1, text: 'First page heading\nFirst page body' },
            { pageNumber: 2, text: 'Second page evidence' },
        ]);
        expect(pdfjs.getDocument).toHaveBeenCalledWith(expect.objectContaining({
            data: expect.any(Uint8Array),
            useSystemFonts: true,
            stopAtErrors: true,
        }));
        expect(mocked.document.getPage).toHaveBeenNthCalledWith(1, 1);
        expect(mocked.document.getPage).toHaveBeenNthCalledWith(2, 2);
        expect(mocked.pageMocks.every((page) => page.cleanup.mock.calls.length === 1)).toBe(true);
        expect(mocked.loadingTask.destroy).toHaveBeenCalledOnce();
    });

    it('rejects PDFs above the page-count limit', async () => {
        const loadingTask = {
            promise: Promise.resolve({ numPages: GRAPH_PDF_MAX_PAGES + 1, getPage: vi.fn() }),
            destroy: vi.fn(async () => undefined),
        };
        vi.mocked(pdfjs.getDocument).mockReturnValue(loadingTask as never);

        await expect(extractGraphPdfPages('JVBERi0xLjQ=')).rejects.toThrow('500-page');
        expect(loadingTask.destroy).toHaveBeenCalledOnce();
    });

    it('rejects extracted text above the evidence snapshot limit', async () => {
        const mocked = mockPdf([[{ str: 'x'.repeat(GRAPH_PDF_MAX_TEXT_CHARS + 1) }]]);

        await expect(extractGraphPdfPages('JVBERi0xLjQ=')).rejects.toThrow('50,000-character');
        expect(mocked.pageMocks[0].cleanup).toHaveBeenCalledOnce();
        expect(mocked.loadingTask.destroy).toHaveBeenCalledOnce();
    });

    it('rejects an already-aborted extraction before parsing', async () => {
        const controller = new AbortController();
        controller.abort();

        await expect(extractGraphPdfPages('JVBERi0xLjQ=', controller.signal)).rejects.toMatchObject({ name: 'AbortError' });
        expect(pdfjs.getDocument).not.toHaveBeenCalled();
    });

    it('cleans up when cancellation occurs during PDF loader initialization', async () => {
        const controller = new AbortController();
        const loadingTask = {
            promise: Promise.resolve({ numPages: 1, getPage: vi.fn() }),
            destroy: vi.fn(async () => undefined),
        };
        pdfjs.getDocument.mockImplementationOnce(() => {
            controller.abort();
            return loadingTask;
        });

        await expect(extractGraphPdfPages('JVBERi0xLjQ=', controller.signal)).rejects.toMatchObject({ name: 'AbortError' });
        expect(loadingTask.destroy).toHaveBeenCalledOnce();
    });

    it('rejects invalid base64 payloads', async () => {
        await expect(extractGraphPdfPages('not base64!')).rejects.toThrow('valid base64');
        expect(pdfjs.getDocument).not.toHaveBeenCalled();
    });

    it('preserves empty page snapshots for image-only PDFs without inventing text', async () => {
        const mocked = mockPdf([[], [{ str: '   ', hasEOL: true }]]);
        await expect(extractGraphPdfPages('JVBERi0xLjQ=')).resolves.toEqual([
            { pageNumber: 1, text: '' },
            { pageNumber: 2, text: '' },
        ]);
        expect(mocked.pageMocks.every((page) => page.cleanup.mock.calls.length === 1)).toBe(true);
        expect(mocked.loadingTask.destroy).toHaveBeenCalledOnce();
    });

    it('cleans up the current page and stops before the next page on cancellation', async () => {
        const controller = new AbortController();
        const mocked = mockPdf([[{ str: 'First' }], [{ str: 'Second' }]]);
        mocked.pageMocks[0].getTextContent.mockImplementationOnce(async () => {
            controller.abort();
            return { items: [{ str: 'First' }] };
        });
        await expect(extractGraphPdfPages('JVBERi0xLjQ=', controller.signal))
            .rejects.toMatchObject({ name: 'AbortError' });
        expect(mocked.document.getPage).toHaveBeenCalledTimes(1);
        expect(mocked.pageMocks[0].cleanup).toHaveBeenCalledOnce();
        expect(mocked.loadingTask.destroy).toHaveBeenCalledOnce();
    });

    it('rejects cancellation during the final page instead of returning a partial snapshot', async () => {
        const controller = new AbortController();
        const mocked = mockPdf([[{ str: 'Only page' }]]);
        mocked.pageMocks[0].getTextContent.mockImplementationOnce(async () => {
            controller.abort();
            return { items: [{ str: 'Only page' }] };
        });
        await expect(extractGraphPdfPages('JVBERi0xLjQ=', controller.signal))
            .rejects.toMatchObject({ name: 'AbortError' });
        expect(mocked.pageMocks[0].cleanup).toHaveBeenCalledOnce();
        expect(mocked.loadingTask.destroy).toHaveBeenCalledOnce();
    });
});
