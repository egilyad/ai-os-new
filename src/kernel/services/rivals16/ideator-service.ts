import type { DataAccessLayer } from '../../dal/types';
import type { ILLMClientService } from '../../contracts/provider-adapter';
import type { IIdeatorService } from '../../contracts/rivals16';
import type { IEventBus } from '../../types/interfaces';
import { EVENTS } from '../../events/event-names';
import { rootLogger } from '../logger-service';
const LOGGER = rootLogger.child('Ideator');
export class IdeatorService implements IIdeatorService {
    constructor(
        private dal: DataAccessLayer,
        _llm?: ILLMClientService,
        private events?: IEventBus,
    ) {
        void _llm;
    }
    async init(){ LOGGER.info('Ideator', 'init',{}); } async destroy(){}
    async testDialogues(topic: string){
        // Keep candidate strategies visible without inventing an evaluation.
        const best = 'not-evaluated';
        const scores: Record<string,number> = {};
        const status = 'not-evaluated' as const;
        await this.dal.kv.set(`ideator/${Date.now()}`, { topic: topic.slice(0,100), best, scores, status });
        try{ this.events?.emit(EVENTS.IDEATOR_TEST, { topic: topic.slice(0,200), best, status }); }catch{ /* best-effort */ }
        return { best, scores, status };
    }
}
