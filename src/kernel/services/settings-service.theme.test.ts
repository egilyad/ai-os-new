import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SettingsService, type SettingsServiceDeps } from './settings-service';
import { setTheme } from '../utils/theme-preference';

function createService(savedSettings: Record<string, unknown> | null) {
    const deps: SettingsServiceDeps = {
        eventBus: { emit: vi.fn() },
        routerService: { setStrategy: vi.fn() },
        kernel: { setExplorationFactor: vi.fn(), setSLAMode: vi.fn() },
        database: {
            getKv: async <T>(key: string): Promise<T | null> => {
                return key === 'super_agents_os_settings' ? (savedSettings as T | null) : null;
            },
            setKv: async <T>(_key: string, _value: T): Promise<void> => undefined,
        },
    };
    return new SettingsService(deps);
}

describe('SettingsService theme bootstrap', () => {
    beforeEach(() => {
        localStorage.clear();
        document.documentElement.removeAttribute('data-theme');
    });

    it('uses the warm paper palette as the default appearance preset', async () => {
        const service = createService(null);
        await service.init();

        expect(service.getSettings().theme).toBe('light');
        expect(service.getSettings().themeConfig.primaryColor).toBe('#C96442');
        expect(service.getSettings().themeConfig.accentColor).toBe('#D97757');
    });

    it('uses the browser theme over a stale IndexedDB theme', async () => {
        setTheme('light');
        const service = createService({ theme: 'dark' });

        await service.init();

        expect(service.getSettings().theme).toBe('light');
        expect(service.getSettings().themeConfig.mode).toBe('light');
        expect(document.documentElement.getAttribute('data-theme')).toBe('light');
    });

    it('honors an explicit browser theme when no IndexedDB settings exist', async () => {
        setTheme('dark');
        const service = createService(null);

        await service.init();

        expect(service.getSettings().theme).toBe('dark');
        expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    });

    it('keeps nested theme config synchronized when the theme changes', async () => {
        const service = createService({ theme: 'dark', themeConfig: { mode: 'dark' } });

        await service.init();
        await service.updateSettings({ theme: 'light' });

        expect(service.getSettings().theme).toBe('light');
        expect(service.getSettings().themeConfig.mode).toBe('light');
        expect(document.documentElement.getAttribute('data-theme')).toBe('light');
    });

    it('preserves extended theme presets without coercing the binary theme config mode', async () => {
        const service = createService({
            theme: 'cyberpunk',
            themeConfig: { mode: 'dark' },
        });

        await service.init();

        expect(service.getSettings().theme).toBe('cyberpunk');
        expect(service.getSettings().themeConfig.mode).toBe('dark');
        expect(document.documentElement.getAttribute('data-theme')).toBe('cyberpunk');

        await service.updateSettings({ theme: 'nature' });

        expect(service.getSettings().theme).toBe('nature');
        expect(service.getSettings().themeConfig.mode).toBe('dark');
        expect(document.documentElement.getAttribute('data-theme')).toBe('nature');
    });

    it('notifies listeners with the canonical theme after loading', async () => {
        setTheme('light');
        const service = createService({ theme: 'dark' });
        const listener = vi.fn();
        service.subscribe(listener);

        await service.init();

        expect(listener).toHaveBeenCalledWith(expect.objectContaining({ theme: 'light' }));
    });
});
