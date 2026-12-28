import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';

vi.mock('../../i18n/useTranslation', () => ({
    useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock('../../route-registry', () => ({
    NAV_SECTIONS: [],
    getNavigationSections: () => [],
}));
vi.mock('../../navigation/sidebar-workspaces', () => ({
    buildSidebarWorkspaces: () => [
        { id: 'workspace', label: 'Workspace', entryRouteId: 'assistant', sections: [{ id: 'home', labelKey: 'home', items: [{ id: 'assistant', labelKey: 'Assistant' }] }] },
        { id: 'cognitive-lab', label: 'Cognitive Lab', entryRouteId: 'debate', sections: [{ id: 'debates', labelKey: 'debates', items: [{ id: 'debate', labelKey: 'Debate' }] }] },
        { id: 'agents', label: 'Agents', entryRouteId: 'agents', sections: [{ id: 'runtime', labelKey: 'runtime', items: [{ id: 'agents', labelKey: 'Agents' }] }] },
        { id: 'knowledge', label: 'Knowledge', entryRouteId: 'knowledge', sections: [{ id: 'library', labelKey: 'library', items: [{ id: 'knowledge', labelKey: 'Knowledge' }] }] },
        { id: 'engineering', label: 'Engineering', entryRouteId: 'project-os', sections: [{ id: 'architecture', labelKey: 'architecture', items: [{ id: 'project-os', labelKey: 'Project OS' }] }] },
        { id: 'administration', label: 'Administration', entryRouteId: 'settings', sections: [{ id: 'settings', labelKey: 'settings', items: [{ id: 'settings', labelKey: 'Settings' }] }] },
    ],
}));

import WorkspaceHub from './WorkspaceHub';

describe('WorkspaceHub', () => {
    it('renders all six workspaces from the navigation projection', () => {
        render(<WorkspaceHub onNavigate={vi.fn()} />);
        expect(screen.getByRole('region', { name: 'hub.aria_label' })).toBeTruthy();
        expect(screen.getAllByRole('article')).toHaveLength(6);
    });

    it('navigates to a workspace and to its first section route', () => {
        const onNavigate = vi.fn();
        render(<WorkspaceHub onNavigate={onNavigate} />);
        fireEvent.click(screen.getByRole('button', { name: 'hub.workspace.agents — hub.open' }));
        expect(onNavigate).toHaveBeenCalledWith('agents');
        // Section shortcuts are labelled with their first route item, not the section ID.
        fireEvent.click(screen.getByRole('button', { name: 'Agents' }));
        expect(onNavigate).toHaveBeenCalledTimes(2);
        expect(onNavigate).toHaveBeenLastCalledWith('agents');
    });
});
