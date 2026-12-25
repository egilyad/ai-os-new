export interface PresenceAppearanceSettings {
  readonly agentId: string;
  readonly themeVariant: 'default' | 'minimal' | 'high-contrast';
  readonly accentColor?: string;
  readonly reducedMotion: boolean;
  readonly showStatusBadge: boolean;
  readonly updatedAt: string;
}
export interface AppearanceKeyValueStorage {
  getItem(key: string): string | null; setItem(key: string, value: string): void; removeItem(key: string): void;
}
const STORAGE_PREFIX = 'superagents.presence.appearance.v1:';
const DEFAULTS = (agentId: string, now: string): PresenceAppearanceSettings => ({
  agentId, themeVariant: 'default', reducedMotion: false, showStatusBadge: true, updatedAt: now,
});
function isVariant(value: unknown): value is PresenceAppearanceSettings['themeVariant'] {
  return value === 'default' || value === 'minimal' || value === 'high-contrast';
}
function isAccentColor(value: unknown): value is string {
  return typeof value === 'string' && /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(value);
}
export class PresenceAppearanceStore {
  constructor(private readonly storage: AppearanceKeyValueStorage, private readonly now: () => string = () => new Date().toISOString()) {}
  get(agentId: string): PresenceAppearanceSettings {
    if (!agentId.trim()) throw new Error('Presence appearance agentId is required.');
    const raw = this.storage.getItem(`${STORAGE_PREFIX}${encodeURIComponent(agentId)}`);
    if (!raw) return DEFAULTS(agentId, this.now());
    try {
      const parsed: unknown = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return DEFAULTS(agentId, this.now());
      const value = parsed as Partial<PresenceAppearanceSettings>;
      return {
        agentId,
        themeVariant: isVariant(value.themeVariant) ? value.themeVariant : 'default',
        ...(isAccentColor(value.accentColor) ? { accentColor: value.accentColor } : {}),
        reducedMotion: value.reducedMotion === true,
        showStatusBadge: value.showStatusBadge !== false,
        updatedAt: typeof value.updatedAt === 'string' ? value.updatedAt : this.now(),
      };
    } catch {
      return DEFAULTS(agentId, this.now());
    }
  }
  save(agentId: string, patch: Partial<Omit<PresenceAppearanceSettings, 'agentId' | 'updatedAt'>>): PresenceAppearanceSettings {
    if (!agentId.trim()) throw new Error('Presence appearance agentId is required.');
    if (patch.themeVariant !== undefined && !isVariant(patch.themeVariant)) throw new Error('Unsupported presence theme variant.');
    if (patch.accentColor !== undefined && !isAccentColor(patch.accentColor)) throw new Error('Presence accentColor must be a hex color.');
    if (patch.reducedMotion !== undefined && typeof patch.reducedMotion !== 'boolean') throw new Error('reducedMotion must be boolean.');
    if (patch.showStatusBadge !== undefined && typeof patch.showStatusBadge !== 'boolean') throw new Error('showStatusBadge must be boolean.');
    const next: PresenceAppearanceSettings = { ...this.get(agentId), ...patch, agentId, updatedAt: this.now() };
    this.storage.setItem(`${STORAGE_PREFIX}${encodeURIComponent(agentId)}`, JSON.stringify(next));
    return next;
  }
  reset(agentId: string): void {
    if (!agentId.trim()) throw new Error('Presence appearance agentId is required.');
    this.storage.removeItem(`${STORAGE_PREFIX}${encodeURIComponent(agentId)}`);
  }
}
