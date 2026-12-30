/**
 * Rival Labs workbench — one representative operation per card (phases G–Z).
 *
 * Simple operations use compact text inputs; complex signatures use explicit
 * field schemas, structured JSON validation and typed argument mappers.
 * Side-effect and tool-execution cards require a deliberate confirmation.
 * The panel remains a probe/workbench surface, not a second orchestrator.
 */
import * as S from '../../kernel/instances/services-extras';
import { RivalInputValidationError } from './rivalInputValidationError';
export { RivalInputValidationError } from './rivalInputValidationError';

export type CardArgs = 'none' | 'a' | 'ab';

export interface RivalInputField {
    key: string;
    label: string;
    multiline?: boolean;
    placeholder?: string;
}
export interface RivalServiceDef {
    key: string;
    title: string;
    svc: unknown;
    method: string;
    args: CardArgs;
    map: (a: string, b: string) => unknown[];
    run?: (a: string, b: string) => Promise<unknown>;
    fields?: RivalInputField[];
    mapFields?: (values: Record<string, string>) => unknown[];
    requiresConfirmation?: boolean;
    preview?: (a: string, b: string, values: Record<string, string>) => Promise<unknown>;
    precondition?: string;
    behaviorNote?: string;
}

export interface RivalPhaseDef {
    id: 'g' | 'h' | 'i' | 'j' | 'k' | 'l' | 'm' | 'n' | 'p' | 'q' | 'r' | 't' | 'v' | 'w' | 'x' | 'y' | 'z';
    services: RivalServiceDef[];
}

const A = (fn: (a: string, b: string) => unknown[]): ((a: string, b: string) => unknown[]) => fn;
const csv = (s: string): string[] =>
    s.split(',').map((x) => x.trim()).filter(Boolean);
const lines = (s: string): string[] =>
    s.split('\n').map((x) => x.trim()).filter(Boolean);
const pairsRecord = (s: string): Record<string, number> => {
    const out: Record<string, number> = {};
    for (const part of s.split(',')) {
        const i = part.indexOf(':');
        if (i < 0) continue;
        const k = part.slice(0, i).trim();
        const v = Number(part.slice(i + 1).trim());
        if (k && Number.isFinite(v)) out[k] = v;
    }
    return out;
};
const one = (a: string): unknown[] => [a];
const two = (a: string, b: string): unknown[] => [a, b];
const none = (): unknown[] => [];
const parseJson = (raw: string): unknown => {
    try { return JSON.parse(raw) as unknown; }
    catch { throw new RivalInputValidationError('Expected valid JSON input'); }
};
const jsonObject = (raw: string): Record<string, unknown> => {
    const value = parseJson(raw);
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new RivalInputValidationError('Expected a JSON object');
    return value as Record<string, unknown>;
};
const jsonArray = <T = unknown>(raw: string): T[] => {
    const value = parseJson(raw);
    if (!Array.isArray(value)) throw new RivalInputValidationError('Expected a JSON array');
    return value as T[];
};
const jsonStringMap = (raw: string): Record<string, string> => {
    const value = jsonObject(raw);
    if (Object.values(value).some(item => typeof item !== 'string')) throw new RivalInputValidationError('Expected all JSON object values to be strings');
    return value as Record<string, string>;
};
const required = (values: Record<string, string>, key: string): string => {
    const value = (values[key] ?? '').trim();
    if (!value) throw new RivalInputValidationError(`Required field: ${key}`);
    return value;
};
const optionalNumber = (values: Record<string, string>, key: string): number | undefined => {
    const raw = (values[key] ?? '').trim();
    if (!raw) return undefined;
    const value = Number(raw);
    if (!Number.isFinite(value)) throw new RivalInputValidationError(`Expected a number for ${key}`);
    return value;
};
const makeScenario = (raw: string): Record<string, unknown> => {
    const input = jsonObject(raw);
    if (!Array.isArray(input.modules) || input.modules.length === 0) throw new RivalInputValidationError('Scenario needs a non-empty modules array');
    if (input.modules.some(module => !module || typeof module !== 'object' || typeof (module as Record<string, unknown>).id !== 'string')) {
        throw new RivalInputValidationError('Each scenario module needs a string id');
    }
    if (input.initial !== undefined && (!input.initial || typeof input.initial !== 'object' || Array.isArray(input.initial))) {
        throw new RivalInputValidationError('Scenario initial state must be a JSON object');
    }
    return input;
};
const temporalRun = (raw: string): Record<string, unknown> => {
    const input = jsonObject(raw);
    if (typeof input.name !== 'string' || !input.name.trim()) throw new RivalInputValidationError('Run definition needs a name');
    if (!Array.isArray(input.steps) || input.steps.length === 0) throw new RivalInputValidationError('Run definition needs a non-empty steps array');
    if (input.steps.some(step => !step || typeof step !== 'object' || typeof (step as Record<string, unknown>).name !== 'string')) {
        throw new RivalInputValidationError('Each run step needs a name');
    }
    return input;
};
const manusInput = (raw: string): Record<string, unknown> => {
    const input = jsonObject(raw);
    if (input.kind !== 'crew' && input.kind !== 'graph') throw new RivalInputValidationError('Verification kind must be crew or graph');
    if (typeof input.refId !== 'string' || !input.refId.trim()) throw new RivalInputValidationError('Verification request needs a refId');
    if (input.rubric !== undefined && typeof input.rubric !== 'string') throw new RivalInputValidationError('Rubric must be a string');
    if (input.maxFixes !== undefined && (typeof input.maxFixes !== 'number' || !Number.isFinite(input.maxFixes))) throw new RivalInputValidationError('maxFixes must be numeric');
    return input;
};
const sensorInput = (raw: string): Record<string, unknown> => {
    const input = jsonObject(raw);
    if (typeof input.tool !== 'string' || !input.tool.trim()) throw new RivalInputValidationError('Sensor input needs a tool name');
    if (input.args !== undefined && (!input.args || typeof input.args !== 'object' || Array.isArray(input.args))) throw new RivalInputValidationError('Sensor args must be a JSON object');
    for (const key of ['intervalMs', 'timeoutMs']) {
        const value = input[key];
        if (value !== undefined && (typeof value !== 'number' || !Number.isFinite(value))) throw new RivalInputValidationError(`Sensor ${key} must be numeric`);
    }
    return input;
};
const a2aParts = (raw: string): Array<Record<string, unknown>> => {
    const parts = jsonArray<Record<string, unknown>>(raw);
    if (parts.length === 0) throw new RivalInputValidationError('A2A task needs at least one part');
    for (const part of parts) {
        if (!part || !['text', 'data', 'file'].includes(String(part.kind))) throw new RivalInputValidationError('A2A part kind must be text, data, or file');
        if (part.kind === 'text' && typeof part.text !== 'string') throw new RivalInputValidationError('Text A2A parts need text');
        if (part.kind === 'data' && (!part.data || typeof part.data !== 'object' || Array.isArray(part.data))) throw new RivalInputValidationError('Data A2A parts need a data object');
        if (part.kind === 'file' && typeof part.uri !== 'string') throw new RivalInputValidationError('File A2A parts need a URI');
    }
    return parts;
};
function typedDef(
    key: string, title: string, svc: unknown, method: string,
    fields: RivalInputField[], mapFields: (values: Record<string, string>) => unknown[],
): RivalServiceDef {
    return { ...def(key, title, svc, method, 'none'), fields, mapFields };
}

function def(
    key: string,
    title: string,
    svc: unknown,
    method: string,
    args: CardArgs,
    map: (a: string, b: string) => unknown[] = none,
    run?: (a: string, b: string) => Promise<unknown>,
): RivalServiceDef {
    return { key, title, svc, method, args, map, run };
}

export const RIVAL_PHASES: RivalPhaseDef[] = [
    {
        id: 'g',
        services: [
            def('react', 'ReAct', S.reactService, 'run', 'a', A(one)),
            def('loader', 'Loader', S.loaderService, 'loadText', 'ab', A(two)),
            def('rag', 'RAG', S.ragService, 'answer', 'ab', A((a, b) => [a, b ? Number(b) || 2 : 2])),
            def('runtime', 'Runtime', S.runtimeService, 'startRun', 'a', A(one)),
            typedDef('swe', 'SWE', S.sweService, 'edit', [{key:'path',label:'File path'},{key:'oldText',label:'Existing text',multiline:true},{key:'newText',label:'Replacement text',multiline:true}], v => [required(v,'path'),required(v,'oldText'),required(v,'newText')]),
            typedDef('aider', 'Aider', S.aiderService, 'applyEdit', [{key:'path',label:'File path'},{key:'format',label:'Format: whole or diff',placeholder:'whole'},{key:'payload',label:'Edit payload',multiline:true}], v => { const format=required(v,'format'); if(format!=='whole'&&format!=='diff') throw new RivalInputValidationError('Format must be whole or diff'); return [required(v,'path'),format,required(v,'payload')]; }),
            def('modes', 'Modes', S.modesService, 'switchMode', 'a', A(one)),
            typedDef('scopedmem','ScopedMem',S.scopedMemService,'search',[{key:'scope',label:'Scope'},{key:'ownerId',label:'Owner ID'},{key:'query',label:'Search query'},{key:'limit',label:'Limit (optional)'}],v=>[required(v,'scope'),required(v,'ownerId'),required(v,'query'),optionalNumber(v,'limit')]),
            typedDef('integrations','Integrations',S.integrationsService,'fireTrigger',[{key:'app',label:'Connected app'},{key:'trigger',label:'Trigger'},{key:'payload',label:'Payload JSON (optional)',multiline:true}],v=>[required(v,'app'),required(v,'trigger'),v.payload?.trim()?jsonObject(v.payload):undefined]),
            def('character', 'Character', S.characterService, 'routeFromClient', 'ab', A(two)),
        ],
    },
    {
        id: 'h',
        services: [
            def('reasoning', 'Reasoning', S.reasoningService, 'think', 'a', A(one)),
            def('sessionstate', 'SessionState', S.sessionStateService, 'runLoop', 'a', A(one)),
            def('dataset', 'Dataset', S.datasetService, 'query', 'ab', A(two)),
            typedDef('flowapi','FlowApi',S.flowApiService,'invoke',[{key:'token',label:'Published flow token'},{key:'input',label:'Input JSON object',multiline:true}],v=>[required(v,'token'),v.input?.trim()?jsonObject(v.input):undefined]),
            def('docstore', 'DocStore', S.docStoreService, 'ask', 'ab', A(two)),
            def('typedagent', 'TypedAgent', S.typedAgentService, 'runAgent', 'ab', A(two)),
            def('codeplan', 'CodePlan', S.codePlanService, 'planAndRun', 'a', A(one)),
            typedDef('dialogue','Dialogue',S.dialogueService,'handleMessage',[{key:'botId',label:'Bot ID'},{key:'sessionId',label:'Session ID'},{key:'text',label:'Message',multiline:true}],v=>[required(v,'botId'),required(v,'sessionId'),required(v,'text')]),
            def('botrouter', 'BotRouter', S.botRouterService, 'route', 'ab', A((a, b) => [csv(a), b || 'default'])),
            typedDef('prototype','Prototype',S.prototypeService,'exportTranscript',[{key:'title',label:'Transcript title'},{key:'lines',label:'Transcript lines (one per line)',multiline:true}],v=>[required(v,'title'),lines(required(v,'lines'))]),
        ],
    },
    {
        id: 'i',
        services: [
            def('copilot', 'Copilot', S.copilotService, 'handleMessage', 'ab', A(two)),
            typedDef('bedrock','Bedrock',S.bedrockService,'callAction',[{key:'groupId',label:'Action group ID'},{key:'tool',label:'Tool name'},{key:'args',label:'Tool arguments JSON (optional)',multiline:true}],v=>[required(v,'groupId'),required(v,'tool'),v.args?.trim()?jsonObject(v.args):undefined]),
            typedDef('cxf','CXF',S.cxfService,'handleMessage',[{key:'flowId',label:'Flow ID'},{key:'sessionId',label:'Session ID'},{key:'text',label:'Message'},{key:'params',label:'Parameters JSON (optional)',multiline:true}],v=>[required(v,'flowId'),required(v,'sessionId'),required(v,'text'),v.params?.trim()?jsonObject(v.params):undefined]),
            def('agentforce', 'Agentforce', S.agentforceService, 'run', 'ab', A(two)),
            typedDef('entity','Entity',S.entityService,'extractList',[{key:'text',label:'Text',multiline:true},{key:'values',label:'Allowed values (comma-separated)'}],v=>[required(v,'text'),csv(required(v,'values'))]),
            def('kore', 'Kore', S.koreService, 'sendMessage', 'ab', A(two)),
            def('campaign', 'Campaign', S.campaignService, 'broadcast', 'a', A(one)),
            def('employee', 'Employee', S.employeeService, 'runOnTrigger', 'ab', A(two)),
            def('codeagent', 'CodeAgent', S.codeAgentService, 'run', 'a', A(one)),
            def('assistant', 'Assistant', S.assistantService, 'chat', 'ab', A(two)),
            typedDef('gum','Gum',S.gumService,'forEach',[{key:'items',label:'Items (comma-separated)'},{key:'kind',label:'Kind: crew or graph'},{key:'refId',label:'Crew / graph ID'}],v=>{const kind=required(v,'kind');if(kind!=='crew'&&kind!=='graph')throw new RivalInputValidationError('Kind must be crew or graph');return[csv(required(v,'items')),kind,required(v,'refId')];}),
        ],
    },
    {
        id: 'j',
        services: [
            def('appbuilder', 'AppBuilder', S.appBuilderService, 'scaffold', 'a', A(one)),
            def('ide', 'IDE', S.ideService, 'askCodebase', 'a', A(one)),
            typedDef('prompthub','PromptHub',S.promptHubService,'render',[{key:'name',label:'Published prompt name'},{key:'vars',label:'Variables JSON object',multiline:true},{key:'version',label:'Version (optional)'}],v=>[required(v,'name'),v.vars?.trim()?jsonStringMap(v.vars):undefined,optionalNumber(v,'version')]),
            def('ontology', 'Ontology', S.ontologyService, 'runAction', 'ab', A(two)),
            def('acl', 'ACL', S.aclService, 'searchScoped', 'ab', A(two)),
            def('workqueue', 'WorkQueue', S.workQueueService, 'claim', 'a', A(one)),
            def('writer', 'Writer', S.writerService, 'check', 'a', A(one)),
            typedDef('computer5','Computer',S.computerService,'act',[{key:'ticketId',label:'Approved action ticket ID'},{key:'action',label:'Action'},{key:'args',label:'Action parameters JSON (optional)',multiline:true}],v=>[required(v,'ticketId'),required(v,'action'),v.args?.trim()?jsonObject(v.args):undefined]),
            def('search', 'Search', S.searchService, 'search', 'ab', A((a, b) => [a, b ? Number(b) || 10 : 10])),
            def('codeexec', 'CodeExec', S.codeExecService, 'submit', 'ab', A(two)),
        ],
    },
    {
        id: 'k',
        services: [
            typedDef('n8n','N8N',S.n8nService,'run',[{key:'workflowId',label:'Existing workflow ID'},{key:'input',label:'Workflow input JSON (optional)',multiline:true}],v=>[required(v,'workflowId'),v.input?.trim()?jsonObject(v.input):undefined]),
            typedDef('make','Make',S.makeService,'runScenario',[{key:'scenario',label:'Scenario JSON object',multiline:true}],v=>[makeScenario(required(v,'scenario'))]),
            typedDef('zapier','Zapier',S.zapierService,'fire',[{key:'zapId',label:'Existing Zap ID'},{key:'payload',label:'Payload JSON object',multiline:true}],v=>[required(v,'zapId'),v.payload?.trim()?jsonObject(v.payload):undefined]),
            typedDef('temporal','Temporal',S.temporalService,'startRun',[{key:'run',label:'Run definition JSON object',multiline:true}],v=>[temporalRun(required(v,'run'))]),
            def('asset', 'Asset', S.assetService, 'materialize', 'a', A(one)),
            typedDef('sensor','Sensor',S.sensorService,'poke',[{key:'input',label:'Sensor input JSON object',multiline:true}],v=>[sensorInput(required(v,'input'))]),
            def('voice', 'Voice', S.voiceService, 'startCall', 'ab', A(two)),
            def('support', 'Support', S.supportService, 'botDraft', 'a', A(one)),
            def('verify', 'Verify', S.verifyService, 'verifiedAnswer', 'a', A(one)),
            def('deck', 'Deck', S.deckService, 'buildDeck', 'ab', A((a, b) => [a, b ? Number(b) || 8 : 8])),
        ],
    },
    {
        id: 'l',
        services: [
            def('format', 'Format', S.formatService, 'run', 'ab', A(two)),
            def('argtech', 'ArgTech', S.argTechService, 'mineClaims', 'a', A(one)),
        ],
    },
    {
        id: 'm',
        services: [
            typedDef('forumplus','ForumPlus',S.forumPlusService,'createPoll',[{key:'topicId',label:'Topic ID'},{key:'question',label:'Question'},{key:'options',label:'Poll options (comma-separated)'}],v=>{const options=csv(required(v,'options'));if(options.length<2)throw new RivalInputValidationError('Provide at least two poll options');return[required(v,'topicId'),required(v,'question'),options];}),
            def('decision', 'Decision', S.decisionService, 'propose', 'a', A(one)),
            def('polis', 'Polis', S.polisService, 'consensus', 'a', A(one)),
            def('reflexion', 'Reflexion', S.reflexionService, 'run', 'a', A(one)),
            def('tot', 'Tree-of-Thought', S.totService, 'search', 'a', A(one)),
            def('selfcon', 'SelfConsistency', S.selfConService, 'sample', 'a', A(one)),
            def('soar', 'SOAR', S.soarService, 'cycle', 'none'),
            def('atom', 'Atom', S.atomService, 'deduce', 'a', A(one)),
            typedDef('meter','Meter',S.meterService,'gauge',[{key:'name',label:'Metric name'},{key:'value',label:'Numeric value'}],v=>{const value=Number(required(v,'value'));if(!Number.isFinite(value))throw new RivalInputValidationError('Value must be numeric');return[required(v,'name'),value];}),
            def('errinbox', 'ErrorInbox', S.errInboxService, 'capture', 'a', A(one)),
        ],
    },
    {
        id: 'n',
        services: [
            def('openclaw', 'OpenClaw', S.openClawService, 'importSoul', 'a', A(one)),
            def('dsh', 'DSH', S.dshService, 'spawnSubagent', 'a', A(one)),
            typedDef('manus','Manus',S.manusService,'runVerified',[{key:'input',label:'Verification request JSON object',multiline:true}],v=>[manusInput(required(v,'input'))]),
            def('genspark', 'Genspark', S.gensparkService, 'fanout', 'a', A(one)),
        ],
    },
    {
        id: 'p',
        services: [
            typedDef('a2a','A2A-Spec',S.a2aSpecService,'submitTask',[{key:'agentId',label:'Agent ID'},{key:'parts',label:'A2A parts JSON array',multiline:true}],v=>[required(v,'agentId'),a2aParts(required(v,'parts'))]),
            def('cachereg', 'CacheRegistry', S.cacheRegistryService, 'create', 'ab', A(two)),
            typedDef('dotprompt','Dotprompt',S.dotpromptService,'render',[{key:'name',label:'Defined prompt name'},{key:'vars',label:'Variables JSON object',multiline:true}],v=>[required(v,'name'),v.vars?.trim()?jsonStringMap(v.vars):undefined]),
            def('notebook', 'Notebook', S.notebookService, 'askNotebook', 'ab', A(two)),
            def('livebridge', 'LiveBridge', S.liveBridgeService, 'bargeIn', 'ab', A(two)),
            def('assist', 'Assist', S.assistService, 'smartReplies', 'a', A(one)),
            def('vertex', 'VertexSearch', S.vertexSearchService, 'answer', 'ab', A(two)),
            def('deepres', 'DeepResearch', S.deepResearchService, 'run', 'a', A(one)),
            def('quota', 'QuotaGuard', S.quotaGuardService, 'check', 'a', A(one)),
            def('studiopack', 'StudioPack', S.studioPackService, 'translate', 'ab', A(two)),
        ],
    },
    {
        id: 'q',
        services: [
            def('netlogo', 'NetLogo', S.netLogoService, 'tick', 'ab', A((a, b) => [a, b ? Number(b) || 10 : 10])),
            def('mesa', 'Mesa', S.mesaService, 'step', 'ab', A((a, b) => [a, b ? Number(b) || 10 : 10])),
            def('bonsai', 'Bonsai', S.bonsaiService, 'train', 'ab', A((a, b) => [a, b ? Number(b) || 100 : 100])),
            def('chainlit', 'Chainlit', S.chainlitService, 'startRun', 'a', A(one)),
            typedDef('gradio','Gradio',S.gradioService,'predict',[{key:'interfaceId',label:'Interface ID'},{key:'values',label:'Values JSON object',multiline:true}],v=>[required(v,'interfaceId'),jsonStringMap(required(v,'values'))]),
            typedDef('chart','Chart',S.chartService,'spec',[{key:'kind',label:'Chart kind: line, bar, pie, or scatter'},{key:'series',label:'Series JSON array',multiline:true}],v=>{const kind=required(v,'kind');if(!['line','bar','pie','scatter'].includes(kind))throw new RivalInputValidationError('Chart kind must be line, bar, pie, or scatter');const series=jsonArray<{label:string;values:number[]}>(required(v,'series'));if(series.some(s=>!s||typeof s.label!=='string'||!Array.isArray(s.values)||s.values.some(n=>typeof n!=='number'||!Number.isFinite(n))))throw new RivalInputValidationError('Each series needs a label and numeric values array');return[kind,series];}),
            typedDef('graphviz','GraphViz',S.graphVizService,'layout',[{key:'nodes',label:'Nodes (comma-separated)'},{key:'edges',label:'Edge pairs JSON array',multiline:true},{key:'mode',label:'Layout mode (optional: layered or force)'}],v=>{const edges=jsonArray<[string,string]>(required(v,'edges'));if(edges.some(e=>!Array.isArray(e)||e.length!==2||e.some(n=>typeof n!=='string')))throw new RivalInputValidationError('Each edge must be a two-item string array');const mode=(v.mode??'').trim()||'layered';if(mode!=='layered'&&mode!=='force')throw new RivalInputValidationError('Mode must be layered or force');return[csv(required(v,'nodes')),edges,mode];}),
            typedDef('malmo','Malmo',S.malmoService,'act',[{key:'missionId',label:'Mission ID'},{key:'agent',label:'Agent'},{key:'move',label:'Move'}],v=>[required(v,'missionId'),required(v,'agent'),required(v,'move')]),
            def('gym', 'Gym', S.gymService, 'step', 'ab', A(two)),
        ],
    },
    {
        id: 'r',
        services: [
            def('constit', 'Constitutional', S.constitutionalService, 'critique', 'a', A(one)),
            def('voyager', 'Voyager', S.voyagerService, 'step', 'none'),
            def('smallville', 'Smallville', S.smallvilleService, 'reflect', 'a', A(one)),
            def('alphacode', 'AlphaCode', S.alphaCodeService, 'generate', 'a', A(one)),
            def('worldmodel', 'WorldModel', S.worldModelService, 'predict', 'ab', A(two)),
            def('neuro', 'NeuroSymbolic', S.neuroSymbolicService, 'query', 'ab', A(two)),
            def('swarm', 'Swarm', S.swarmService, 'pso', 'a', A(one)),
            def('alife', 'ALife', S.alifeService, 'tick', 'none'),
            def('curiosity', 'Curiosity', S.curiosityService, 'pickAction', 'ab', A((a, b) => [a, csv(b)])),
            def('quantum', 'QuantumDeep', S.quantumDeepService, 'defineQubo', 'a', A((a) => [csv(a), []])),
        ],
    },
    {
        id: 't',
        services: [
            def('claudecode', 'ClaudeCode', S.claudeCodeService, 'proposePlan', 'a', A(one)),
            def('mcpdeep', 'MCP-Deep', S.mcpDeepService, 'connectAll', 'none'),
            typedDef('computer','Computer+',S.computerService,'act',[{key:'ticketId',label:'Approved action ticket ID'},{key:'action',label:'Action'},{key:'args',label:'Action parameters JSON (optional)',multiline:true}],v=>[required(v,'ticketId'),required(v,'action'),v.args?.trim()?jsonObject(v.args):undefined]),
            def('files', 'FilesApi', S.filesApiService, 'list', 'none'),
            def('cache', 'CacheControl', S.cacheControlService, 'stats', 'none'),
            typedDef('project', 'Project', S.projectManagerService, 'create', [
                { key: 'name', label: 'Project name' },
                { key: 'description', label: 'Description' },
                { key: 'type', label: 'Project type (website, python, node, react, data, automation)' },
            ], v => {
                const type = required(v, 'type');
                const allowed = ['website', 'python', 'node', 'react', 'data', 'automation'];
                if (!allowed.includes(type)) throw new RivalInputValidationError(`Project type must be one of: ${allowed.join(', ')}`);
                return [{ name: required(v, 'name'), description: required(v, 'description'), type }];
            }),
            def('dynwf', 'DynamicWorkflow', S.dynamicWorkflowService, 'run', 'a', A((a) => [lines(a)])),
            def(
                'routine',
                'Routine',
                S.routineService,
                'define',
                'ab',
                A((a, b) => [a || 'demo', { kind: 'api', spec: b || 'manual' }, [a || 'demo']]),
            ),
            def('agentview', 'AgentView', S.agentViewService, 'sessions', 'none'),
        ],
    },
    {
        id: 'v',
        services: [
            def('sci', 'SciAgents', S.sciAgentsService, 'hypothesize', 'a', A(one)),
            def('sparks', 'Sparks', S.sparksService, 'cycle', 'a', A(one)),
            def('aisci', 'AI-Scientist', S.aiScientistService, 'runNext', 'none'),
            def('latent', 'LAteNT', S.latentService, 'synthesize', 'none'),
            def('eight', '8-Stage', S.eightStageService, 'run', 'a', A(one)),
            def('cognitae', 'Cognitae', S.cognitaeService, 'run', 'a', A(one)),
            def('cogteam', 'CogTeam', S.cogTeamService, 'run', 'a', A(one)),
            def('syn', 'Syn', S.synService, 'sleep', 'none'),
            def('helix', 'Helix', S.helixService, 'gaps', 'none'),
            def('ideator', 'Ideator', S.ideatorService2, 'testDialogues', 'a', A(one)),
        ],
    },
    {
        id: 'w',
        services: [
            def('rck', 'RCK', S.rckService, 'bind', 'ab', A(two)),
            def('cognee', 'Cognee', S.cogneeService, 'recall', 'a', A(one)),
            def('metan', 'Metan', S.metanService, 'buildHierarchy', 'a', A(one)),
            def('concepts', 'Concepts', S.conceptsService, 'compose', 'ab', A(two)),
            def('secondbrain', 'SecondBrain', S.secondBrainService, 'run', 'a', A(one)),
            def('storm', 'STORM', S.stormService2, 'research', 'a', A(one)),
            def('bb', 'Blackboard', S.blackboardService2, 'tick', 'none'),
            def('metactrl', 'MetaCtrl', S.metaControllerService2, 'pick', 'a', A(one)),
            def('dolores', 'DOLORES', S.doloresService2, 'trace', 'none'),
            def('episteme', 'Episteme', S.epistemeService2, 'sync', 'ab', A(two)),
        ],
    },
    {
        id: 'x',
        services: [
            def('metakb', 'Meta-KB', S.metaKbService, 'query', 'a', A(one)),
            def('researchos', 'Research-OS', S.researchOsService, 'createFolder', 'a', A(one)),
            def('deep2', 'DeepResearch-2', S.deepResearch2Service, 'run', 'a', A(one)),
            def('darwin', 'Darwin', S.darwinService, 'evolve', 'a', A(one)),
            def('qyvaria', 'Qyvaria', S.qyvariaService, 'query', 'a', A(one)),
            def('parliament', 'Parliamentary', S.parliamentaryService, 'run', 'a', A(one)),
            def('policy', 'PolicyDebate', S.policyDebateService, 'run', 'ab', A(two)),
            def('socratic', 'Socratic', S.socraticService2, 'discuss', 'a', A(one)),
            def('fishbowl', 'Fishbowl', S.fishbowlService, 'rotate', 'a', A(one)),
            def('delphi', 'Delphi', S.delphiService, 'round', 'a', A((a) => [pairsRecord(a)])),
        ],
    },
    {
        id: 'y',
        services: [
            def('pi', 'Pi Toolkit', S.piService, 'dispatch', 'a', A(one), async (a) => {
                const svc = S.piService as unknown as {
                    registerTool(name: string): Promise<void>;
                    dispatch(tool: string): Promise<string>;
                };
                const name = a.trim() || 'demo-tool';
                await svc.registerTool(name);
                return svc.dispatch(name);
            }),
            def('zed', 'Zed', S.zedService, 'openBuffer', 'ab', A(two)),
            def('warp', 'Warp', S.warpService, 'block', 'a', A(one)),
            def('gpe', 'gpt-engineer', S.gptEngineerService, 'run', 'a', A(one)),
            def('goose', 'Goose', S.gooseService, 'runRecipe', 'ab', A((a) => [a]), async (a, b) => {
                const svc = S.gooseService as unknown as {
                    recipe(name: string, steps: string[]): Promise<string>;
                    runRecipe(name: string): Promise<string>;
                };
                const name = a.trim() || 'demo-recipe';
                await svc.recipe(name, [b.trim() || 'step']);
                return svc.runRecipe(name);
            }),
            def('continue', 'Continue', S.continueService, 'chat', 'a', A(one)),
            def('tabby', 'Tabby', S.tabbyService, 'complete', 'a', A(one)),
            def('pilot', 'gpt-pilot', S.gptPilotService, 'launch', 'a', A(one)),
            def('void', 'Void', S.voidService, 'session', 'a', A(one)),
            def('crush', 'Crush', S.crushService, 'pretty', 'a', A(one)),
            def('whale', 'CodeWhale', S.codeWhaleService, 'cargoCheck', 'none'),
        ],
    },
    {
        id: 'z',
        services: [
            def('codex', 'Codex', S.codexService, 'prompt', 'a', A(one)),
            def('geminicli', 'GeminiCLI', S.geminiCliService, 'chat', 'a', A(one)),
            def('kilo', 'Kilo', S.kiloService, 'fanout', 'a', A(one)),
            def('interp', 'Interpreter', S.interpreterService, 'exec', 'a', A(one)),
            def('miniswe', 'Mini-SWE', S.miniSweService, 'solve', 'a', A(one)),
            def('helicone', 'Helicone', S.heliconeService, 'hits', 'none'),
            def('portkey', 'Portkey', S.portkeyService, 'route', 'a', A(one)),
            def('litelm', 'LiteLLM', S.liteLlmService, 'proxy', 'ab', A(two)),
            def('langfuse', 'Langfuse', S.langfuseService, 'eval', 'a', A(one)),
        ],
    },
];

// Honest capability notes for adapters whose behavior is narrower than their product name suggests.
const CARD_BEHAVIOR_NOTES: Record<string, string> = {
    goose: 'Recipe playback returns stored steps; it does not execute shell commands.',
    pilot: 'Launch creates a local project-phase record; it does not start an agent process.',
    pi: 'Dispatch returns formatted text; it does not invoke a registered tool.',
    tabby: 'Completion returns a prefix/marker placeholder; no model inference is performed.',
    warp: 'Block stores synthetic output; no shell command is executed.',
    codex: 'Stores a proposed diff and reports applied=false; no file patch is applied.',
    void: 'Creates a local session record; it does not run the assist loop.',
    researchos: 'Creates local workspace state; it is not a remote research platform.',
    qyvaria: 'Queries local graph state; it is not an external multi-agent service.',
    fishbowl: 'Rotates local discussion state; it does not simulate an external participant network.',
    policy: 'Produces a structured pros/cons template; it is not a live policy debate.',
    parliament: 'Uses local mock party data; it is not a live deliberation session.',
    darwin: 'Uses local heuristic/random evolution; it is not a biological simulation.',
    litelm: 'Requires a configured upstream provider; otherwise it reports unavailable.',
    gpe: 'May use configured LLM/tool services; generated output alone does not prove files were written.',
    continue: 'Uses LLM/ToolRunner only when configured; fallback output must be treated as fallback.',
    geminicli: 'Uses the configured model/tool runtime when available; fallback output is not an execution result.',
    kilo: 'Uses configured LLM/tool services when available; fallback output is not an execution result.',
};

// Explicit setup requirements surfaced before a card can be run.
const CARD_PRECONDITIONS: Record<string, string> = {
    ontology: 'Define the type and create an instance before invoking an ontology action.',
    workqueue: 'Push a work item into the queue before attempting to claim it.',
    asset: 'Register or define the asset before materializing it.',
    n8n: 'Create and publish the workflow in the connected n8n instance first.',
    zapier: 'Create and publish the Zap in the connected Zapier account first.',
    prompthub: 'Publish the prompt template before rendering it by name.',
    dotprompt: 'Create or publish the Dotprompt template before rendering it.',
    verify: 'Submit an answer before requesting verification.',
    notebook: 'Create the notebook and add source content before querying it.',
    bonsai: 'Register the simulation and define its lesson before training.',
    gym: 'Create the environment before sending step or reset operations.',
    worldmodel: 'Record observations or history before requesting a prediction.',
    neuro: 'Seed the predicates and axioms before running a query.',
    smallville: 'Record observations and memories before requesting reflection.',
    quantum: 'Provide a non-empty QUBO problem before annealing.',
    soar: 'Seed facts and rules before starting the reasoning cycle.',
    aisci: 'Queue an idea before asking the scientist to process the next item.',
    latent: 'Add entries to the blackboard before synthesis.',
    helix: 'Add ontology terms before running gap analysis.',
    syn: 'Store memory entries before triggering the sleep/consolidation step.',
    qyvaria: 'Add nodes and edges before querying the knowledge graph.',
    metakb: 'Index documents before querying the meta-knowledge base.',
    socratic: 'Queue questions before starting a discussion.',
    computer: 'Create and approve an action ticket before executing a computer action.',
};

// Actions that can send data externally or invoke tools require a deliberate
// second click after the visible inputs have been reviewed.
const CONFIRM_BEFORE_RUN = new Set([
    'integrations', 'bedrock', 'campaign', 'assistant', 'agentforce', 'employee', 'codeagent', 'gum',
    'swe', 'aider', 'computer5', 'computer', 'codeexec', 'n8n', 'make', 'zapier', 'temporal',
    'reflexion', 'sensor', 'manus', 'a2a', 'livebridge', 'mcpdeep', 'dynwf', 'gpe',
]);
for (const phase of RIVAL_PHASES) {
    for (const service of phase.services) {
        if (CONFIRM_BEFORE_RUN.has(service.key)) service.requiresConfirmation = true;
        if (CARD_PRECONDITIONS[service.key]) service.precondition = CARD_PRECONDITIONS[service.key];
        if (CARD_BEHAVIOR_NOTES[service.key]) service.behaviorNote = CARD_BEHAVIOR_NOTES[service.key];
    }
}



const campaignCard = RIVAL_PHASES.flatMap(phase => phase.services).find(card => card.key === 'campaign');
if (campaignCard) {
    campaignCard.preview = async (campaignId) => {
        const campaign = S.campaignService as unknown as {
            preview(id: string): Promise<{ id: string; name: string; message: string; audienceCount: number; recipientLimit: number }>;
        };
        return campaign.preview(campaignId);
    };
}

const mcpDeepCard = RIVAL_PHASES.flatMap(phase => phase.services).find(card => card.key === 'mcpdeep');
if (mcpDeepCard) {
    mcpDeepCard.preview = async () => ({
        action: 'Connect all configured MCP servers',
        target: 'All MCP endpoints currently configured in this runtime',
    });
}
