import type { SemanticRouteRule } from '../types/routing-types';
import type { RequestClassification } from './router-types';
import { GEMINI_MODEL_CONFIG } from '../utils/provider-default-models';

export function matchSemanticRule(
    rules: SemanticRouteRule[],
    cls: RequestClassification,
): SemanticRouteRule | null {
    const sorted = [...rules].sort((a, b) => b.priority - a.priority);
    for (const rule of sorted) {
        const c = rule.condition;
        if (c.intents && !c.intents.includes(cls.intent)) continue;
        if (c.languages && !c.languages.includes(cls.language)) continue;
        if (c.complexities && !c.complexities.includes(cls.complexity)) continue;
        if (c.isCode !== undefined && c.isCode !== cls.isCode) continue;
        if (c.isLong !== undefined && c.isLong !== cls.isLong) continue;
        if (c.isMultimodal !== undefined && c.isMultimodal !== cls.isMultimodal) continue;
        return rule;
    }
    return null;
}

export const DEFAULT_SEMANTIC_RULES: SemanticRouteRule[] = [
    {
        id: 'code-ru',
        label: 'Код на русском → Gemini',
        condition: { intents: ['code'], languages: ['ru'] },
        target: { provider: 'gemini', model: GEMINI_MODEL_CONFIG.chat },
        priority: 100,
    },
    {
        id: 'code-en',
        label: 'Code → Gemini',
        condition: { intents: ['code'] },
        target: { provider: 'gemini', model: GEMINI_MODEL_CONFIG.chat },
        priority: 90,
    },
    {
        id: 'math',
        label: 'Math → Gemini',
        condition: { intents: ['math'] },
        target: { provider: 'gemini', model: GEMINI_MODEL_CONFIG.chat },
        priority: 80,
    },
    {
        id: 'creative',
        label: 'Creative → Gemini',
        condition: { intents: ['creative'] },
        target: { provider: 'gemini', model: GEMINI_MODEL_CONFIG.chat },
        priority: 70,
    },
    {
        id: 'analysis-ru',
        label: 'Анализ на русском → Gemini',
        condition: { intents: ['analysis'], languages: ['ru'] },
        target: { provider: 'gemini', model: GEMINI_MODEL_CONFIG.chat },
        priority: 60,
    },
    {
        id: 'factual',
        label: 'Factual → Gemini',
        condition: { intents: ['factual'] },
        target: { provider: 'gemini', model: GEMINI_MODEL_CONFIG.chat },
        priority: 50,
    },
    {
        id: 'complex-reasoning',
        label: 'Complex reasoning → Gemini',
        condition: { complexities: ['complex'], intents: ['analysis'] },
        target: { provider: 'gemini', model: GEMINI_MODEL_CONFIG.chat },
        priority: 40,
    },
];
