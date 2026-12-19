export const COMPONENT_STATUSES = [
  'IDEA','RESEARCH','SPEC READY','PLANNED','IN DEVELOPMENT','IMPLEMENTED','INTEGRATED','BLOCKED','DEPRECATED','ARCHIVED',
] as const;
export type ComponentStatus = (typeof COMPONENT_STATUSES)[number];
export type ComponentRelationType = 'depends-on' | 'uses' | 'extends' | 'integrates-with' | 'replaces' | 'part-of';
export interface ComponentPassport {
  id: string; name: string; description: string; category: string; status: ComponentStatus;
  priority: 'low' | 'normal' | 'high' | 'critical'; version: string;
  specificationUrl?: string; wikiUrl?: string; implementationFiles: string[];
  dependencies: string[]; tags: string[]; notes?: string; createdAt: number; updatedAt: number;
}
export interface ComponentRegistryHistoryEntry {
  id: string; componentId: string; action: 'created' | 'updated' | 'status-changed' | 'relation-added' | 'relation-removed';
  fromStatus?: ComponentStatus; toStatus?: ComponentStatus; details?: string; createdAt: number;
}
export interface ComponentRelation {
  id: string; sourceId: string; targetId: string; relationType: ComponentRelationType;
  description?: string; createdAt: number;
}