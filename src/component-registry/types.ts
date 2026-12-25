/**
 * Component Registry domain contracts.
 *
 * This registry describes product components; it does not replace route,
 * panel, plugin, or documentation registries.
 */

export type ComponentId = string;

export type ComponentCategory =
  | 'cognitive-research'
  | 'cognitive-tools'
  | 'knowledge-engineering'
  | 'topic-intelligence'
  | 'agent-experience'
  | 'infrastructure';

export type ComponentLifecycle =
  | 'proposed'
  | 'active'
  | 'paused'
  | 'deprecated';

export type DocumentationStatus =
  | 'missing'
  | 'research'
  | 'draft'
  | 'spec-ready'
  | 'approved'
  | 'superseded';

export type RepositoryAuditStatus =
  | 'not-started'
  | 'in-progress'
  | 'completed'
  | 'blocked'
  | 'stale';

export type ImplementationStatus =
  | 'not-started'
  | 'planned'
  | 'in-progress'
  | 'partially-implemented'
  | 'implemented'
  | 'verified'
  | 'blocked'
  | 'deprecated';

export type MenuStatus = 'hidden' | 'planned' | 'visible';

/**
 * These dimensions are intentionally independent. Never infer one status
 * from another (for example, an implementation can exist while its spec
 * remains unapproved).
 */
export interface ComponentStatusSet {
  documentation: DocumentationStatus;
  repositoryAudit: RepositoryAuditStatus;
  implementation: ImplementationStatus;
  menu: MenuStatus;
}

export type ComponentDocumentKind =
  | 'research'
  | 'engineering-spec'
  | 'implementation-spec'
  | 'repository-audit'
  | 'coverage'
  | 'architecture'
  | 'data-model'
  | 'events-contracts'
  | 'ui-spec'
  | 'execution-plan'
  | 'file-tree'
  | 'repository-integration'
  | 'testing-spec'
  | 'open-questions'
  | 'other';

export type ComponentDocumentLanguage = 'ru' | 'en' | 'mixed';

export interface ComponentDocumentRef {
  /** Stable ID within the component passport. */
  id: string;
  kind: ComponentDocumentKind;
  title: string;
  /** Wiki slug/ID only when confirmed against the current Wiki catalog. */
  wikiSlug?: string;
  /** Repository-relative path only when confirmed to exist. */
  wikiPath?: string;
  externalUrl?: string;
  version?: string;
  language?: ComponentDocumentLanguage;
  /** Approval/readiness of the document, not of the component. */
  status: DocumentationStatus;
  isPrimary?: boolean;
  notes?: string;
}

export type ComponentRelationKind =
  | 'depends-on'
  | 'extends'
  | 'uses'
  | 'related-to'
  | 'supersedes';

export interface ComponentRelation {
  targetId: ComponentId;
  kind: ComponentRelationKind;
  reason?: string;
}

export interface ComponentImplementationRefs {
  /** Canonical store identifier, when the component exposes a store. */
  storeId?: string;
  routeId?: string;
  panelId?: string;
  panelPath?: string;
  servicePaths?: string[];
  contractPaths?: string[];
  testPaths?: string[];
  wikiArticleId?: string;
}

export interface ComponentPassport {
  id: ComponentId;
  name: string;
  /** Short description suitable for lists and navigation. */
  summary: string;
  /** Full explanation of the component's responsibility. */
  purpose: string;
  category: ComponentCategory;
  lifecycle: ComponentLifecycle;
  statuses: ComponentStatusSet;
  documents: ComponentDocumentRef[];
  relations: ComponentRelation[];
  implementation: ComponentImplementationRefs;
  tags?: string[];
  notes?: string[];
  createdAt?: string;
  updatedAt?: string;
}
