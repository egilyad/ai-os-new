import { COMPONENT_REGISTRY } from './registry';
import type { ComponentPassport } from './types';

export interface ComponentRegistryValidationIssue {
  code:
    | 'KEY_ID_MISMATCH'
    | 'EMPTY_REQUIRED_FIELD'
    | 'DUPLICATE_DOCUMENT_ID'
    | 'SELF_RELATION'
    | 'UNKNOWN_RELATION_TARGET'
    | 'INVALID_DATE';
  componentId: string;
  message: string;
}

type RegistryInput = Readonly<Record<string, ComponentPassport>>;

/**
 * Checks structural integrity without attempting to infer whether a status
 * or implementation claim is factually correct.
 */
export function validateComponentRegistry(
  registry: RegistryInput = COMPONENT_REGISTRY,
): ComponentRegistryValidationIssue[] {
  const issues: ComponentRegistryValidationIssue[] = [];
  const knownIds = new Set(Object.keys(registry));

  for (const [key, passport] of Object.entries(registry)) {
    const componentId = passport?.id || key;

    if (passport.id !== key) {
      issues.push({
        code: 'KEY_ID_MISMATCH',
        componentId,
        message: `Registry key "${key}" does not match passport id "${passport.id}".`,
      });
    }

    for (const [field, value] of [
      ['name', passport.name],
      ['summary', passport.summary],
      ['purpose', passport.purpose],
    ] as const) {
      if (!value || !value.trim()) {
        issues.push({
          code: 'EMPTY_REQUIRED_FIELD',
          componentId,
          message: `Required field "${field}" is empty.`,
        });
      }
    }

    const documentIds = new Set<string>();
    for (const document of passport.documents) {
      if (documentIds.has(document.id)) {
        issues.push({
          code: 'DUPLICATE_DOCUMENT_ID',
          componentId,
          message: `Duplicate document id "${document.id}".`,
        });
      }
      documentIds.add(document.id);
    }

    for (const relation of passport.relations) {
      if (relation.targetId === passport.id) {
        issues.push({
          code: 'SELF_RELATION',
          componentId,
          message: 'A component cannot declare a relation to itself.',
        });
      } else if (!knownIds.has(relation.targetId)) {
        issues.push({
          code: 'UNKNOWN_RELATION_TARGET',
          componentId,
          message: `Relation target "${relation.targetId}" is not registered.`,
        });
      }
    }

    for (const dateField of ['createdAt', 'updatedAt'] as const) {
      const value = passport[dateField];
      if (value && Number.isNaN(Date.parse(value))) {
        issues.push({
          code: 'INVALID_DATE',
          componentId,
          message: `Field "${dateField}" is not a valid date string.`,
        });
      }
    }
  }

  return issues;
}
