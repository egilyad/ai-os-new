import type { EkTrustPolicyPort, SourceTrustDossier } from '../../contracts/ek';

export interface EkDomainTrustRule {
  readonly domain: string;
  readonly trustScore: number;
  readonly isPrimarySource: boolean;
  readonly notes?: string;
}

/** Uses only explicitly configured domain rules; unknown domains are never assigned a fabricated neutral score. */
export class ConfiguredEkDomainTrustPolicy implements EkTrustPolicyPort {
  private readonly rules: ReadonlyMap<string, EkDomainTrustRule>;

  constructor(
    rules: readonly EkDomainTrustRule[] = [],
    private readonly now: () => string = () => new Date().toISOString(),
  ) {
    const map = new Map<string, EkDomainTrustRule>();
    for (const rule of rules) {
      const domain = rule.domain.toLowerCase().replace(/^www\./, '');
      if (!domain || !Number.isFinite(rule.trustScore) || rule.trustScore < 0 || rule.trustScore > 1) {
        throw new Error('EK domain trust rules require a domain and a score between 0 and 1.');
      }
      if (map.has(domain)) throw new Error(`Duplicate EK domain trust rule: ${domain}`);
      map.set(domain, { ...rule, domain });
    }
    this.rules = map;
  }

  assess(input: { sourceId: string; domain: string; url: string }): SourceTrustDossier {
    const domain = input.domain.toLowerCase().replace(/^www\./, '');
    const rule = this.rules.get(domain);
    return rule
      ? {
          sourceId: input.sourceId, domain, trustScore: rule.trustScore,
          isPrimarySource: rule.isPrimarySource, assessmentStatus: 'assessed',
          verifiedAt: this.now(), ...(rule.notes ? { notes: rule.notes } : {}),
        }
      : {
          sourceId: input.sourceId, domain, trustScore: 0,
          isPrimarySource: false, assessmentStatus: 'unassessed',
          verifiedAt: this.now(), notes: 'No explicit domain trust rule is configured; source reliability remains unassessed.',
        };
  }
}
