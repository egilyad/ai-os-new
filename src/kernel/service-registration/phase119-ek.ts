import type { Phase } from './helpers';
import { DexieEkMaterialStore } from '../services/ek/dexie-ek-material-store';
import { EkWorkflow } from '../services/ek/ek-workflow';
import type { KgdService } from '../services/kgd/kgd-service';
import type { EkMaterialStore } from '../services/ek/dexie-ek-material-store';

/** Phase 119 — Enriched Knowledge. Network and approval ports are supplied per run. */
export const registerPhase119: Phase = ({ register }) => {
  register('ekMaterialStore', () => new DexieEkMaterialStore());
  register('ekWorkflow', container => new EkWorkflow(
    container.get<KgdService>('kgdService'),
    container.get<EkMaterialStore>('ekMaterialStore'),
  ));
};
