import { getDexieDb } from '../database-service';
import type { ComponentPassport, ComponentRegistryHistoryEntry, ComponentRelation, ComponentRelationType } from '../../contracts/component-registry';
import type { IEventBus } from '../../types/interfaces';
import { EVENTS } from '../../events/event-registry';

function makeId(name: string): string {
  const map: Record<string, string> = { а:'a',б:'b',в:'v',г:'g',д:'d',е:'e',ё:'e',ж:'zh',з:'z',и:'i',й:'y',к:'k',л:'l',м:'m',н:'n',о:'o',п:'p',р:'r',с:'s',т:'t',у:'u',ф:'f',х:'kh',ц:'ts',ч:'ch',ш:'sh',щ:'shch',ъ:'',ы:'y',ь:'',э:'e',ю:'yu',я:'ya' };
  const slug = name.toLowerCase().split('').map(ch => map[ch] ?? ch).join('').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return slug || 'component-' + crypto.randomUUID().slice(0, 8);
}
export class ComponentRegistryService {
  constructor(private readonly bus: IEventBus) {}
  async list(): Promise<ComponentPassport[]> { return getDexieDb().componentRegistryRecords.orderBy('updatedAt').reverse().toArray(); }
  async get(id: string): Promise<ComponentPassport | undefined> { return getDexieDb().componentRegistryRecords.get(id); }
  async history(componentId: string): Promise<ComponentRegistryHistoryEntry[]> {
    return (await getDexieDb().componentRegistryHistory.where('componentId').equals(componentId).toArray()).sort((a,b)=>b.createdAt-a.createdAt);
  }
  async listRelations(componentId: string): Promise<ComponentRelation[]> {
    const db=getDexieDb();
    const [outgoing,incoming]=await Promise.all([
      db.componentRegistryRelations.where('sourceId').equals(componentId).toArray(),
      db.componentRegistryRelations.where('targetId').equals(componentId).toArray(),
    ]);
    return [...outgoing,...incoming];
  }
  async create(input: Pick<ComponentPassport,'name'|'description'|'category'> & Partial<ComponentPassport>): Promise<ComponentPassport> {
    const name=input.name.trim(); if(!name) throw Error('Component name is required');
    const id=(input.id?.trim() || makeId(name));
    const now=Date.now();
    const record:ComponentPassport={id,name,description:input.description.trim(),category:input.category.trim()||'General',
      status:input.status??'IDEA',priority:input.priority??'normal',version:input.version??'0.1.0',
      specificationUrl:input.specificationUrl?.trim()||undefined,wikiUrl:input.wikiUrl?.trim()||undefined,
      implementationFiles:input.implementationFiles??[],dependencies:input.dependencies??[],tags:input.tags??[],
      notes:input.notes?.trim()||undefined,createdAt:now,updatedAt:now};
    const h:ComponentRegistryHistoryEntry={id:crypto.randomUUID(),componentId:id,action:'created',toStatus:record.status,createdAt:now};
    const db=getDexieDb();
    await db.transaction('rw',db.componentRegistryRecords,db.componentRegistryHistory,async()=>{
      if(await db.componentRegistryRecords.get(id)) throw Error('Component already exists: '+id);
      await db.componentRegistryRecords.add(record); await db.componentRegistryHistory.add(h);
    });
    this.bus.emit(EVENTS.COMPONENT_REGISTRY_UPDATED,{componentId:id}); return record;
  }
  async update(id:string,changes:Partial<Omit<ComponentPassport,'id'|'createdAt'>>):Promise<ComponentPassport>{
    const db=getDexieDb(),old=await db.componentRegistryRecords.get(id); if(!old) throw Error('Component not found: '+id);
    const next:ComponentPassport={...old,...changes,name:changes.name?.trim()||old.name,description:changes.description?.trim()??old.description,updatedAt:Date.now()};
    const changed=!!changes.status&&changes.status!==old.status;
    const h:ComponentRegistryHistoryEntry={id:crypto.randomUUID(),componentId:id,action:changed?'status-changed':'updated',
      fromStatus:changed?old.status:undefined,toStatus:changed?next.status:undefined,
      details:changed?old.status+' → '+next.status:'Passport updated',createdAt:next.updatedAt};
    await db.transaction('rw',db.componentRegistryRecords,db.componentRegistryHistory,async()=>{await db.componentRegistryRecords.put(next);await db.componentRegistryHistory.add(h)});
    this.bus.emit(EVENTS.COMPONENT_REGISTRY_UPDATED,{componentId:id}); return next;
  }
  async addRelation(sourceId:string,targetId:string,relationType:ComponentRelationType,description?:string):Promise<ComponentRelation>{
    if(sourceId===targetId) throw Error('A component cannot be related to itself');
    const db=getDexieDb();
    const [source,target]=await Promise.all([db.componentRegistryRecords.get(sourceId),db.componentRegistryRecords.get(targetId)]);
    if(!source||!target) throw Error('Both components must exist before linking them');
    const existing=await db.componentRegistryRelations.where('sourceId').equals(sourceId).filter(item=>item.targetId===targetId&&item.relationType===relationType).first();
    if(existing) return existing as ComponentRelation;
    const relation:ComponentRelation={id:crypto.randomUUID(),sourceId,targetId,relationType,description:description?.trim()||undefined,createdAt:Date.now()};
    const h:ComponentRegistryHistoryEntry={id:crypto.randomUUID(),componentId:sourceId,action:'relation-added',details:relationType+' → '+targetId,createdAt:relation.createdAt};
    await db.transaction('rw',db.componentRegistryRelations,db.componentRegistryHistory,async()=>{await db.componentRegistryRelations.add(relation);await db.componentRegistryHistory.add(h)});
    this.bus.emit(EVENTS.COMPONENT_REGISTRY_UPDATED,{componentId:sourceId}); return relation;
  }
  async removeRelation(id:string):Promise<void>{
    const db=getDexieDb(),relation=await db.componentRegistryRelations.get(id); if(!relation) return;
    const h:ComponentRegistryHistoryEntry={id:crypto.randomUUID(),componentId:relation.sourceId,action:'relation-removed',details:relation.relationType+' → '+relation.targetId,createdAt:Date.now()};
    await db.transaction('rw',db.componentRegistryRelations,db.componentRegistryHistory,async()=>{await db.componentRegistryRelations.delete(id);await db.componentRegistryHistory.add(h)});
    this.bus.emit(EVENTS.COMPONENT_REGISTRY_UPDATED,{componentId:relation.sourceId});
  }
}