import { useSyncExternalStore } from 'react';
import { pluginHost } from '../kernel/instances';

function subscribe(listener: () => void): () => void {
    try { return pluginHost.subscribeNavigation(listener); }
    catch { return () => {}; }
}

function getSnapshot(): number {
    try { return pluginHost.getNavigationVersion(); }
    catch { return 0; }
}

export function usePluginNavigationVersion(): number {
    return useSyncExternalStore(subscribe, getSnapshot, () => 0);
}
