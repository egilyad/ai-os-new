import type { DataAccessLayer } from '../../dal/types';
import type { IMetaKbService } from '../../contracts/rivals18';
import type { IEventBus } from '../../types/interfaces';
import { EVENTS } from '../../events/event-names';
import { rootLogger } from '../logger-service';
const LOGGER = rootLogger.child('MetaKb');
const tokenize = (value: string): string[] =>
    [...new Set(value.toLocaleLowerCase().match(/[\\p{L}\\p{N}_-]+/gu) ?? [])];
export class MetaKbService implements IMetaKbService {
    constructor(
        private dal: DataAccessLayer,
        private events?: IEventBus,
    ) {}
    async init(){ LOGGER.info('MetaKb', 'init',{}); } async destroy(){}
    async put(entry: string, text: string){ await this.dal.kv.set(`metakb/${entry.slice(0,80)}`, text.slice(0,2000)); }
    async query(q: string){
        const terms = tokenize(q).filter(term => term.length > 1);
        if (terms.length === 0) return [];
        const rows=await this.dal.kv.list('metakb/');
        const scored=rows.map(r=>{
            const text=String(r.value ?? '');
            const haystack=tokenize(text);
            const matches=terms.filter(term=>haystack.includes(term)).length;
            return { id:r.id, score:matches / terms.length, text };
        }).filter(item=>item.score>0)
          .sort((a,b)=>b.score-a.score || a.id.localeCompare(b.id)).slice(0,3);
        try{ this.events?.emit(EVENTS.METAKB_QUERY, { query: q.slice(0,200), hits: scored.length }); }catch{ /* best-effort */ }
        return scored.map(s=>s.text.slice(0,300));
    }
}
