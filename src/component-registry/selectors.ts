import { COMPONENT_REGISTRY } from './registry';
import type {
  ComponentCategory,
  ComponentId,
  ComponentPassport,
  ImplementationStatus,
} from './types';

/** Returns a passport by its stable component ID, or null when unknown. */
export function getComponentPassport(id: ComponentId): ComponentPassport | null {
  return COMPONENT_REGISTRY[id] ?? null;
}

/** Returns all registered passports in registry declaration order. */
export function listComponentPassports(): ComponentPassport[] {
  return Object.values(COMPONENT_REGISTRY);
}

export function listComponentsByCategory(
  category: ComponentCategory,
): ComponentPassport[] {
  return listComponentPassports().filter((item) => item.category === category);
}

export function listComponentsByImplementationStatus(
  status: ImplementationStatus,
): ComponentPassport[] {
  return listComponentPassports().filter(
    (item) => item.statuses.implementation === status,
  );
}

/** Returns components that declare a relation to the supplied component. */
export function listComponentDependents(id: ComponentId): ComponentPassport[] {
  return listComponentPassports().filter((item) =>
    item.relations.some(
      (relation) =>
        relation.targetId === id &&
        (relation.kind === 'depends-on' || relation.kind === 'uses'),
    ),
  );
}
