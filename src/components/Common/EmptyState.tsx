import React from 'react';
import './empty-state-paper.css';

interface EmptyStateProps {
    icon?: React.ReactNode;
    title: string;
    description?: string;
    actionLabel?: string;
    onAction?: () => void;
}

export const EmptyState: React.FC<EmptyStateProps> = ({ icon, title, description, actionLabel, onAction }) => (
    <div className="sa-empty-state">
        {icon && <div className="sa-empty-state__icon" aria-hidden="true">{icon}</div>}
        <div className="sa-empty-state__title">{title}</div>
        {description && <div className="sa-empty-state__description">{description}</div>}
        {actionLabel && onAction && (
            <button type="button" className="sa-empty-state__action" onClick={onAction}>{actionLabel}</button>
        )}
    </div>
);

export default EmptyState;
