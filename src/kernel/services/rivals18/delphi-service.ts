import type { IDelphiService } from '../../contracts/rivals18';
import { rootLogger } from '../logger-service';
const LOGGER = rootLogger.child('Delphi');
export class DelphiService implements IDelphiService {
    async init(){ LOGGER.info('Delphi', 'init',{}); } async destroy(){}
    async round(estimates: Record<string,number>){
        const vals=Object.values(estimates).filter(Number.isFinite).sort((a,b)=>a-b);
        // No observations cannot establish consensus.
        if(vals.length===0) return { median: 0, iqr: 0, consensus: false };
        const median=vals.length % 2
            ? vals[Math.floor(vals.length/2)] as number
            : ((vals[vals.length/2-1] as number) + (vals[vals.length/2] as number)) / 2;
        const q1=vals[Math.floor((vals.length-1)*0.25)] as number;
        const q3=vals[Math.ceil((vals.length-1)*0.75)] as number;
        const iqr=q3-q1;
        return { median: Math.round(median*100)/100, iqr: Math.round(iqr*100)/100, consensus: iqr < 1 };
    }
}
