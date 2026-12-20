import React, { useState } from 'react';
import { useTranslation } from '../../i18n/useTranslation';
import { Bot, Send, Wrench } from 'lucide-react';
import { lazyService } from '../../kernel/service-helper';
import type { ILLMClientService } from '../../kernel/contracts/provider-adapter';
import type { KnowledgeGraph } from '../../kernel/contracts/graph/types';
import type { AutoExpandPreview } from '../../kernel/contracts/graph-builder';
import { runToolLoop, type ToolLoopMessage, type ToolLoopToolCallInfo } from '../../kernel/services/tool-loop/tool-loop';
import type { ChatMessage } from '../../kernel/types/llm-types';
import { graphBuilderService } from '../../kernel/instances/services-extras';
import { executeGraphBuilderTool, GRAPH_BUILDER_TOOLS } from '../../kernel/services/graph-builder/graph-builder-tools';

const llmClientService = lazyService<ILLMClientService>('llmClientService');

interface ChatEntry {
    role: 'user' | 'assistant' | 'tool';
    text: string;
}

interface GraphChatSidebarProps {
    graph: KnowledgeGraph;
    onGraphChange: (graph: KnowledgeGraph) => void;
    onAutoExpandPreview?: (preview: AutoExpandPreview) => void;
    disabled?: boolean;
}

export const GraphChatSidebar: React.FC<GraphChatSidebarProps> = ({ graph, onGraphChange, onAutoExpandPreview, disabled }) => {
    const { t } = useTranslation();
    const [entries, setEntries] = useState<ChatEntry[]>([]);
    const [input, setInput] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [activity, setActivity] = useState('');

    const send = async () => {
        const text = input.trim();
        if (!text || busy || disabled) return;
        setInput('');
        setError('');
        setBusy(true);
        setEntries((current) => [...current, { role: 'user', text }]);
        try {
            const currentGraph = await graphBuilderService.get(graph.id);
            if (!currentGraph) throw new Error('{t('graphBuilder.graphMissing')}');
            const context = Object.values(currentGraph.nodes)
                .map((node) => ({ id: node.id, parentId: node.parentId, title: node.title, content: node.content?.slice(0, 240) }))
                .slice(0, 120);
            let activeGraph = currentGraph;
            const history: ToolLoopMessage[] = [
                {
                    role: 'system',
                    content:
                        'You are the AI Graph Builder assistant. Help edit only the active knowledge graph. ' +
                        'Use the provided tools for every requested graph mutation; never claim a change happened without a successful tool result. ' +
                        'Do not invent node IDs. For ambiguous destructive requests, ask a clarifying question instead of deleting. ' +
                        'Keep responses concise. Active graph: ' + currentGraph.title + ' (' + currentGraph.id + '). ' +
                        'Current nodes JSON: ' + JSON.stringify(context),
                },
                ...entries.slice(-12).map((entry): ToolLoopMessage => ({
                    role: entry.role,
                    content: entry.text,
                })),
                { role: 'user', content: text },
            ];
            const tools = GRAPH_BUILDER_TOOLS.map((tool): { name: string; description: string; parameters: Record<string, unknown> } => ({
                name: tool.name,
                description: tool.description,
                parameters: tool.parameters as Record<string, unknown>,
            }));
            const result = await runToolLoop(
                history,
                async (messages, availableTools) => {
                    const providerMessages: ChatMessage[] = messages.map((message) => ({
                        role: message.role,
                        content: message.content,
                        ...(message.toolCallId ? { toolCallId: message.toolCallId } : {}),
                        ...(message.toolCalls ? { toolCalls: message.toolCalls.map((call) => ({
                            id: call.id,
                            type: 'function' as const,
                            function: call.function,
                        })) } : {}),
                    }));
                    const response = await llmClientService.sendMessage(providerMessages, {
                        temperature: 0.2,
                        maxTokens: 1200,
                        tools: availableTools.map((tool) => ({
                            type: 'function',
                            function: { name: tool.name, description: tool.description, parameters: tool.parameters },
                        })),
                        priority: 'normal',
                        cacheScope: { agentId: 'ai-graph-builder', sessionId: graph.id },
                    });
                    if (response.error) throw new Error(response.error);
                    return { content: response.content, toolCalls: response.toolCalls };
                },
                {
                    tools,
                    maxRounds: 4,
                    totalToolLimit: 8,
                    sameToolLimit: 3,
                    runTool: async (name, args) => {
                        const latest = await graphBuilderService.get(activeGraph.id);
                        if (!latest) throw new Error('The active graph no longer exists.');
                        const result = await executeGraphBuilderTool(latest, name, args, (changes) =>
                            graphBuilderService.update(activeGraph.id, changes), {
                                createGraph: (input) => graphBuilderService.create(input),
                                previewAutoExpand: async (options) => {
                                    const preview = await graphBuilderService.previewAutoExpand(activeGraph.id, options);
                                    onAutoExpandPreview?.(preview);
                                    return preview;
                                },
                            });
                        activeGraph = result.graph;
                        onGraphChange(result.graph);
                        return result.message;
                    },
                    onToolCall: (info: ToolLoopToolCallInfo) => {
                        setActivity(info.ok ? 'Executed ' + info.name : 'Failed ' + info.name);
                        setEntries((current) => [...current, {
                            role: 'tool',
                            text: (info.ok ? '✓ ' : '✕ ') + info.name + ': ' + info.output,
                        }]);
                    },
                },
            );
            if (result.content.trim()) {
                setEntries((current) => [...current, { role: 'assistant', text: result.content }]);
            }
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : String(cause));
        } finally {
            setBusy(false);
            setActivity('');
        }
    };

    return (
        <aside aria-label={t("graphBuilder.chatRegion")} style={{
            border: '1px solid var(--border-subtle)', borderRadius: 12, background: 'var(--bg-elevated)',
            display: 'flex', flexDirection: 'column', minHeight: 360, maxHeight: 560, minWidth: 0,
        }}>
            <header style={{ padding: '12px 14px', borderBottom: '1px solid var(--border-subtle)', display: 'flex', alignItems: 'center', gap: 8 }}>
                <Bot size={17} />
                <strong style={{ fontSize: 13 }}>{t('graphBuilder.chatTitle')}</strong>
                <span style={{ marginLeft: 'auto', fontSize: 11, color: 'var(--text-tertiary)' }}>{Object.keys(graph.nodes).length} nodes in context</span>
            </header>
            <div aria-live="polite" style={{ padding: 12, overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: 9 }}>
                {entries.length === 0 && <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: 12 }}>{t('graphBuilder.chatIntro')}</p>}
                {entries.map((entry, index) => (
                    <div key={index} style={{
                        alignSelf: entry.role === 'user' ? 'flex-end' : 'stretch',
                        maxWidth: entry.role === 'user' ? '90%' : '100%',
                        padding: '8px 10px', borderRadius: 9,
                        background: entry.role === 'user' ? 'var(--accent-tint, rgba(99,102,241,0.12))' : 'var(--bg-secondary)',
                        color: 'var(--text-primary)', fontSize: 12, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere',
                    }}>
                        {entry.role === 'tool' && <Wrench size={12} style={{ display: 'inline', marginRight: 5 }} />}
                        {entry.text}
                    </div>
                ))}
                {busy && <div style={{ color: 'var(--text-tertiary)', fontSize: 12 }}>{activity || 'Thinking…'}</div>}
            </div>
            {error && <div role="alert" style={{ padding: '0 12px 8px', color: 'var(--error)', fontSize: 12 }}>{error}</div>}
            <form onSubmit={(event) => { event.preventDefault(); void send(); }} style={{ padding: 10, borderTop: '1px solid var(--border-subtle)', display: 'flex', gap: 7 }}>
                <textarea aria-label={t("graphBuilder.chatInput")} value={input} onChange={(event) => setInput(event.target.value)}
                    onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); void send(); } }}
                    placeholder={t("graphBuilder.chatPlaceholder")} rows={2} disabled={busy || disabled}
                    style={{ flex: 1, minWidth: 0, resize: 'vertical', border: '1px solid var(--border-default)', borderRadius: 8, padding: 9, background: 'var(--bg-secondary)', color: 'var(--text-primary)', font: 'inherit', fontSize: 12 }} />
                <button type="submit" aria-label={t("graphBuilder.sendMessage")} disabled={busy || disabled || !input.trim()}
                    style={{ alignSelf: 'flex-end', border: 0, borderRadius: 8, padding: 10, background: 'var(--accent)', color: 'white', cursor: 'pointer' }}>
                    <Send size={15} />
                </button>
            </form>
        </aside>
    );
};

export default GraphChatSidebar;
