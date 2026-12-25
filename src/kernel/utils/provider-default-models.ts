/** Single source of truth for per-provider default model names.
 *  All production code should import from here instead of hardcoding model strings. */
/**
 * Capability-specific Google model IDs.
 * Keep specialized endpoints separate: image generation and embeddings are not
 * interchangeable with GenerateContent chat models.
 */
/** Local safety policy: never invoke Gemini Developer API paid-only tools/features. */
export const GEMINI_FREE_TIER_ONLY = true;
/** Providers permitted by the current free-only routing policy, in preference order. */
export const FREE_TIER_ROUTING_PROVIDERS = ['gemini', 'groq'] as const;

export const GEMINI_MODEL_CONFIG = {
    chat: 'gemini-3.8-flash',
    chatFallbacks: ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'],
    // Current native Gemini embedding model. Persisted vector spaces must be re-indexed on model changes.
    embedding: 'gemini-embedding-2',
    // Nano Banana uses a different API surface; do not route through legacy Imagen SDK call.
    imageGeneration: 'imagen-3.0-generate-001',
    imageGenerationNext: 'gemini-nano-banana-3',
    liveConversation: 'gemini-3.8-flash',
    computerUse: 'gemini-3.5-flash',
} as const;

export const PROVIDER_DEFAULT_MODELS: Record<string, string> = {
    // Groq Oct-2026: production pins are openai/gpt-oss-120b + 20b
    // (llama-3.3-70b/3.1-8b deprecated for free/dev 2026-08-16; Llama 4
    // Maverick/Scout never listed publicly). Verified 2026-10-02.
    groq: 'openai/gpt-oss-120b',
    gemini: GEMINI_MODEL_CONFIG.chat,
    gemini_flash: GEMINI_MODEL_CONFIG.chat,
    gemini_pro: 'gemini-3.1-pro',
    anthropic: 'claude-3-5-sonnet',
    openrouter: 'meta-llama/llama-3.1-8b-instruct',
    // NVIDIA NIM Oct-2026: gpt-oss served on the API (llama-4-maverick
    // 410). Verified 2026-10-02.
    nvidia: 'openai/gpt-oss-120b',
    openai: 'gpt-4o',
    cerebras: 'cerebras-gpt-3.5',
    cloudflare: '@cf/meta/llama-3.1-8b-instruct',
    deepseek: 'deepseek-chat',
    kimi: 'kimi-k2',
    minimax: 'MiniMax-M1',
    qwen: 'qwen3-max',
    mercury: 'mercury-3',
    inception: 'mercury-3',
};

/** Gemini models whose Standard text input/output are listed as Free Tier in the
 *  Gemini Developer API pricing table. This does not include paid tools/features
 *  such as Search Grounding, Computer Use, image generation, or explicit caching;
 *  project-level Free Tier eligibility and quotas remain account-specific. */
export const GEMINI_FREE_TEXT_MODELS: readonly string[] = [
    GEMINI_MODEL_CONFIG.chat,
    ...GEMINI_MODEL_CONFIG.chatFallbacks,
    'gemini-3.6-flash',
];

/** Preferred models for each provider (ordered by quality). */
export const PROVIDER_PREFERRED_MODELS: Record<string, string[]> = {
    groq: ['openai/gpt-oss-120b', 'openai/gpt-oss-20b'],
    gemini: [GEMINI_MODEL_CONFIG.chat, ...GEMINI_MODEL_CONFIG.chatFallbacks],
    anthropic: ['claude-3-5-sonnet', 'claude-3-haiku', 'claude-3-opus'],
    nvidia: ['openai/gpt-oss-120b', 'openai/gpt-oss-20b'],
    'nvidia-nim': ['openai/gpt-oss-120b', 'openai/gpt-oss-20b'],
    deepseek: ['deepseek-chat', 'deepseek-reasoner'],
    kimi: ['kimi-k2', 'kimi-k2-thinking'],
    minimax: ['MiniMax-M1'],
    qwen: ['qwen3-max', 'qwen3-plus', 'qwen3-30b-a3b'],
    mercury: ['mercury-3'],
};

/**
 * Resolve a safe model id for a provider. For Mercury (Inception Labs) the
 * API is strict about which model ids it accepts, so we never send an arbitrary
 * entry from availableModels — we always fall back to the known-valid mercury-3.
 */
export function resolveProviderModel(
    provider: string,
    preferred?: string,
    availableModels?: string[],
): string | undefined {
    const p = provider.toLowerCase();
    if (p === 'mercury' || p === 'inception') {
        return preferred && preferred !== 'auto' ? preferred : 'mercury-3';
    }
    if (preferred && preferred !== 'auto') return preferred;
    return availableModels?.find((m) => m && m !== 'auto') ?? PROVIDER_DEFAULT_MODELS[p];
}

export const PROVIDER_DISPLAY_NAMES: Record<string, string> = {
    groq: 'Groq',
    gemini: 'Google',
    gemini_flash: 'Google',
    gemini_pro: 'Google',
    anthropic: 'Anthropic',
    openrouter: 'OpenRouter',
    nvidia: 'NVIDIA',
    'nvidia-nim': 'NVIDIA',
    openai: 'OpenAI',
    cerebras: 'Cerebras',
    cloudflare: 'Cloudflare',
    deepseek: 'DeepSeek',
    kimi: 'Moonshot',
    minimax: 'MiniMax',
    qwen: 'Qwen',
    mercury: 'Mercury',
};
