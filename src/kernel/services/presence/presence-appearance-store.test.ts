import { describe, expect, it } from 'vitest';
import { PresenceAppearanceStore, type AppearanceKeyValueStorage } from './presence-appearance-store';
import { resolveAgentDisplayMetadata } from './agent-identity-metadata';
function createMemoryStorage(): AppearanceKeyValueStorage {
  const map = new Map<string, string>();
  return { getItem: (key) => map.get(key) ?? null, setItem: (key, value) => { map.set(key, value); }, removeItem: (key) => { map.delete(key); } };
}
describe('PresenceAppearanceStore & AgentIdentity metadata', () => {
  it('persists partial updates and resets cleanly', () => {
    const store = new PresenceAppearanceStore(createMemoryStorage());
    expect(store.get('assistant').themeVariant).toBe('default');
    store.save('assistant', { themeVariant: 'high-contrast', reducedMotion: true });
    expect(store.get('assistant').themeVariant).toBe('high-contrast');
    expect(store.get('assistant').reducedMotion).toBe(true);
    store.reset('assistant');
    expect(store.get('assistant').themeVariant).toBe('default');
  });
  it('produces deterministic fallback metadata and validates custom colors', () => {
    const a = resolveAgentDisplayMetadata({ id: 'researcher-1', displayName: 'Deep Researcher' });
    const b = resolveAgentDisplayMetadata({ id: 'researcher-1', displayName: 'Deep Researcher' });
    expect(a.initials).toBe('DR');
    expect(a.accentColor).toBe(b.accentColor);
    expect(resolveAgentDisplayMetadata({ id: 'x', accentColor: 'red' }).accentColor).not.toBe('red');
  });
});
