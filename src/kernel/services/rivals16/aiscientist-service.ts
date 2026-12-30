import type { DataAccessLayer } from '../../dal/types';
import type { ILLMClientService } from '../../contracts/provider-adapter';
import type { IToolRunnerService } from '../../contracts/parity';
import type { IAiScientistService } from '../../contracts/rivals16';
import type { IEventBus } from '../../types/interfaces';
import { EVENTS } from '../../events/event-names';
import { genId } from '../../../utils/gen-id';
import { rootLogger } from '../logger-service';
const LOGGER = rootLogger.child('AiScientist');
export class AiScientistService implements IAiScientistService {
    constructor(
        private dal: DataAccessLayer,
        private llm?: ILLMClientService,
        private tools?: IToolRunnerService,
        private events?: IEventBus,
    ) {}
    async init(){ LOGGER.info('AiScientist', 'init',{}); } async destroy(){}
    async queueIdea(idea: string){ const id=genId('idea'); await this.dal.kv.set(`ai-sci/${id}`, { id, idea: idea.slice(0,500), status: 'queued' }); try{ this.events?.emit(EVENTS.AISCIENTIST_QUEUED, { ideaId: id }); }catch{ /* best-effort */ } return id; }
    async runNext(){
        const rows=await this.dal.kv.list('ai-sci/');
        const queued=rows.map(r=>r.value as Record<string,string>).find(r=>r.status==='queued');
        if(!queued) throw new Error('no queued ideas');
        const idea: string = queued.idea ?? '';
        let code='print("experiment")';
        if (this.llm) { try { const r=await this.llm.chat([{role:'system',content:'Write Python experiment for the idea, code block only.'},{role:'user',content:idea}],{temperature:0.4,maxTokens:800}); if(!r.error) code=r.content; } catch { /* best-effort */ } }
        let paper=`# Paper: ${idea.slice(0,80)}\n\nExperiment proposal (not executed):\n\`\`\`python\n${code.slice(0,2000)}\n\`\`\`\n\nNo empirical result or quality score is available.\n`;
        if (this.tools) { try { const res=await this.tools.runWithTools(`Write LaTeX abstract for: ${idea}`,{agentId:'ai-scientist',maxRounds:1}); paper+=`\nDraft abstract: ${res.output.slice(0,500)}`; } catch { /* best-effort */ } }
        queued.status='done';
        await this.dal.kv.set(`ai-sci/${queued.id}`, queued);
        await this.dal.kv.set(`ai-sci-paper/${queued.id}`, { paper: paper.slice(0,5000), score: null, status: 'not-evaluated' });
        try{ this.events?.emit(EVENTS.AISCIENTIST_RUN, { ideaId: queued.id, score: null, status: 'not-evaluated' }); }catch{ /* best-effort */ }
        return { paper: paper.slice(0,5000), score: null };
    }
}
