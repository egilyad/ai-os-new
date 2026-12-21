import type {
    ISocialAdapter,
    ISocialChannelRegistry,
    SocialPlatform,
} from '../../contracts/social-gateway';

/**
 * In-memory registry of platform adapters.
 * Account credentials and connection state are intentionally managed elsewhere.
 */
export class SocialChannelRegistry implements ISocialChannelRegistry {
    private readonly adapters = new Map<SocialPlatform, ISocialAdapter>();

    register(adapter: ISocialAdapter): void {
        if (!adapter || !adapter.platform) {
            throw new Error('Social adapter must declare a platform');
        }
        if (this.adapters.has(adapter.platform)) {
            throw new Error(`Social adapter already registered: ${adapter.platform}`);
        }
        this.adapters.set(adapter.platform, adapter);
    }

    unregister(platform: SocialPlatform): boolean {
        return this.adapters.delete(platform);
    }

    get(platform: SocialPlatform): ISocialAdapter | undefined {
        return this.adapters.get(platform);
    }

    has(platform: SocialPlatform): boolean {
        return this.adapters.has(platform);
    }

    listPlatforms(): SocialPlatform[] {
        return [...this.adapters.keys()];
    }

    destroy(): void {
        for (const adapter of this.adapters.values()) {
            try {
                // Adapters may optionally expose lifecycle cleanup without
                // requiring every platform implementation to own resources.
                const disposable = adapter as ISocialAdapter & { destroy?: () => void };
                disposable.destroy?.();
            } catch {
                // Registry teardown must continue for remaining adapters.
            }
        }
        this.adapters.clear();
    }
}
