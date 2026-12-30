import { describe, it, expect } from 'vitest';
import { RIVAL_PHASES } from './rivalLabsConfig';

const cards = RIVAL_PHASES.flatMap(phase => phase.services);
const byKey = (key: string) => {
    const card = cards.find(item => item.key === key);
    if (!card) throw new Error(`Missing card: ${key}`);
    return card;
};

describe('Rival Labs card contracts', () => {
    it('keeps the full 155-card catalog', () => {
        expect(cards).toHaveLength(155);
        expect(new Set(cards.map(card => card.key)).size).toBe(155);
    });

    it('provides an explicit argument mapper for every catalog card', () => {
        for (const card of cards) {
            expect(card.key.trim().length, `${card.key}: key`).toBeGreaterThan(0);
            expect(card.method.trim().length, `${card.key}: method`).toBeGreaterThan(0);
            expect(card.map, `${card.key}: mapper`).toEqual(expect.any(Function));
            if (card.fields) {
                expect(card.fields.length, `${card.key}: fields`).toBeGreaterThan(0);
                expect(card.mapFields, `${card.key}: field mapper`).toEqual(expect.any(Function));
            }
            expect(['none', 'a', 'ab']).toContain(card.args);
        }
    });

    it('uses typed schemas for every audited argument mismatch', () => {
        const mismatches = [
            'swe','aider','scopedmem','flowapi','dialogue','prototype','cxf','entity','gum',
            'prompthub','n8n','make','zapier','temporal','sensor','forumplus','meter','manus',
            'a2a','dotprompt','gradio','chart','graphviz','malmo',
        ];
        for (const key of mismatches) {
            const card = byKey(key);
            expect(card.fields?.length, key).toBeGreaterThan(0);
            expect(card.mapFields, key).toEqual(expect.any(Function));
        }
    });

    it('maps multi-argument SWE and Dialogue calls without dropping required arguments', () => {
        expect(byKey('swe').mapFields?.({ path:'src/a.ts', oldText:'old', newText:'new' }))
            .toEqual(['src/a.ts','old','new']);
        expect(byKey('dialogue').mapFields?.({ botId:'bot', sessionId:'session', text:'hello' }))
            .toEqual(['bot','session','hello']);
    });

    it('maps all 24 audited signature mismatches to their implementation argument shapes', () => {
        const cases: Array<[string, Record<string, string>, unknown[]]> = [
            ['swe', {path:'src/a.ts',oldText:'old',newText:'new'}, ['src/a.ts','old','new']],
            ['aider', {path:'src/a.ts',format:'diff',payload:'patch'}, ['src/a.ts','diff','patch']],
            ['scopedmem', {scope:'session',ownerId:'u1',query:'needle',limit:'5'}, ['session','u1','needle',5]],
            ['flowapi', {token:'flow-token',input:'{"x":1}'}, ['flow-token',{x:1}]],
            ['dialogue', {botId:'bot',sessionId:'s1',text:'hello'}, ['bot','s1','hello']],
            ['prototype', {title:'Transcript',lines:'first\nsecond'}, ['Transcript',['first','second']]],
            ['cxf', {flowId:'flow',sessionId:'s1',text:'hello',params:'{"x":1}'}, ['flow','s1','hello',{x:1}]],
            ['entity', {text:'select one',values:'red,blue'}, ['select one',['red','blue']]],
            ['gum', {items:'a,b',kind:'crew',refId:'crew-1'}, [['a','b'],'crew','crew-1']],
            ['prompthub', {name:'welcome',vars:'{"user":"Ada"}',version:'2'}, ['welcome',{user:'Ada'},2]],
            ['n8n', {workflowId:'wf-1',input:'{"x":1}'}, ['wf-1',{x:1}]],
            ['make', {scenario:'{"modules":[{"id":"m1"}]}'}, [{modules:[{id:'m1'}]}]],
            ['zapier', {zapId:'zap-1',payload:'{"x":1}'}, ['zap-1',{x:1}]],
            ['temporal', {run:'{"name":"demo","steps":[{"name":"step-1"}]}'}, [{name:'demo',steps:[{name:'step-1'}]}]],
            ['sensor', {input:'{"tool":"status","args":{"scope":"all"},"intervalMs":100,"timeoutMs":1000}'}, [{tool:'status',args:{scope:'all'},intervalMs:100,timeoutMs:1000}]],
            ['forumplus', {topicId:'topic-1',question:'Choose',options:'yes,no'}, ['topic-1','Choose',['yes','no']]],
            ['meter', {name:'latency',value:'12.5'}, ['latency',12.5]],
            ['manus', {input:'{"kind":"crew","refId":"crew-1"}'}, [{kind:'crew',refId:'crew-1'}]],
            ['a2a', {agentId:'agent-1',parts:'[{"kind":"text","text":"hello"}]'}, ['agent-1',[{kind:'text',text:'hello'}]]],
            ['dotprompt', {name:'greeting',vars:'{"name":"Ada"}'}, ['greeting',{name:'Ada'}]],
            ['gradio', {interfaceId:'demo',values:'{"prompt":"hello"}'}, ['demo',{prompt:'hello'}]],
            ['chart', {kind:'line',series:'[{"label":"cpu","values":[1,2]}]'}, ['line',[{label:'cpu',values:[1,2]}]]],
            ['graphviz', {nodes:'a,b',edges:'[["a","b"]]',mode:'force'}, [['a','b'],[['a','b']],'force']],
            ['malmo', {missionId:'m1',agent:'agent-1',move:'forward'}, ['m1','agent-1','forward']],
        ];
        for (const [key, values, expected] of cases) {
            expect(byKey(key).mapFields?.(values), key).toEqual(expected);
        }
    });

    it('rejects invalid structured inputs before dispatch', () => {
        expect(() => byKey('make').mapFields?.({ scenario:'not-json' })).toThrow();
        expect(() => byKey('forumplus').mapFields?.({ topicId:'t', question:'q', options:'one' })).toThrow();
        expect(() => byKey('meter').mapFields?.({ name:'latency', value:'not-a-number' })).toThrow();
        expect(() => byKey('graphviz').mapFields?.({ nodes:'a,b', edges:'[]', mode:'random' })).toThrow();
    });

    it('labels known local demos and conditional adapters honestly', () => {
        expect(byKey('goose').behaviorNote).toMatch(/does not execute shell commands/);
        expect(byKey('pilot').behaviorNote).toMatch(/does not start an agent process/);
        expect(byKey('pi').behaviorNote).toMatch(/does not invoke a registered tool/);
        expect(byKey('tabby').behaviorNote).toMatch(/no model inference/);
        expect(byKey('warp').behaviorNote).toMatch(/no shell command is executed/);
        expect(byKey('codex').behaviorNote).toMatch(/applied=false/);
        expect(byKey('litelm').behaviorNote).toMatch(/reports unavailable/);
        expect(byKey('continue').behaviorNote).toMatch(/fallback/);
    });

    it('documents setup preconditions for stateful and simulation cards', () => {
        expect(byKey('ontology').precondition).toMatch(/Define the type/);
        expect(byKey('workqueue').precondition).toMatch(/Push a work item/);
        expect(byKey('n8n').precondition).toMatch(/Create and publish/);
        expect(byKey('bonsai').precondition).toMatch(/Register the simulation/);
        expect(byKey('worldmodel').precondition).toMatch(/Record observations/);
        expect(byKey('computer').precondition).toMatch(/approve an action ticket/);
        expect(byKey('project').method).toBe('create');
        expect(byKey('project').mapFields?.({ name: 'Demo', description: 'Test project', type: 'react' }))
            .toEqual([{ name: 'Demo', description: 'Test project', type: 'react' }]);
        expect(() => byKey('project').mapFields?.({ name: 'Demo', description: 'Test project', type: 'unknown' })).toThrow();
    });

    it('marks external and tool-execution actions for an explicit confirmation click', () => {
        for (const key of ['campaign','integrations','bedrock','assistant','agentforce','employee','codeagent','gum','swe','aider','computer5','computer','codeexec','n8n','make','zapier','temporal','reflexion','sensor','manus','a2a','livebridge','mcpdeep','dynwf','gpe']) {
            expect(byKey(key).requiresConfirmation, key).toBe(true);
        }
    });

    it('preserves optional inputs and defaults GraphViz layout mode', () => {
        expect(byKey('flowapi').mapFields?.({ token:'published-token', input:'' })).toEqual(['published-token', undefined]);
        expect(byKey('dotprompt').mapFields?.({ name:'welcome', vars:'' })).toEqual(['welcome', undefined]);
        expect(byKey('zapier').mapFields?.({ zapId:'zap-1', payload:'' })).toEqual(['zap-1', undefined]);
        expect(byKey('graphviz').mapFields?.({ nodes:'a,b', edges:'[]', mode:'' })).toEqual([['a','b'], [], 'layered']);
    });

    it('validates workflow, sensor, verification and A2A payload shapes', () => {
        expect(() => byKey('make').mapFields?.({ scenario:'{"modules":[]}' })).toThrow();
        expect(() => byKey('temporal').mapFields?.({ run:'{"name":"demo","steps":[]}' })).toThrow();
        expect(() => byKey('sensor').mapFields?.({ input:'{"args":{}}' })).toThrow();
        expect(() => byKey('manus').mapFields?.({ input:'{"kind":"crew"}' })).toThrow();
        expect(() => byKey('a2a').mapFields?.({ agentId:'agent', parts:'[{"kind":"text"}]' })).toThrow();
        expect(() => byKey('make').mapFields?.({ scenario:'{"modules":[{"id":"m1"}]}' })).not.toThrow();
        expect(() => byKey('manus').mapFields?.({ input:'{"kind":"crew","refId":"crew-1"}' })).not.toThrow();
    });

    it('exposes a read-only Campaign broadcast preview', () => {
        expect(byKey('campaign').preview).toEqual(expect.any(Function));
        expect(byKey('mcpdeep').preview).toEqual(expect.any(Function));
    });

    it('does not classify AppBuilder scaffold as a three-argument mismatch', () => {
        const card = byKey('appbuilder');
        expect(card.method).toBe('scaffold');
        expect(card.map('spec', '')).toEqual(['spec']);
    });
});
