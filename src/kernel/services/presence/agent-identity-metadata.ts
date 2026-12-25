export interface AgentIdentityRecord {
  readonly id: string; readonly displayName?: string; readonly role?: string;
  readonly accentColor?: string; readonly avatarSeed?: string;
}
export interface ResolvedAgentDisplayMetadata {
  readonly id: string; readonly label: string; readonly initials: string;
  readonly roleLabel: string; readonly accentColor: string;
}
const FALLBACK_PALETTE = ['#2563eb', '#7c3aed', '#059669', '#d97706', '#dc2626', '#0891b2'];
function hashIndex(input: string, size: number): number {
  let hash = 0;
  for (let i = 0; i < input.length; i += 1) hash = (hash * 31 + input.charCodeAt(i)) >>> 0;
  return hash % size;
}
function safeColor(value: string | undefined): string | undefined {
  const color = value?.trim();
  return color && /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(color) ? color : undefined;
}
export function resolveAgentDisplayMetadata(identity: AgentIdentityRecord): ResolvedAgentDisplayMetadata {
  const id = identity.id.trim();
  if (!id) throw new Error('Agent identity requires a non-empty ID.');
  const label = identity.displayName?.trim() || id;
  const parts = label.split(/\s+/).filter(Boolean);
  const initials = (parts.length >= 2 ? `${parts[0]![0]}${parts[1]![0]}` : label.slice(0, 2)).toUpperCase();
  return {
    id, label, initials, roleLabel: identity.role?.trim() || 'Agent',
    accentColor: safeColor(identity.accentColor) ?? FALLBACK_PALETTE[hashIndex(identity.avatarSeed ?? id, FALLBACK_PALETTE.length)]!,
  };
}
