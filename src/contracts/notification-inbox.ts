export type InboxType = 'success' | 'error' | 'warning' | 'info';

export interface InboxItem {
    id: string;
    message: string;
    type: InboxType;
    source?: string;
    createdAt: number;
    read: boolean;
}

export interface INotificationInboxService {
    init(): Promise<void>;
    destroy(): Promise<void>;
    push(input: { message: string; type?: InboxType; source?: string }): InboxItem;
    list(unreadOnly?: boolean): InboxItem[];
    markRead(id: string): boolean;
    markAllRead(): void;
    clear(): void;
}
