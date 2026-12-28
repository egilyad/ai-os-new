import { useEffect, useId, useState } from 'react';
import DOMPurify from 'dompurify';

let initializedTheme: string | null = null;

function ensureInit(mermaid: typeof import('mermaid').default, theme: string): void {
    if (initializedTheme !== theme) {
        // strict: no click handlers / foreign scripts from diagram source (LLM-generated code).
        const dark = ['dark', 'cyberpunk', 'nature', 'ocean', 'sunset', 'high-contrast'].includes(theme);
        mermaid.initialize({ startOnLoad: false, theme: dark ? 'dark' : 'default', securityLevel: 'strict' });
        initializedTheme = theme;
    }
}

/**
 * Renders a ```mermaid fence as SVG. Invalid syntax degrades to a plain
 * code block — a broken diagram never breaks the answer.
 */
export function MermaidDiagram({ code }: { code: string }): React.ReactNode {
    const rawId = useId();
    const id = `mmd-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
    const [svg, setSvg] = useState<string | null>(null);
    const [failed, setFailed] = useState(false);
    const [theme, setTheme] = useState('light');

    useEffect(() => {
        const root = document.documentElement;
        const syncTheme = () => setTheme(root.getAttribute('data-theme') || 'light');
        const observer = new MutationObserver(syncTheme);
        observer.observe(root, { attributes: true, attributeFilter: ['data-theme'] });
        syncTheme();
        return () => observer.disconnect();
    }, []);

    useEffect(() => {
        let cancelled = false;
        setSvg(null);
        setFailed(false);
        if (code.trim() === '') {
            setFailed(true);
            return;
        }
        (async () => {
            try {
                // Load the diagram engine only for an actual Mermaid block.
                const { default: mermaid } = await import('mermaid');
                if (cancelled) return;
                ensureInit(mermaid, theme);
                await mermaid.parse(code);
                const { svg } = await mermaid.render(id, code);
                if (!cancelled) setSvg(svg);
            } catch {
                if (!cancelled) setFailed(true);
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [code, id, theme]);

    if (failed) {
        return (
            <pre
                style={{
                    background: 'var(--surface-alt)',
                    borderRadius: 8,
                    padding: '1rem',
                    overflow: 'auto',
                    fontSize: '0.85rem',
                    margin: '0.5rem 0',
                    fontFamily: "'JetBrains Mono','Fira Code','Cascadia Code',monospace",
                }}
            >
                <code>{code}</code>
            </pre>
        );
    }
    if (!svg) {
        return (
            <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>
                Rendering diagram…
            </span>
        );
    }
    return (
        <div
            style={{
                background: 'var(--surface)',
                borderRadius: 8,
                padding: '1rem',
                margin: '0.5rem 0',
                overflow: 'auto',
            }}
            dangerouslySetInnerHTML={{
                __html: DOMPurify.sanitize(svg, { USE_PROFILES: { svg: true } }),
            }}
        />
    );
}
