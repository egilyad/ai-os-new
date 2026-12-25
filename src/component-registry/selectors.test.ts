import { describe, expect, it } from 'vitest';
import {
  getComponentPassport,
  listComponentPassports,
  listComponentsByCategory,
  listComponentsByImplementationStatus,
  listComponentDependents,
} from './selectors';

describe('component-registry selectors', () => {
  it('returns a passport for a registered ID and null for an unknown ID', () => {
    expect(getComponentPassport('concept-blending')?.name).toBe('Concept Blending');
    expect(getComponentPassport('missing-component')).toBeNull();
  });

  it('lists all initial passports in registry declaration order', () => {
    const passports = listComponentPassports();
    expect(passports.length).toBe(8);
    expect(passports[0]?.id).toBe('stochastic-exclusion-search');
    expect(passports.map((passport) => passport.id)).toContain('agent-presence-system');
  });

  it('filters passports by category', () => {
    const knowledgeComponents = listComponentsByCategory('knowledge-engineering');
    expect(knowledgeComponents.map((passport) => passport.id)).toEqual([
      'knowledge-gap-discovery',
      'enriched-knowledge',
      'ai-graph-builder',
    ]);
  });

  it('filters passports by implementation status', () => {
    const partial = listComponentsByImplementationStatus('partially-implemented');
    expect(partial.map((passport) => passport.id)).toEqual([
      'stochastic-exclusion-search',
      'role-stochastic-search',
      'concept-blending',
      'knowledge-gap-discovery',
      'enriched-knowledge',
      'topic-research-system',
      'agent-presence-system',
    ]);
    expect(listComponentsByImplementationStatus('verified')).toEqual([]);
  });

  it('returns only dependents connected by depends-on or uses relations', () => {
    expect(listComponentDependents('knowledge-gap-discovery').map((item) => item.id))
      .toEqual(['enriched-knowledge']);
    expect(listComponentDependents('enriched-knowledge')).toEqual([]);
  });
});
