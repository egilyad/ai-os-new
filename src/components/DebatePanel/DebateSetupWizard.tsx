import React from 'react';
import StrategySelector from './StrategySelector';
import { stepCardPanel } from '../../styles/common';
import { resolveAgentIdentity, UNKNOWN_AGENT_LABEL } from '../../kernel/services/agent-identity';

interface DebateSetupWizardProps {
    topic: string;
    onTopicChange: (value: string) => void;
    strategy: import('../../kernel/contracts/debate-types').DebateSessionStrategy;
    onStrategyChange: (value: import('../../kernel/contracts/debate-types').DebateSessionStrategy) => void;
    maxRounds: number;
    onMaxRoundsChange: (value: number) => void;
    debateTemperature?: number;
    onTemperatureChange?: (value: number) => void;
    debateMode?: 'standard' | 'research-brief';
    onModeChange?: (m: 'standard' | 'research-brief') => void;
    agentArchetypes?: Record<string, string>;
    onArchetypeChange?: (id: string) => void;
    selectedAgents: string[];
    onToggleAgent: (id: string) => void;
    onSelectAll: () => void;
    onDeselectAll: () => void;
    availableAgents: Array<{ id: string; label: string }>;
    agentConstraints?: Record<string, string>;
    onConstraintChange?: (agentId: string, constraint: string) => void;
    probeResults?: Map<string, unknown> | null;
    probeLoading?: boolean;
    onProbe?: () => void;
    expandedProbe?: string | null;
    onToggleProbe?: (id: string | null) => void;
    actionLoading: 'start' | 'inject' | null;
    onStart: () => void;
    showAuto?: boolean;
    onToggleAuto?: () => void;
    autoResults?: unknown[];
    autoWinRates?: unknown[];
    onAutoDebate?: (options?: unknown) => Promise<unknown>;
    onStressTest?: (count?: number) => Promise<unknown[]>;
    onBatchTest?: (topic: string, runs?: number) => Promise<unknown>;
    onClearAuto?: () => void;
    t: (key: string, params?: Record<string, string | number>) => string;
    selectedHistoricalCount?: number;
    onOpenHistoricalFigures?: () => void;
}

const DebateSetupWizard: React.FC<DebateSetupWizardProps> = ({
    topic,
    onTopicChange,
    strategy,
    onStrategyChange,
    maxRounds,
    onMaxRoundsChange,
    selectedAgents,
    onToggleAgent,
    availableAgents,
    selectedHistoricalCount,
    onOpenHistoricalFigures,
    actionLoading,
    onStart,
    t,
    debateMode,
    onModeChange,
}) => {
    const getAgentName = (agent: { id: string; label: string }) => {
        const canonical = resolveAgentIdentity(agent.id).displayName;
        return canonical !== UNKNOWN_AGENT_LABEL
            ? canonical
            : agent.label && agent.label !== agent.id ? agent.label : UNKNOWN_AGENT_LABEL;
    };
    const totalParticipants = selectedAgents.length + (selectedHistoricalCount ?? 0);
    const canStart = topic.trim().length > 0 && totalParticipants >= 2 && actionLoading !== 'start';

    return (
        <div style={{ display: 'block', padding: '1.5rem', overflow: 'visible' }}>
            <div style={{ width: '100%', maxWidth: 640, margin: '0 auto' }}>
                <div style={stepCardPanel}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                        {/* 1. Debate name */}
                        <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                            <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-secondary)' }}>1. {t('debate.thesis')}</span>
                            <textarea
                                rows={2}
                                placeholder={t('debate.thesis_placeholder')}
                                value={topic}
                                onChange={e => onTopicChange(e.target.value)}
                                style={{ width: '100%', padding: '10px 12px', borderRadius: 10, border: '1px solid rgba(100,116,139,0.25)', background: 'var(--bg-panel)', color: 'var(--text-main)', fontSize: '0.9rem', outline: 'none', resize: 'vertical', boxSizing: 'border-box' }}
                            />
                        </label>

                        {/* 2. Strategy */}
                        <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                            <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-secondary)' }}>2. {t('debate.strategy')}</span>
                            <StrategySelector value={strategy} onChange={onStrategyChange} t={t} />
                        </label>

                        {/* 3. Agents dropdown + chips */}
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                            <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-secondary)' }}>3. {t('debate.participants')} — {selectedAgents.length} {t('debate.selected')}</span>
                            <select
                                value=""
                                onChange={(e) => { if (e.target.value) onToggleAgent(e.target.value); }}
                                style={{ width: '100%', padding: '10px 12px', borderRadius: 10, border: '1px solid rgba(100,116,139,0.25)', background: 'var(--bg-panel)', color: 'var(--text-main)', fontSize: '0.9rem', outline: 'none', boxSizing: 'border-box' }}
                            >
                                <option value="">Select agent…</option>
                                {availableAgents.map(agent => (
                                    <option key={agent.id} value={agent.id}>{getAgentName(agent)}</option>
                                ))}
                            </select>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
                                {selectedAgents.map(id => {
                                    const agent = availableAgents.find(a => a.id === id);
                                    return (
                                        <span
                                            key={id}
                                            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '6px 10px', borderRadius: 999, border: '1px solid rgba(168,85,247,0.4)', background: 'var(--purple-tint)', color: 'var(--purple)', fontSize: '0.8rem', fontWeight: 600 }}
                                        >
                                            {agent ? getAgentName(agent) : UNKNOWN_AGENT_LABEL}
                                            <button
                                                type="button"
                                                onClick={() => onToggleAgent(id)}
                                                aria-label={`Remove ${agent ? getAgentName(agent) : UNKNOWN_AGENT_LABEL}`}
                                                style={{ border: 'none', background: 'transparent', color: 'var(--purple)', cursor: 'pointer', fontSize: '0.9rem', padding: 0, lineHeight: 1 }}
                                            >✕</button>
                                        </span>
                                    );
                                })}
                            </div>
                            {selectedAgents.length === 0 && availableAgents.length === 0 && <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{t('debate.no_agents')}</div>}
                            {onOpenHistoricalFigures && (
                                <button
                                    type="button"
                                    onClick={onOpenHistoricalFigures}
                                    style={{ marginTop: 4, alignSelf: 'flex-start', padding: '6px 12px', borderRadius: 999, border: '1px solid rgba(168,85,247,0.4)', background: 'transparent', color: 'var(--purple)', fontSize: '0.8rem', fontWeight: 600, cursor: 'pointer' }}
                                >
                                    Historical figures{(selectedHistoricalCount ?? 0) > 0 ? ` (${selectedHistoricalCount})` : ''}
                                </button>
                            )}
                        </div>

                        {/* 3.5 Mode */}
                        {onModeChange && (
                            <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                                <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                                    Mode
                                </span>
                                <select
                                    value={debateMode ?? 'standard'}
                                    onChange={(e) =>
                                        onModeChange(e.target.value as 'standard' | 'research-brief')
                                    }
                                    style={{
                                        width: '100%',
                                        padding: '10px 12px',
                                        borderRadius: 10,
                                        border: '1px solid rgba(100,116,139,0.25)',
                                        background: 'var(--bg-panel)',
                                        color: 'var(--text-main)',
                                        fontSize: '0.9rem',
                                        outline: 'none',
                                        boxSizing: 'border-box',
                                    }}
                                >
                                    <option value="standard">Standard</option>
                                    <option value="research-brief">Research Brief</option>
                                </select>
                            </label>
                        )}

                        {/* 4. Rounds */}
                        <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                            <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-secondary)' }}>4. {t('debate.max_rounds')}</span>
                            <input
                                type="number"
                                min={2}
                                max={50}
                                value={maxRounds}
                                onChange={e => onMaxRoundsChange(parseInt(e.target.value) || 10)}
                                style={{ width: '100%', padding: '10px 12px', borderRadius: 10, border: '1px solid rgba(100,116,139,0.25)', background: 'var(--bg-panel)', color: 'var(--text-main)', fontSize: '0.9rem', outline: 'none', boxSizing: 'border-box' }}
                            />
                        </label>

                        {/* 5. Start */}
                        <button
                            onClick={onStart}
                            disabled={!canStart}
                            style={{
                                marginTop: 8, width: '100%', padding: '14px', borderRadius: 12, border: 'none',
                                background: !canStart ? 'rgba(100,116,139,0.3)' : 'linear-gradient(90deg, #9333ea, #a855f7)',
                                color: 'white', fontWeight: 800, fontSize: '1rem', cursor: !canStart ? 'not-allowed' : 'pointer',
                                boxShadow: canStart ? '0 4px 20px rgba(168,85,247,0.35)' : 'none',
                                opacity: !canStart ? 0.6 : 1,
                            }}
                        >
                            {actionLoading === 'start' ? 'Starting...' : `5. ${t('debate.initialize')}`}
                        </button>
                        {!canStart && <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', textAlign: 'center' }}>{!topic.trim() ? 'Enter topic' : totalParticipants < 2 ? 'Select at least 2 agents' : ''}</div>}
                    </div>
                </div>
            </div>
        </div>
    );
};

export default DebateSetupWizard;
