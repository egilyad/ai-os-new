import type {
    RoleExperimentRecord,
    RoleRunRecord,
    RoleRunAttempt,
} from './role-stochastic-search';

export interface IRoleExperimentStore {
    createExperiment(record: RoleExperimentRecord): Promise<void>;
    createExperimentPlan(record: RoleExperimentRecord, runs: RoleRunRecord[]): Promise<void>;
    getExperiment(experimentId: string): Promise<RoleExperimentRecord | undefined>;
    listExperiments(): Promise<RoleExperimentRecord[]>;
    updateExperiment(
        experimentId: string,
        changes: Partial<Pick<RoleExperimentRecord, 'status' | 'roleDriftDecisions' | 'analysisVersion'>>,
    ): Promise<void>;
    requestStop(experimentId: string): Promise<boolean>;
    finalizeExperiment(experimentId: string, status: 'stopped' | 'completed' | 'completed_with_errors'): Promise<void>;
    resumeStoppedExperiment(experimentId: string): Promise<boolean>;
    createRuns(records: RoleRunRecord[]): Promise<void>;
    getRun(runId: string): Promise<RoleRunRecord | undefined>;
    claimRun(runId: string, startedAt: string, claimToken: string): Promise<RoleRunRecord | undefined>;
    recoverAbandonedRun(runId: string, expectedClaimToken: string | undefined, recoveredAt: string, attemptId: string): Promise<boolean>;
    listRuns(experimentId: string): Promise<RoleRunRecord[]>;
    updateRun(runId: string, changes: Partial<RoleRunRecord>): Promise<void>;
    finishRun(runId: string, changes: Partial<RoleRunRecord>, attempt: RoleRunAttempt): Promise<void>;
    createAttempt(record: RoleRunAttempt): Promise<void>;
    listAttempts(runId: string): Promise<RoleRunAttempt[]>;
}
