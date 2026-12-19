import {getDexieDb} from '../database-service';
import type {ComponentPassport,ComponentRegistryHistoryEntry} from '../../contracts/component-registry';
import type {IEventBus} from '../../types/interfaces';
import {EVENTS} from '../../events/event-registry';
export class ComponentRegistryService{
 constructor(private readonly bus:IEventBus){}
 async list():Promise<ComponentPassport[]>{return getDexieDb().componentRegistryRecords.orderBy('updatedAt').reverse().toArray()}
 async get(id:string):Promise<ComponentPassport|undefined>{return getDexieDb().componentRegistryRecords.get(id)}
 async history(id:string):Promise<ComponentRegistryHistoryEntry[]>{return (await getDexieDb().componentRegistryHistory.where('componentId').equals(id).toArray()).sort((a,b)=>b.createdAt-a.createdAt)}
 async create(input:Pick<ComponentPassport,'name'|'description'|'category'>&Partial<ComponentPassport>):Promise<ComponentPassport>{
  const name=input.name.trim();if(!name)throw Error('Component name is required');
  const id=(input.id||name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')).trim();if(!id)throw Error('Component ID is required');
  const now=Date.now(),record:ComponentPassport={id,name,description:input.description.trim(),category:input.category.trim()||'General',status:input.status??'IDEA',priority:input.priority??'normal',version:input.version??'0.1.0',specificationUrl:input.specificationUrl?.trim()||undefined,wikiUrl:input.wikiUrl?.trim()||undefined,implementationFiles:input.implementationFiles??[],dependencies:input.dependencies??[],tags:input.tags??[],notes:input.notes,createdAt:now,updatedAt:now};
  const h:ComponentRegistryHistoryEntry={id:crypto.randomUUID(),componentId:id,action:'created',toStatus:record.status,createdAt:now},db=getDexieDb();
  await db.transaction('rw',db.componentRegistryRecords,db.componentRegistryHistory,async()=>{if(await db.componentRegistryRecords.get(id))throw Error('Component already exists: '+id);await db.componentRegistryRecords.add(record);await db.componentRegistryHistory.add(h)});
  this.bus.emit(EVENTS.COMPONENT_REGISTRY_UPDATED,{componentId:id});return record
 }
 async update(id:string,changes:Partial<Omit<ComponentPassport,'id'|'createdAt'>>):Promise<ComponentPassport>{
  const db=getDexieDb(),old=await db.componentRegistryRecords.get(id);if(!old)throw Error('Component not found: '+id);
  const next={...old,...changes,updatedAt:Date.now()},changed=!!changes.status&&changes.status!==old.status;
  const h:ComponentRegistryHistoryEntry={id:crypto.randomUUID(),componentId:id,action:changed?'status-changed':'updated',fromStatus:changed?old.status:undefined,toStatus:changed?next.status:undefined,details:changed?old.status+' → '+next.status:undefined,createdAt:next.updatedAt};
  await db.transaction('rw',db.componentRegistryRecords,db.componentRegistryHistory,async()=>{await db.componentRegistryRecords.put(next);await db.componentRegistryHistory.add(h)});
  this.bus.emit(EVENTS.COMPONENT_REGISTRY_UPDATED,{componentId:id});return next
 }
}