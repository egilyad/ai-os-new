import { describe, expect, it } from 'vitest';
import { COMPONENT_REGISTRY } from './registry';
import { validateComponentRegistry } from './validation';
import type { ComponentPassport } from './types';

describe('validateComponentRegistry', () => {
  it('accepts the initial registry without structural issues', () => {
    expect(validateComponentRegistry()).toEqual([]);
  });

  it('reports mismatched keys, empty fields, duplicate documents, invalid relations, and invalid dates', () => {
    const base = COMPONENT_REGISTRY['concept-blending']!;
    const invalidPassport: ComponentPassport = {
      ...base,
      id: 'different-id',
      name: ' ',
      summary: '',
      purpose: ' ',
      documents: [
        { ...base.documents[0]!, id: 'duplicate-document' },
        { ...base.documents[1]!, id: 'duplicate-document' },
      ],
      relations: [
        { targetId: 'different-id', kind: 'related-to' },
        { targetId: 'not-registered', kind: 'depends-on' },
      ],
      createdAt: 'not-a-date',
    };

    const issues = validateComponentRegistry({
      'registry-key': invalidPassport,
    });
    const codes = issues.map((issue) => issue.code);

    expect(codes).toContain('KEY_ID_MISMATCH');
    expect(codes.filter((code) => code === 'EMPTY_REQUIRED_FIELD')).toHaveLength(3);
    expect(codes).toContain('DUPLICATE_DOCUMENT_ID');
    expect(codes).toContain('SELF_RELATION');
    expect(codes).toContain('UNKNOWN_RELATION_TARGET');
    expect(codes).toContain('INVALID_DATE');
  });

  it('does not report a relation target that exists in the registry', () => {
    const base = COMPONENT_REGISTRY['concept-blending']!;
    const passport: ComponentPassport = {
      ...base,
      id: 'custom-component',
      relations: [{ targetId: 'known-component', kind: 'uses' }],
    };

    const issues = validateComponentRegistry({
      'custom-component': passport,
      'known-component': {
        ...base,
        id: 'known-component',
        name: 'Known component',
        documents: [],
        relations: [],
      },
    });

    expect(issues.filter((issue) => issue.code === 'UNKNOWN_RELATION_TARGET')).toEqual([]);
  });
});
