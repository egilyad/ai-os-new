import type { DataAccessLayer } from '../../dal/types';
import type { IEvoLabService } from '../../contracts/rivals15';
import { rootLogger } from '../logger-service';
import { EVENTS } from '../../events/event-names';
import type { IEventBus } from '../../types/interfaces';
const LOGGER = rootLogger.child('EvoLab');
export class EvoLabService implements IEvoLabService {
    constructor(private dal: DataAccessLayer, private events: IEventBus) {}
    async init(){ LOGGER.info('EvoLab', 'init',{}); } async destroy(){}
    async runLab(pattern: string){
        // Records a lab run only; no evaluator is wired into this service.
        const key=`evolab/${pattern.slice(0,60)}/${Date.now()}`;
        const result = { pattern: pattern.slice(0,80), status: 'not-evaluated' as const, at: Date.now() };
        await this.dal.kv.set(key, result);
        this.events.emit(EVENTS.EVOLAB_RUN, { pattern: pattern.slice(0,40), status: result.status } as never);
        return { metric: 'not-evaluated', score: null, status: result.status };
    }
}
