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
    private readonly adapters = new Map<string, ISocialAdapter>();

    private key(platform: SocialPlatform, accountId: string): string {
        return `${platform}:${accountId}`;
    }

    register(adapter: ISocialAdapter): void {
        if (!adapter || !adapter.platform || !adapter.accountId?.trim()) {
            throw new Error('Social adapter must declare a platform');
        }
        const key = this.key(adapter.platform, adapter.accountId);
        if (this.adapters.has(key)) {
            throw new Error(`Social adapter already registered: ${adapter.platform}/${adapter.accountId}`);
        }
        this.adapters.set(key, adapter);
    }

    unregister(platform: SocialPlatform, accountId: string): boolean {
        return this.adapters.delete(this.key(platform, accountId));
    }

    get(platform: SocialPlatform, accountId: string): ISocialAdapter | undefined {
        return this.adapters.get(this.key(platform, accountId));
    }

    has(platform: SocialPlatform, accountId: string): boolean {
        return this.adapters.has(this.key(platform, accountId));
    }

    listPlatforms(): SocialPlatform[] {
        return [...new Set([...this.adapters.values()].map((adapter) => adapter.platform))];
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
