import React, { useState } from 'react';
import { useTranslation } from '../../i18n/useTranslation';
import { useAgentsPanel } from './AgentsPanelContext';
import {
    Bot,
    Plus,
    Search,
    X,
    AlertTriangle,
    Wand2,
    LayoutGrid,
    List,
    Upload,
    Download,
} from 'lucide-react';
import { ModalShell } from '../ModalShell';
import { ConfirmDialog } from '../ConfirmDialog';
import { agentService } from '../../kernel/instances';
import { resolveAgentIdentity, UNKNOWN_AGENT_LABEL } from '../../kernel/services/agent-identity';
import ModuleInfo from '../ModuleInfo';
import { AgentWizard } from './AgentWizard';
import { AgentDetailPanel } from './AgentDetailPanel';
import { QuickCreateAgentModal } from './QuickCreateAgentModal';
import { AgentsTable } from './AgentsTable';
import { AgentCard } from './AgentCard';

const AgentsPanelView: React.FC = () => {
    const { t } = useTranslation();
    const {
        agents,
        agentStats,
        viewMode,
        searchQuery,
        statusFilter,
        selectedAgent,
        activeTab,
        isLoading,
        error,
        filteredAgents,
        availableRoles,
        availableTools,
        keys,
        fileInputRef,
        searchInputRef,
        onSetViewMode,
        onSetSearchQuery,
        onSetStatusFilter,
        onSetSelectedAgentId,
        onSetActiveTab,
        onSetError,
        onNavigateBuilder,
        onToggleStatus,
        onUpdateAgent,
        onApplyRoleToAgent,
        onDuplicateAgent,
        onResetAgentStats,
        onExportAgents,
        onImportAgents,
    } = useAgentsPanel();

    const [showWizard, setShowWizard] = useState(false);
    const [showQuickCreate, setShowQuickCreate] = useState(false);
    const [deleteConfirmAgent, setDeleteConfirmAgent] = useState<{
        id: string;
        name: string;
    } | null>(null);

    const requestAgentDelete = (id: string, fallbackName: string) => {
        const identity = resolveAgentIdentity(id);
        const name = identity.displayName !== UNKNOWN_AGENT_LABEL
            ? identity.displayName
            : fallbackName;
        setDeleteConfirmAgent({ id, name });
    };

    const handleDeleteAgent = (id: string) => {
        try {
            agentService.deleteAgent(id);
            onSetSelectedAgentId(null);
            setDeleteConfirmAgent(null);
            window.dispatchEvent(new CustomEvent('agents:updated'));
        } catch (e) {
            onSetError(e instanceof Error ? e.message : 'Failed to delete agent');
        }
    };

    // Badge shows the workforce size; filtered/total when a filter is active.
    const total = agents.length;
    const badge =
        filteredAgents.length === total ? `${total}` : `${filteredAgents.length}/${total}`;

    return (
        <div
            style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 16,
                padding: '16px 20px',
                minHeight: 0,
            }}
        >
            {/* Header — compact */}
            <div
                style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    flexWrap: 'wrap',
                }}
            >
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                    <div
                        style={{
                            width: 36,
                            height: 36,
                            borderRadius: 10,
                            background: 'rgba(59,130,246,0.12)',
                            border: '1px solid rgba(59,130,246,0.2)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0,
                        }}
                    >
                        <Bot size={18} color="#3b82f6" />
                    </div>
                    <div style={{ minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <h2
                                style={{
                                    margin: 0,
                                    fontSize: '1.05rem',
                                    fontWeight: 700,
                                    color: 'var(--slate-100)',
                                }}
                            >
                                {t('agents.agent_workforce')}
                            </h2>
                            <span
                                style={{
                                    padding: '2px 8px',
                                    borderRadius: 999,
                                    background: 'rgba(255,255,255,0.06)',
                                    border: 'var(--1px solid var(--border-subtle))',
                                    fontSize: '0.7rem',
                                    color: 'var(--slate-400)',
                                    fontWeight: 600,
                                }}
                            >
                                {badge}
                            </span>
                        </div>
                        <p
                            style={{
                                margin: '2px 0 0',
                                fontSize: '0.78rem',
                                color: 'var(--slate-400)',
                                whiteSpace: 'nowrap',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                            }}
                        >
                            {t('agents.header_subtitle')}
                        </p>
                    </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                    <button
                        onClick={() => fileInputRef.current?.click()}
                        title="Import from JSON / Catalog"
                        style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 6,
                            padding: '9px 12px',
                            borderRadius: 10,
                            border: 'var(--1px solid var(--border-subtle))',
                            background: 'rgba(255,255,255,0.04)',
                            color: 'var(--slate-300)',
                            fontWeight: 600,
                            fontSize: '0.82rem',
                            cursor: 'pointer',
                        }}
                    >
                        <Upload size={14} /> Import
                    </button>
                    <button
                        onClick={onExportAgents}
                        title="Export all agents to JSON"
                        style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 6,
                            padding: '9px 12px',
                            borderRadius: 10,
                            border: 'var(--1px solid var(--border-subtle))',
                            background: 'rgba(255,255,255,0.04)',
                            color: 'var(--slate-300)',
                            fontWeight: 600,
                            fontSize: '0.82rem',
                            cursor: 'pointer',
                        }}
                    >
                        <Download size={14} /> Export
                    </button>
                    <button
                        onClick={() => setShowWizard(true)}
                        style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 6,
                            padding: '9px 12px',
                            borderRadius: 10,
                            border: '1px solid rgba(139,92,246,0.25)',
                            background: 'rgba(139,92,246,0.08)',
                            color: 'var(--purple-muted)',
                            fontWeight: 600,
                            fontSize: '0.82rem',
                            cursor: 'pointer',
                        }}
                    >
                        <Wand2 size={14} /> Wizard
                    </button>
                    <button
                        onClick={() => setShowQuickCreate(true)}
                        style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 8,
                            padding: '9px 16px',
                            borderRadius: 10,
                            border: 'none',
                            background: 'var(--accent)',
                            color: 'white',
                            fontWeight: 700,
                            fontSize: '0.85rem',
                            cursor: 'pointer',
                            boxShadow: '0 4px 14px rgba(59,130,246,0.25)',
                        }}
                    >
                        <Plus size={16} /> {t('agents.spawn_agent')}
                    </button>
                </div>
            </div>

            {error && (
                <div
                    role="alert"
                    style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        padding: '10px 12px',
                        borderRadius: 10,
                        background: 'rgba(239,68,68,0.08)',
                        border: '1px solid rgba(239,68,68,0.18)',
                        color: '#fca5a5',
                        fontSize: '0.85rem',
                    }}
                >
                    <AlertTriangle size={14} /> <span style={{ flex: 1 }}>{error}</span>
                    <button
                        onClick={() => onSetError(null)}
                        style={{
                            background: 'none',
                            border: 'none',
                            color: 'inherit',
                            cursor: 'pointer',
                            padding: 4,
                        }}
                    >
                        <X size={14} />
                    </button>
                </div>
            )}

            {/* Controls — single compact row */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <div style={{ position: 'relative', flex: '1 1 260px', maxWidth: 420 }}>
                    <Search
                        size={14}
                        style={{
                            position: 'absolute',
                            left: 10,
                            top: '50%',
                            transform: 'translateY(-50%)',
                            color: 'var(--slate-400)',
                        }}
                    />
                    <input
                        ref={searchInputRef}
                        type="text"
                        aria-label="Search agents"
                        placeholder={t('agents.search_placeholder')}
                        value={searchQuery}
                        onChange={(e) => onSetSearchQuery(e.target.value)}
                        style={{
                            width: '100%',
                            padding: '9px 12px 9px 32px',
                            borderRadius: 10,
                            border: 'var(--1px solid var(--border-subtle))',
                            background: 'rgba(15,23,42,0.5)',
                            color: 'var(--slate-100)',
                            fontSize: '0.85rem',
                            outline: 'none',
                            boxSizing: 'border-box',
                        }}
                    />
                </div>
                <div
                    style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}
                    role="group"
                    aria-label="Status filter"
                >
                    <span
                        style={{
                            fontSize: '0.75rem',
                            color: 'var(--slate-400)',
                            fontWeight: 600,
                            marginRight: 2,
                        }}
                    >
                        {t('agents.status_filter_label')}
                    </span>
                    {(['all', 'active', 'paused', 'error'] as const).map((status) => (
                        <button
                            key={status}
                            onClick={() => onSetStatusFilter(status)}
                            aria-pressed={statusFilter === status}
                            style={{
                                padding: '7px 10px',
                                borderRadius: 999,
                                fontSize: '0.78rem',
                                fontWeight: 600,
                                cursor: 'pointer',
                                border:
                                    statusFilter === status
                                        ? '1px solid rgba(59,130,246,0.35)'
                                        : '1px solid rgba(255,255,255,0.08)',
                                background:
                                    statusFilter === status
                                        ? 'rgba(59,130,246,0.15)'
                                        : 'rgba(255,255,255,0.04)',
                                color: statusFilter === status ? '#93c5fd' : 'var(--slate-300)',
                            }}
                        >
                            {status === 'all'
                                ? t('agents.filter_all')
                                : status === 'active'
                                  ? t('agents.filter_active')
                                  : status === 'paused'
                                    ? t('agents.filter_paused')
                                    : t('agents.filter_error')}
                        </button>
                    ))}
                </div>
                <div
                    style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 4,
                        marginLeft: 'auto',
                        border: 'var(--1px solid var(--border-subtle))',
                        borderRadius: 8,
                        padding: 2,
                        background: 'var(--bg-main)',
                    }}
                >
                    <button
                        onClick={() => onSetViewMode('grid')}
                        aria-label="Grid view"
                        aria-pressed={viewMode === 'grid'}
                        style={{
                            padding: '6px 8px',
                            borderRadius: 6,
                            border: 'none',
                            background:
                                viewMode === 'grid' ? 'rgba(59,130,246,0.2)' : 'transparent',
                            color: viewMode === 'grid' ? '#93c5fd' : 'var(--slate-400)',
                            cursor: 'pointer',
                        }}
                    >
                        <LayoutGrid size={14} />
                    </button>
                    <button
                        onClick={() => onSetViewMode('list')}
                        aria-label="List view"
                        aria-pressed={viewMode === 'list'}
                        style={{
                            padding: '6px 8px',
                            borderRadius: 6,
                            border: 'none',
                            background:
                                viewMode === 'list' ? 'rgba(59,130,246,0.2)' : 'transparent',
                            color: viewMode === 'list' ? '#93c5fd' : 'var(--slate-400)',
                            cursor: 'pointer',
                        }}
                    >
                        <List size={14} />
                    </button>
                </div>
            </div>

            {/* Content — grid or table */}
            <div style={{ flex: 1, minHeight: 0 }}>
                {isLoading ? (
                    <div
                        style={{
                            border: '1px solid rgba(255,255,255,0.06)',
                            borderRadius: 12,
                            overflow: 'hidden',
                        }}
                    >
                        {[1, 2, 3].map((i) => (
                            <div
                                key={i}
                                style={{
                                    height: 56,
                                    borderTop:
                                        i === 1 ? 'none' : '1px solid rgba(255,255,255,0.06)',
                                    background: 'rgba(255,255,255,0.02)',
                                    animation: 'pulse 1.5s infinite',
                                }}
                            />
                        ))}
                    </div>
                ) : filteredAgents.length === 0 ? (
                    <div
                        style={{
                            border: '1px solid rgba(255,255,255,0.06)',
                            borderRadius: 12,
                            padding: 32,
                            textAlign: 'center',
                            background: 'rgba(15,23,42,0.3)',
                        }}
                    >
                        <Bot size={28} style={{ color: 'var(--slate-500)', marginBottom: 8 }} />
                        <div
                            style={{ fontWeight: 600, color: 'var(--slate-200)', marginBottom: 4 }}
                        >
                            {t('agents.empty_title')}
                        </div>
                        <div
                            style={{
                                fontSize: '0.85rem',
                                color: 'var(--slate-400)',
                                marginBottom: 12,
                            }}
                        >
                            {searchQuery ? t('agents.empty_search') : t('agents.empty_no_topology')}
                        </div>
                        {searchQuery ? (
                            <button
                                onClick={() => onSetSearchQuery('')}
                                style={{
                                    padding: '8px 14px',
                                    borderRadius: 10,
                                    border: '1px solid rgba(255,255,255,0.12)',
                                    background: 'transparent',
                                    color: 'var(--slate-300)',
                                    fontWeight: 600,
                                    cursor: 'pointer',
                                }}
                            >
                                {t('agents.clear_search')}
                            </button>
                        ) : (
                            <button
                                onClick={onNavigateBuilder}
                                style={{
                                    padding: '8px 14px',
                                    borderRadius: 10,
                                    border: 'none',
                                    background: 'var(--accent)',
                                    color: 'white',
                                    fontWeight: 600,
                                    cursor: 'pointer',
                                }}
                            >
                                {t('agents.open_builder')}
                            </button>
                        )}
                    </div>
                ) : viewMode === 'grid' ? (
                    <div
                        style={{
                            display: 'grid',
                            gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
                            gap: 12,
                        }}
                    >
                        {filteredAgents.map((a) => (
                            <AgentCard
                                key={a.id}
                                agent={a}
                                agentStats={agentStats}
                                viewMode="grid"
                                onSelect={onSetSelectedAgentId}
                                onToggleStatus={onToggleStatus}
                                onDuplicate={onDuplicateAgent}
                                onDeleteRequest={requestAgentDelete}
                                t={t}
                            />
                        ))}
                    </div>
                ) : (
                    <AgentsTable
                        agents={filteredAgents}
                        agentStats={agentStats}
                        onSelect={onSetSelectedAgentId}
                        onToggleStatus={onToggleStatus}
                        onDuplicate={onDuplicateAgent}
                        onDeleteRequest={(id, name) => setDeleteConfirmAgent({ id, name })}
                        t={t}
                    />
                )}
            </div>

            <input
                type="file"
                ref={fileInputRef}
                accept=".json"
                style={{ display: 'none' }}
                aria-hidden="true"
                onChange={onImportAgents}
            />

            <ModalShell
                open={selectedAgent !== null}
                onClose={() => onSetSelectedAgentId(null)}
                width={1100}
            >
                {selectedAgent && (
                    <AgentDetailPanel
                        agent={selectedAgent}
                        activeTab={activeTab}
                        agentStats={agentStats}
                        availableRoles={availableRoles}
                        availableTools={availableTools}
                        keys={keys}
                        onSetActiveTab={onSetActiveTab}
                        onUpdateAgent={onUpdateAgent}
                        onApplyRoleToAgent={onApplyRoleToAgent}
                        onDuplicateAgent={onDuplicateAgent}
                        onResetAgentStats={onResetAgentStats}
                        onToggleStatus={onToggleStatus}
                        onClose={() => onSetSelectedAgentId(null)}
                        onDeleteRequest={(a) => requestAgentDelete(a.id, a.name)}
                        t={t}
                    />
                )}
            </ModalShell>

            <AgentWizard
                isOpen={showWizard}
                onClose={() => setShowWizard(false)}
                onAgentCreated={(id) => {
                    // Select the new agent so creation is visible (detail opens),
                    // and nudge list refresh like the other create paths.
                    onSetSelectedAgentId(id);
                    window.dispatchEvent(new CustomEvent('agents:updated'));
                }}
            />
            <QuickCreateAgentModal
                open={showQuickCreate}
                onClose={() => setShowQuickCreate(false)}
                availableRoles={availableRoles}
                keys={keys}
                onCreate={({ name, roleName, roleId, model, provider, keyId, avatar }) => {
                    const config: Record<string, unknown> = {
                        roleName,
                        model,
                        avatar: { emoji: avatar, color: 'var(--purple)' },
                    };
                    if (roleId) config.roleId = roleId;
                    // T1.3: pinned binding lands in node.config; runtime honors it, rotation stays default
                    if (provider) config.provider = provider;
                    if (keyId) config.keyId = keyId;
                    // spawnAgent returns null (not throw) without topology —
                    // surface it so the modal can stay open with an error.
                    const id = agentService.spawnAgent(name, roleId, config);
                    if (!id) throw new Error('No active topology — mount a topology first');
                    window.dispatchEvent(new CustomEvent('agents:updated'));
                }}
            />
            <ModuleInfo moduleKey="agents" />
            <ConfirmDialog
                open={deleteConfirmAgent !== null}
                title="Delete Agent"
                message={`Are you sure you want to delete "${deleteConfirmAgent?.name}"? This action cannot be undone.`}
                confirmLabel="Delete"
                variant="danger"
                onConfirm={() => deleteConfirmAgent && handleDeleteAgent(deleteConfirmAgent.id)}
                onCancel={() => setDeleteConfirmAgent(null)}
            />
        </div>
    );
};

export default AgentsPanelView;
