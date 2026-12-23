import type React from 'react';
import { Folder, LayoutDashboard, MessageSquare, Scale, Crown, Bot, Brain, FlaskConical, Plug, Wallet, Shield, Cable, Workflow, Satellite, Microscope, Stethoscope, BookOpen, Settings, Globe, Dices } from 'lucide-react';

// Stable section identity: do not derive a folder's appearance from its first app.
const SECTION_VISUALS: Record<string, { icon: React.ElementType; color: string }> = {
    'section-dashboard': { icon: LayoutDashboard, color: '#64748b' },
    'section-chat': { icon: MessageSquare, color: '#0284c7' },
    'section-debates': { icon: Scale, color: '#7c3aed' },
    'section-debate-strategy': { icon: Crown, color: '#7c3aed' },
    'section-agents': { icon: Bot, color: '#c96442' },
    'section-memory': { icon: Brain, color: '#059669' },
    'section-research': { icon: Microscope, color: '#059669' },
    'section-ai-providers': { icon: Plug, color: '#0284c7' },
    'section-budget': { icon: Wallet, color: '#d97706' },
    'section-security': { icon: Shield, color: '#64748b' },
    'section-integrations': { icon: Cable, color: '#0284c7' },
    'section-techniques': { icon: FlaskConical, color: '#d97706' },
    'section-fleet': { icon: Satellite, color: '#c96442' },
    'section-lab': { icon: Microscope, color: '#d97706' },
    'section-diagnostics': { icon: Stethoscope, color: '#64748b' },
    'section-wiki': { icon: BookOpen, color: '#059669' },
    'section-system': { icon: Settings, color: '#64748b' },
    'section-google': { icon: Globe, color: '#0284c7' },
    'section-other': { icon: Folder, color: '#64748b' },
    'section-randoms': { icon: Dices, color: '#d97706' },
    'section-component-passports': { icon: Workflow, color: '#64748b' },
};
export const sectionVisual = (id: string) => SECTION_VISUALS[id] ?? { icon: Folder, color: '#64748b' };

