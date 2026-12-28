import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import pkg from './package.json' with { type: 'json' };
import { visualizer } from 'rollup-plugin-visualizer';
import type { ProxyOptions } from 'vite';

function withProxyErrorHandler(opts: ProxyOptions): ProxyOptions {
    return {
        ...opts,
        configure: (proxy) => {
            // L-12: dev proxies forward *any* HTTP method by default — a
            // malicious localhost page could burn provider quota with e.g.
            // DELETE/PUT through /proxy/* (CORS blocks reading the response
            // but not sending the request). Allow only what LLM APIs use.
            proxy.on('proxyReq', (proxyReq) => {
                const method = proxyReq.method || '';
                if (method !== 'GET' && method !== 'POST' && method !== 'OPTIONS') {
                    proxyReq.destroy(new Error(`blocked proxy method: ${method}`));
                }
            });
            proxy.on('error', (err, _req, res) => {
                if ('writeHead' in res && !res.headersSent) {
                    try {
                        res.writeHead(502, { 'Content-Type': 'application/json' });
                        res.end(
                            JSON.stringify({
                                error: 'Proxy error',
                                message: err.message,
                                code: 'PROXY_ERROR',
                            }),
                        );
                    } catch {
                        /* ignore write errors after connection close */
                    }
                }
            });
        },
    };
}

// https://vite.dev/config/
export default defineConfig({
    base: process.env.VITE_BASE_PATH || '/',
    define: {
        'import.meta.env.VITE_APP_VERSION': JSON.stringify(pkg.version),
    },
    plugins: [
        react(),
        // Bundle analysis: `npm run build:analyze` (CI artifact). Generates
        // dist/stats.html with per-chunk sizes to spot oversized vendor buckets.
        ...(process.env.VITE_BUNDLE_ANALYZE === '1'
            ? [
                  visualizer({
                      filename: 'dist/stats.html',
                      gzipSize: true,
                      brotliSize: true,
                      template: 'treemap',
                  }),
              ]
            : []),
    ],
    // 8.11: both workers (sandbox, memory) are constructed with
    // `{ type: 'module' }` — build them as ES modules so ESM semantics
    // (top-level await, static imports) hold in prod, not IIFE.
    worker: {
        format: 'es',
    },
    resolve: {
        alias: {
            '@': path.resolve(__dirname, 'src'),
        },
    },
    build: {
        target: 'es2023',
        // P1.27: generate sourcemaps but keep them out of the shipped JS/CSS
        // (no `//# sourceMappingURL=` emitted). Maps are uploaded to
        // Sentry/Datadog by `scripts/upload-sourcemaps.mjs` and never served
        // to clients, so production source is not leaked.
        sourcemap: process.env.PERF_NO_SOURCEMAP === '1' ? false : 'hidden',
        minify: 'esbuild',
        chunkSizeWarningLimit: 700,
        rollupOptions: {
            input: {
                main: path.resolve(__dirname, 'index.html'),
                demo: path.resolve(__dirname, 'demo.html'),
            },
            external: [],
            output: {
                manualChunks(id) {
                    if (id.includes('node_modules')) {
                        // NOTE: specific buckets first — the broad `react`
                        // substring below also matches @xyflow/react,
                        // @tiptap/react and @react-aria/*, which used to be
                        // swallowed into vendor-react leaving their own
                        // vendor buckets dead.
                        if (id.includes('@xyflow')) {
                            return 'vendor-xyflow';
                        }
                        if (id.includes('@tiptap')) {
                            return 'vendor-tiptap';
                        }
                        if (id.includes('@react-aria')) {
                            return 'vendor-aria';
                        }
                        // AR5-01: monaco is ~2MB — keep it in its own chunk
                        // instead of the entry chunk.
                        // Match the actual runtime package only. A broad `monaco-editor` substring
                        // also catches `@monaco-editor/react`, making every lazy editor
                        // statically depend on the heavyweight Monaco runtime chunk.
                        if (id.includes('/node_modules/monaco-editor/')) {
                            return 'vendor-monaco';
                        }
                        if (
                            id.includes('react') ||
                            id.includes('react-dom') ||
                            id.includes('react-router')
                        ) {
                            return 'vendor-react';
                        }
                        if (
                            id.includes('lucide') ||
                            id.includes('zustand') ||
                            id.includes('zod') ||
                            id.includes('dexie')
                        ) {
                            return 'vendor-utils';
                        }

                        if (id.includes('framer-motion')) {
                            return 'vendor-motion';
                        }
                        if (id.includes('meriyah')) {
                            return 'vendor-ast';
                        }
                        if (id.includes('@orama')) {
                            return 'vendor-orama';
                        }
                        if (id.includes('dompurify')) {
                            return 'vendor-dompurify';
                        }
                        return; // keep other node_modules in the entry chunk
                    }
                    // ── Source code splitting ──
                    if (id.includes('src/kernel/services/debate-runtime/')) {
                        return 'kernel-debate';
                    }
                    if (id.includes('src/llm/')) {
                        return 'kernel-llm';
                    }
                },
            },
        },
    },
    server: {
        headers: {
            // L-13: dev CSP intentionally diverges from production (nginx):
            // 'unsafe-inline' scripts exist here only for Vite HMR. XSS
            // testing in dev therefore under-reports vs production — verify
            // findings against the nginx CSP before dismissing them.
            'Content-Security-Policy':
                "default-src 'self'; " +
                "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; " +
                "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; " +
                "font-src 'self' data: https://fonts.gstatic.com; " +
                // C-01: direct-call hosts for providers without /proxy/* routes
                // Local browser-use sidecar (loopback only; the sidecar binds 127.0.0.1).
                "connect-src 'self' http://localhost:3100 http://127.0.0.1:3100 https://generativelanguage.googleapis.com https://openrouter.ai https://integrate.api.nvidia.com https://api.groq.com https://api.cerebras.ai https://api.cloudflare.com https://api.openai.com https://api.together.xyz https://api.fireworks.ai https://api.deepseek.com https://api.moonshot.ai https://api.minimax.io https://dashscope-intl.aliyuncs.com https://api.blackbox.ai https://api.scaleway.ai https://api.cometapi.com https://models.inference.ai.azure.com https://api.mistral.ai https://api.cohere.com https://api-inference.huggingface.co https://api.perplexity.ai https://api.inceptionlabs.ai; " +
                "worker-src 'self' blob:; " +
                "img-src 'self' data: blob:;",
        },
        proxy: {
            '/proxy/gemini': withProxyErrorHandler({
                target:
                    process.env.VITE_PROXY_GEMINI || 'https://generativelanguage.googleapis.com',
                changeOrigin: true,
                rewrite: (path) => path.replace(/^\/proxy\/gemini/, ''),
                secure: true,
            }),
            '/proxy/openrouter': withProxyErrorHandler({
                target: process.env.VITE_PROXY_OPENROUTER || 'https://openrouter.ai',
                changeOrigin: true,
                rewrite: (path) => path.replace(/^\/proxy\/openrouter/, ''),
                secure: true,
            }),
            '/proxy/nvidia': withProxyErrorHandler({
                target: process.env.VITE_PROXY_NVIDIA || 'https://integrate.api.nvidia.com',
                changeOrigin: true,
                rewrite: (path) => path.replace(/^\/proxy\/nvidia/, ''),
                secure: true,
            }),
            '/proxy/groq': withProxyErrorHandler({
                target: process.env.VITE_PROXY_GROQ || 'https://api.groq.com/openai/v1',
                changeOrigin: true,
                rewrite: (path) => path.replace(/^\/proxy\/groq/, ''),
                secure: true,
            }),
            '/proxy/cerebras': withProxyErrorHandler({
                target: process.env.VITE_PROXY_CEREBRAS || 'https://api.cerebras.ai/v1',
                changeOrigin: true,
                rewrite: (path) => path.replace(/^\/proxy\/cerebras/, ''),
                secure: true,
            }),
            '/proxy/cloudflare': withProxyErrorHandler({
                target: process.env.VITE_PROXY_CLOUDFLARE || 'https://api.cloudflare.com/client/v4',
                changeOrigin: true,
                rewrite: (path) => path.replace(/^\/proxy\/cloudflare/, ''),
                secure: true,
            }),
            '/proxy/openai': withProxyErrorHandler({
                // C-02: target must include /v1 (like groq/cerebras) — the adapter's
                // baseUrl is https://api.openai.com/v1 and the rewrite strips the prefix.
                target: process.env.VITE_PROXY_OPENAI || 'https://api.openai.com/v1',
                changeOrigin: true,
                rewrite: (path) => path.replace(/^\/proxy\/openai/, ''),
                secure: true,
            }),
            '/proxy/mercury': withProxyErrorHandler({
                // Mercury 3 (Inception Labs) — OpenAI-compatible chat endpoint.
                target: process.env.VITE_PROXY_MERCURY || 'https://api.inceptionlabs.ai/v1',
                changeOrigin: true,
                rewrite: (path) => path.replace(/^\/proxy\/mercury/, ''),
                secure: true,
            }),
            // SEC-07: Fetch proxy for sandboxed URL fetching.
            // Default to the local CORS proxy (npm run proxy → :3002).
            // api.allorigins.win was removed as default — it's a privacy leak.
            '/proxy/fetch': withProxyErrorHandler({
                target: process.env.VITE_PROXY_FETCH || 'http://localhost:3002/fetch',
                changeOrigin: true,
                secure: false,
            }),
            '/api': {
                target: process.env.VITE_API_UPSTREAM || 'https://api.openrouter.ai',
                changeOrigin: true,
                secure: true,
            },
        },
    },
    preview: {
        port: 5173,
        host: true,
    },
});
