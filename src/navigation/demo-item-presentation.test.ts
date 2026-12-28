import { describe, expect, it } from 'vitest';
import { buildDemoNavigation } from './demo-navigation';
import { getCuratedDemoItemIds, getDemoItemPresentation } from './demo-item-presentation';

describe('public Demo item presentation status', () => {
 const items=buildDemoNavigation().flatMap((workspace)=>workspace.tabs.flatMap((tab)=>tab.items));
 it('assigns a safe presentation status and non-empty copy to every navigation item',()=>{
  expect(items).toHaveLength(282);expect(new Set(items.map((item)=>item.id)).size).toBe(items.length);
  for(const item of items){const p=getDemoItemPresentation(item);expect(p.label.length).toBeGreaterThan(0);expect(p.description.length).toBeGreaterThan(20);}
 });
 it('provides feature-specific descriptions for the reviewed route subset',()=>{
  const reviewed=getCuratedDemoItemIds();expect(reviewed).toHaveLength(77);
  for(const id of reviewed){const item=items.find((entry)=>entry.id===id);expect(item).toBeDefined();expect(getDemoItemPresentation(item!).description.length).toBeGreaterThan(35);}
 });
 it('covers project work, task execution and communication surfaces in the reviewed set',()=>{
  const reviewed=new Set(getCuratedDemoItemIds());
  for(const id of ['projects','bookmarks','scratchpad','files','sop','run-queue','issues','runs','agent-tasks','workflows','batch','forum','room','channels','group-chat','chat','chat-sessions','session-hub']) expect(reviewed.has(id)).toBe(true);
 });
 it('covers debate and reasoning surfaces in the reviewed set',()=>{
  const reviewed=new Set(getCuratedDemoItemIds());
  for(const id of ['synthesis','debate-workspace','debate-tournament','audience','argument-graph','strategy-builder','debate-analysis','debate-history','debates-manager','topics','debate-templates','debate-quality','quality-impact','experimental','steelman','bayesian-judge','blind-eval','credibility','entanglement','anchoring','belief-mining','expert-witness','rhetoric','bias-profiler','incentive-detector']) expect(reviewed.has(id)).toBe(true);
 });
 it('covers graph, research and cognitive inspection surfaces in the reviewed set',()=>{
  const reviewed=new Set(getCuratedDemoItemIds());
  for(const id of ['ai-graph-builder','topic-graph','nav-graph','universal-graph','junctions','knowledge-gap-discovery','research-cockpit','lenses','exceptions','defect-map']) expect(reviewed.has(id)).toBe(true);
 });
 it('marks Wiki and component passports as curated read-only content',()=>{
  expect(getDemoItemPresentation({id:'wiki',path:null,kind:'static-route'}).status).toBe('curated-read-only');
  expect(getDemoItemPresentation({id:'component-registry',path:null,kind:'component-passport'}).status).toBe('curated-read-only');
 });
 it('marks plugin catalog disabled, not operational',()=>{
  const result=getDemoItemPresentation({id:'plugin:catalog',path:null,kind:'plugin-placeholder'});
  expect(result.status).toBe('disabled-placeholder');expect(result.label).toContain('catalog');
 });
 it('keeps routes and generated techniques informational',()=>{
  expect(getDemoItemPresentation({id:'assistant',path:'/assistant',kind:'static-route'}).status).toBe('local-only-info');
  expect(getDemoItemPresentation({id:'cross-examination',path:null,kind:'generated-technique'}).status).toBe('local-only-info');
 });
});
