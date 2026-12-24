import { useState } from 'react';
import { Users, ChevronDown, X } from 'lucide-react';
import {
    textCenter,
    stepCardPanel,
    h3StepTitle,
    iconCircleBlue,
    pageSubtitleMuted,
} from '../../styles/common';
import { resolveAgentIdentity, UNKNOWN_AGENT_LABEL } from '../../kernel/services/agent-identity';

interface AgentsStepProps {
    selectedAgents: string[];
    onToggleAgent: (id: string) => void;
    onSelectAll: () => void;
    onDeselectAll: () => void;
    availableAgents: Array<{ id: string; label: string }>;
    strategy?: string;
    agentConstraints?: Record<string, string>;
    onConstraintChange?: (agentId: string, constraint: string) => void;
    agentArchetypes?: Record<string, string>;
    onArchetypeChange?: (id: string) => void;
    selectedHistoricalCount?: number;
    onOpenHistoricalFigures?: () => void;
    t: (key: string) => string;
}

const AgеntsStep: React.FC<AgentsStepProps> = ({
    selectedAgents,
    onToggleAgent,
    onSelectAll,
    onDeselectAll,
    availableAgents,
    t,
}) => {
    const [open, setOpen] = useState(false);
    const [filter, setFilter] = useState('');
    const selectedSet = new Set(selectedAgents);
    const getAgentName = (agent: { id: string; label: string }) => {
        const canonical = resolveAgentIdentity(agent.id).displayName;
        return canonical !== UNKNOWN_AGENT_LABEL
            ? canonical
            : agent.label?.trim() && agent.label.trim() !== agent.id
              ? agent.label
              : UNKNOWN_AGENT_LABEL;
    };
    const filtered = availableAgents.filter(
        (a) => !selectedSet.has(a.id) && getAgentName(a).toLowerCase().includes(filter.toLowerCase()),
    );

    return (
        <div style={stepCardPanel}>
            <div style={textCenter}>
                <div style={iconCircleBlue}>
                    <Users size={40} color="#3b82f6" />
                </div>
                <h3 style={h3StepTitle}>Select Participants</h3>
                <p style={pageSubtitleMuted}>Choose 2+ agents — add one by one.</p>
            </div>

            <div>
                <label className="debate-label debate-label--flex">
                    {t('debate.participants')}
                    <span
                        className="debate-badge"
                        style={{
                            color: '#a855f7',
                            background: 'var(--purple-tint)',
                            border: '1px solid rgba(168,85,247,0.2)',
                        }}
                    >
                        {selectedAgents.length} {t('debate.selected')}
                    </span>
                </label>

                {/* Chips for selected */}
                {selectedAgents.length > 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
                        {selectedAgents.map((id) => {
                            const ag = availableAgents.find((a) => a.id === id);
                            return (
                                <span
                                    key={id}
                                    style={{
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: 6,
                                        padding: '6px 10px',
                                        borderRadius: 999,
                                        background: 'rgba(168,85,247,0.15)',
                                        border: '1px solid rgba(168,85,247,0.3)',
                                        color: 'var(--accent-color)',
                                        fontSize: '0.8rem',
                                        fontWeight: 600,
                                    }}
                                >
                                    {ag ? getAgentName(ag) : resolveAgentIdentity(id).displayName}
                                    <button
                                        onClick={() => onToggleAgent(id)}
                                        aria-label={`Remove ${ag ? getAgentName(ag) : resolveAgentIdentity(id).displayName}`}
                                        style={{
                                            background: 'none',
                                            border: 'none',
                                            color: 'var(--accent-color)',
                                            cursor: 'pointer',
                                            padding: 0,
                                            display: 'flex',
                                        }}
                                    >
                                        <X size={12} />
                                    </button>
                                </span>
                            );
                        })}
                    </div>
                )}

                {/* Dropdown trigger */}
                <div style={{ position: 'relative' }}>
                    <button
                        onClick={() => setOpen((v) => !v)}
                        style={{
                            width: '100%',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            padding: '10px 12px',
                            borderRadius: 10,
                            border: '1px solid rgba(100,116,139,0.25)',
                            background: 'var(--bg-panel)',
                            color: 'var(--text-main)',
                            fontSize: '0.9rem',
                            cursor: 'pointer',
                            textAlign: 'left',
                        }}
                    >
                        <span
                            style={{
                                color:
                                    selectedAgents.length === 0
                                        ? 'var(--text-muted)'
                                        : 'var(--text-main)',
                            }}
                        >
                            {selectedAgents.length === 0
                                ? 'Select agent...'
                                : `Add agent (${availableAgents.length - selectedAgents.length} left)`}
                        </span>
                        <ChevronDown
                            size={16}
                            style={{
                                transform: open ? 'rotate(180deg)' : 'none',
                                transition: 'transform 0.15s',
                                color: 'var(--text-muted)',
                            }}
                        />
                    </button>

                    {open && (
                        <div
                            style={{
                                position: 'absolute',
                                top: 'calc(100% + 6px)',
                                left: 0,
                                right: 0,
                                background: 'var(--bg-panel)',
                                border: '1px solid rgba(100,116,139,0.25)',
                                borderRadius: 12,
                                boxShadow: '0 12px 32px rgba(15,23,42,0.12)',
                                zIndex: 20,
                                overflow: 'hidden',
                            }}
                        >
                            <div
                                style={{
                                    padding: 8,
                                    borderBottom: '1px solid var(--border)',
                                }}
                            >
                                <input
                                    autoFocus
                                    value={filter}
                                    onChange={(e) => setFilter(e.target.value)}
                                    placeholder="Search agents..."
                                    style={{
                                        width: '100%',
                                        padding: '8px 10px',
                                        borderRadius: 8,
                                        border: '1px solid rgba(100,116,139,0.2)',
                                        background: 'var(--bg-main)',
                                        color: 'var(--text-main)',
                                        fontSize: '0.85rem',
                                        outline: 'none',
                                        boxSizing: 'border-box',
                                    }}
                                />
                            </div>
                            <div style={{ maxHeight: 220, overflowY: 'auto' }}>
                                {filtered.length === 0 ? (
                                    <div
                                        style={{
                                            padding: '12px',
                                            textAlign: 'center',
                                            color: 'var(--text-muted)',
                                            fontSize: '0.8rem',
                                        }}
                                    >
                                        {availableAgents.length === 0
                                            ? t('debate.no_agents')
                                            : 'No match'}
                                    </div>
                                ) : (
                                    filtered.map((agent) => (
                                        <button
                                            key={agent.id}
                                            onClick={() => {
                                                onToggleAgent(agent.id);
                                                setFilter('');
                                            }}
                                            style={{
                                                width: '100%',
                                                textAlign: 'left',
                                                padding: '9px 12px',
                                                border: 'none',
                                                background: 'transparent',
                                                color: 'var(--text-main)',
                                                fontSize: '0.85rem',
                                                cursor: 'pointer',
                                                display: 'flex',
                                                alignItems: 'center',
                                                gap: 8,
                                            }}
                                            onMouseEnter={(e) =>
                                                (e.currentTarget.style.background =
                                                    'var(--surface-alt)')
                                            }
                                            onMouseLeave={(e) =>
                                                (e.currentTarget.style.background = 'transparent')
                                            }
                                        >
                                            <span
                                                style={{
                                                    width: 8,
                                                    height: 8,
                                                    borderRadius: '50%',
                                                    background: 'var(--accent)',
                                                    flexShrink: 0,
                                                }}
                                            />
                                            {getAgentName(agent)}
                                        </button>
                                    ))
                                )}
                            </div>
                            <div
                                style={{
                                    display: 'flex',
                                    gap: 6,
                                    padding: 8,
                                    borderTop: '1px solid var(--border)',
                                }}
                            >
                                <button
                                    onClick={onSelectAll}
                                    style={{
                                        flex: 1,
                                        padding: '6px',
                                        borderRadius: 8,
                                        border: '1px solid rgba(168,85,247,0.25)',
                                        background: 'transparent',
                                        color: '#a855f7',
                                        fontSize: '0.75rem',
                                        cursor: 'pointer',
                                    }}
                                >
                                    Select All
                                </button>
                                <button
                                    onClick={onDeselectAll}
                                    style={{
                                        flex: 1,
                                        padding: '6px',
                                        borderRadius: 8,
                                        border: '1px solid var(--border)',
                                        background: 'transparent',
                                        color: 'var(--text-muted)',
                                        fontSize: '0.75rem',
                                        cursor: 'pointer',
                                    }}
                                >
                                    Clear
                                </button>
                                <button
                                    onClick={() => setOpen(false)}
                                    style={{
                                        padding: '6px 10px',
                                        borderRadius: 8,
                                        border: 'none',
                                        background: 'var(--border)',
                                        color: 'var(--text-muted)',
                                        fontSize: '0.75rem',
                                        cursor: 'pointer',
                                    }}
                                >
                                    Done
                                </button>
                            </div>
                        </div>
                    )}
                </div>
                {open && (
                    <div
                        onClick={() => setOpen(false)}
                        style={{ position: 'fixed', inset: 0, zIndex: 10 }}
                        aria-hidden="true"
                    />
                )}
            </div>
        </div>
    );
};

export default AgеntsStep;
