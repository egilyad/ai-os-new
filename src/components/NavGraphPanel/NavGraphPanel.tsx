import React from 'react';
import { useNavigate } from 'react-router-dom';
import { getNavigationSections } from '../../route-registry';
import { useTranslation } from '../../i18n/useTranslation';
import { sectionVisual } from '../../navigation-visuals';
import VisGraph, { type VisGraphNode, type VisGraphEdge } from '../Common/VisGraph';

const NavGraphPanel: React.FC = () => {
    const { t } = useTranslation();
    const navigate = useNavigate();

    const { nodes, edges } = (() => {
        const nodes: VisGraphNode[] = [];
        const edges: VisGraphEdge[] = [];

        getNavigationSections().forEach((section) => {
            const color = sectionVisual(section.id).color;
            const sectionNodeId = `section:${section.id}`;
            nodes.push({
                id: sectionNodeId,
                label: t(section.labelKey),
                color,
                size: 34,
                title: `${t(section.labelKey)} · ${section.items.length} панелей`,
            });

            for (const item of section.items) {
                const nodeId = `nav:${item.id}`;
                nodes.push({
                    id: nodeId,
                    label: item.label ?? t(item.labelKey),
                    color,
                    size: 12,
                    title: `${item.label ?? t(item.labelKey)}\nраздел: ${t(section.labelKey)}`,
                    openTarget: item.path ?? item.id,
                });
                edges.push({ id: `e:${section.id}:${item.id}`, from: nodeId, to: sectionNodeId, color, width: 1 });
            }
        });

        return { nodes, edges };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    })();

    return (
        <div style={{ height: '100%', display: 'flex', flexDirection: 'column', padding: '0.75rem 1rem', gap: '0.5rem' }}>
            <div>
                <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>Граф навигации</h2>
                <p style={{ margin: '0.2rem 0 0', fontSize: 13, color: 'var(--slate-400)' }}>
                    Разделы (крупные узлы) → панели. Клик по панели открывает её. Зум, панорамирование, перетаскивание.
                </p>
            </div>
            <div style={{ flex: 1, minHeight: 0 }}>
                <VisGraph
                    nodes={nodes}
                    edges={edges}
                    onClickNode={(n) => {
                        const target = n.openTarget as string | undefined;
                        if (target) navigate(target.startsWith('/') ? target : `/${target}`);
                    }}
                    height={640}
                />
            </div>
        </div>
    );
};

export default NavGraphPanel;
