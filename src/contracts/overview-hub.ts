export type OverviewHubStatus = 'ok' | 'warning' | 'error';

export interface OverviewHubCard {
    id: string;
    title: string;
    value: number;
    hint: string;
    status: OverviewHubStatus;
    link: string;
}

export interface IOverviewHubService {
    snapshot(): Promise<OverviewHubCard[]>;
}
