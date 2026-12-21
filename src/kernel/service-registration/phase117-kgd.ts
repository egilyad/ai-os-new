/** Phase 117 — Knowledge Gap Discovery snapshot analysis and persistence. */
import type { Phase } from './helpers';
import type { KgdAnalysisStore } from '../contracts/kgd';
import { DexieKgdAnalysisStore } from '../services/kgd/dexie-kgd-analysis-store';
import { KgdService } from '../services/kgd/kgd-service';

export const registerPhase117: Phase = ({ register }) => {
  register('kgdAnalysisStore', () => new DexieKgdAnalysisStore());
  register('kgdService', (container) =>
    new KgdService(container.get<KgdAnalysisStore>('kgdAnalysisStore')),
  );
};
