import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

describe('public share script', () => {
    const shareScript = readFileSync(resolve(process.cwd(), 'public/share.js'), 'utf8');
    const clipboardWriteText = vi.fn().mockResolvedValue(undefined);
    const nativeShare = vi.fn().mockResolvedValue(undefined);

    beforeEach(() => {
        document.body.innerHTML = '';
        document.title = 'Initial page';
        window.history.replaceState({}, '', '/');
        clipboardWriteText.mockClear();
        nativeShare.mockClear();
        Object.defineProperty(navigator, 'clipboard', {
            configurable: true,
            value: { writeText: clipboardWriteText },
        });
        Object.defineProperty(navigator, 'share', {
            configurable: true,
            value: nativeShare,
        });
        window.eval(shareScript);
    });

    afterEach(() => {
        document.body.innerHTML = '';
        window.history.replaceState({}, '', '/');
    });

    it('refreshes external share targets when the menu opens after SPA navigation', () => {
        window.history.pushState({}, '', '/components/ai-graph-builder');
        document.title = 'AI Graph Builder';

        document.querySelector<HTMLButtonElement>('#sa-share-toggle')?.click();

        const whatsapp = document.querySelector<HTMLAnchorElement>('[data-share="whatsapp"]');
        const telegram = document.querySelector<HTMLAnchorElement>('[data-share="telegram"]');
        const facebook = document.querySelector<HTMLAnchorElement>('[data-share="facebook"]');

        expect(whatsapp?.href).toContain(encodeURIComponent('AI Graph Builder'));
        expect(whatsapp?.href).toContain(encodeURIComponent('/components/ai-graph-builder'));
        expect(telegram?.href).toContain(encodeURIComponent('/components/ai-graph-builder'));
        expect(facebook?.href).toContain(encodeURIComponent('/components/ai-graph-builder'));
    });

    it('copies the latest URL even when navigation happens while the menu is open', () => {
        document.querySelector<HTMLButtonElement>('#sa-share-toggle')?.click();
        window.history.pushState({}, '', '/wiki/component-registry');
        document.title = 'Component Registry';

        document.querySelector<HTMLButtonElement>('[data-action="copy"]')?.click();

        expect(clipboardWriteText).toHaveBeenCalledWith(
            'http://localhost/wiki/component-registry',
        );
    });

    it('uses the latest title and URL for native sharing', () => {
        window.history.pushState({}, '', '/components/presence');
        document.title = 'Agent Presence';

        document.querySelector<HTMLButtonElement>('[data-action="native"]')?.click();

        expect(nativeShare).toHaveBeenCalledWith({
            title: 'Agent Presence',
            text: 'Agent Presence',
            url: 'http://localhost/components/presence',
        });
    });
});
