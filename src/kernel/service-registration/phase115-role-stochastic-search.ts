/** Phase 115 — Role Stochastic Search runner, durable lease and budget integration. */
import type { Phase } from './helpers';
import type { IRoleExperimentStore } from '../contracts/role-experiment-store';
import type { IAgentResolver } from '../contracts/conversation/agent-resolver';
import type { RoleService } from '../services/role-service';
import type { StochasticRunExecutor } from '../services/stochastic-search/stochastic-run-executor';
import { RoleExperimentRunner } from '../services/role-stochastic-search/role-experiment-runner';
import { DexieRoleExperimentStore } from '../services/role-stochastic-search/role-experiment-store';
import { DexieRoleLeaseStore } from '../services/role-stochastic-search/dexie-role-lease-store';
import { RoleLeaseCoordinator } from '../services/role-stochastic-search/role-lease-coordinator';
import { RoleSnapshotBuilder } from '../services/role-stochastic-search/role-snapshot-builder';

export const registerPhase115: Phase = ({ register }) => {
    register('roleExperimentStore', () => new DexieRoleExperimentStore());
    register('roleLeaseStore', () => new DexieRoleLeaseStore());
    register('roleLeaseCoordinator', (container) =>
        new RoleLeaseCoordinator(container.get<DexieRoleLeaseStore>('roleLeaseStore'), 15 * 60 * 1_000),
    );
    register('roleSnapshotBuilder', (container) =>
        new RoleSnapshotBuilder({
            roleService: container.get<RoleService>('roleService'),
            agentResolver: container.get<IAgentResolver>('agentService'),
        }),
    );
    register('roleExperimentRunner', (container) =>
        new RoleExperimentRunner({
            store: container.get<IRoleExperimentStore>('roleExperimentStore'),
            snapshotBuilder: container.get<RoleSnapshotBuilder>('roleSnapshotBuilder'),
            executor: container.get<StochasticRunExecutor>('stochasticRunExecutor'),
            leaseCoordinator: container.get<RoleLeaseCoordinator>('roleLeaseCoordinator'),
        }),
    );
};
