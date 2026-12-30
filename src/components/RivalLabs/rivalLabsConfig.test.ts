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

    it('rejects invalid structured inputs before dispatch', () => {
        expect(() => byKey('make').mapFields?.({ scenario:'not-json' })).toThrow();
        expect(() => byKey('forumplus').mapFields?.({ topicId:'t', question:'q', options:'one' })).toThrow();
        expect(() => byKey('meter').mapFields?.({ name:'latency', value:'not-a-number' })).toThrow();
        expect(() => byKey('graphviz').mapFields?.({ nodes:'a,b', edges:'[]', mode:'random' })).toThrow();
        expect(() => byKey('make').mapFields?.({ scenario:'{"x":' })).toThrow();
        expect(() => byKey('gradio').mapFields?.({ interfaceId:'demo', values:'{"x":1}' })).toThrow();
        expect(() => byKey('temporal').mapFields?.({ run:'{"name":"demo","steps":[]}' })).toThrow();
        expect(() => byKey('manus').mapFields?.({ input:'{"kind":"crew"}' })).toThrow();
        expect(() => byKey('sensor').mapFields?.({ input:'{"args":{}}' })).toThrow();
        expect(() => byKey('a2a').mapFields?.({ agentId:'agent', parts:'[{"kind":"text"}]' })).toThrow();
    });

    it('requires review for high-impact cards and previews Campaign targets', () => {
        for (const key of ['integrations','bedrock','agentforce','campaign','employee','assistant','gum',
            'computer5','computer','codeexec','n8n','make','zapier','temporal','sensor','voice',
            'reflexion','manus','a2a','livebridge','mcpdeep','dynwf','gpe']) {
            expect(byKey(key).requiresApproval, key).toBe(true);
        }
        expect(byKey('campaign').preview).toEqual(expect.any(Function));
    });

    it('preserves optional adapter inputs and defaults GraphViz layout mode', () => {
        expect(byKey('flowapi').mapFields?.({ token:'published-token', input:'' })).toEqual(['published-token', undefined]);
        expect(byKey('dotprompt').mapFields?.({ name:'welcome', vars:'' })).toEqual(['welcome', undefined]);
        expect(byKey('zapier').mapFields?.({ zapId:'zap-1', payload:'' })).toEqual(['zap-1', undefined]);
        expect(byKey('graphviz').mapFields?.({ nodes:'a,b', edges:'[]', mode:'' })).toEqual([['a','b'], [], 'layered']);
    });

    it('does not classify AppBuilder scaffold as a three-argument mismatch', () => {
        const card = byKey('appbuilder');
        expect(card.method).toBe('scaffold');
        expect(card.map('spec', '')).toEqual(['spec']);
    });
});
