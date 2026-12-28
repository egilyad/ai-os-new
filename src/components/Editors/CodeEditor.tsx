import React from 'react';
import Editor, { loader } from '@monaco-editor/react';

// AR5-01: keep Monaco self-hosted for the production CSP, but load its runtime
// only when CodeEditor is mounted instead of adding it to the app's static graph.

interface CodeEditorProps {
    value: string;
    onChange: (value: string) => void;
    language?: string;
    height?: number;
    readonly?: boolean;
    minimap?: boolean;
}

const SUPPORTED_LANGUAGES = [
    { id: 'typescript', label: 'TypeScript' },
    { id: 'javascript', label: 'JavaScript' },
    { id: 'json', label: 'JSON' },
    { id: 'yaml', label: 'YAML' },
    { id: 'markdown', label: 'Markdown' },
    { id: 'html', label: 'HTML' },
    { id: 'css', label: 'CSS' },
    { id: 'python', label: 'Python' },
    { id: 'plaintext', label: 'Plain Text' },
];

export const CodeEditor: React.FC<CodeEditorProps> = ({
    value,
    onChange,
    language = 'typescript',
    height = 400,
    readonly,
    minimap,
}) => {
    const [lang, setLang] = React.useState(language);
    const [editorTheme, setEditorTheme] = React.useState<'vs' | 'vs-dark'>('vs');
    const [monacoReady, setMonacoReady] = React.useState(false);
    const [monacoError, setMonacoError] = React.useState(false);

    React.useEffect(() => {
        let active = true;

        import('monaco-editor')
            .then((monaco) => {
                loader.config({ monaco });
                if (active) setMonacoReady(true);
            })
            .catch((error: unknown) => {
                console.error('Monaco runtime failed to load:', error);
                if (active) setMonacoError(true);
            });

        return () => {
            active = false;
        };
    }, []);

    React.useEffect(() => {
        const root = document.documentElement;
        const syncTheme = () => {
            const theme = root.getAttribute('data-theme') || 'light';
            setEditorTheme(['dark', 'cyberpunk', 'nature', 'ocean', 'sunset', 'high-contrast'].includes(theme) ? 'vs-dark' : 'vs');
        };
        const observer = new MutationObserver(syncTheme);
        observer.observe(root, { attributes: true, attributeFilter: ['data-theme'] });
        syncTheme();
        return () => observer.disconnect();
    }, []);

    return (
        <div
            style={{
                border: '1px solid var(--border-default)',
                borderRadius: '8px',
                overflow: 'hidden',
            }}
        >
            <div
                style={{
                    display: 'flex',
                    gap: '0.3rem',
                    padding: '0.3rem 0.5rem',
                    borderBottom: '1px solid var(--border-subtle)',
                    background: 'var(--surface-alt)',
                    alignItems: 'center',
                }}
            >
                <select
                    value={lang}
                    onChange={(e) => setLang(e.target.value)}
                    style={{
                        padding: '0.15rem 0.4rem',
                        borderRadius: '4px',
                        border: '1px solid var(--border-default)',
                        background: 'var(--bg-main)',
                        color: 'var(--text-main)',
                        fontSize: '0.7rem',
                    }}
                >
                    {SUPPORTED_LANGUAGES.map((l) => (
                        <option key={l.id} value={l.id}>
                            {l.label}
                        </option>
                    ))}
                </select>
                <div style={{ flex: 1 }} />
                {!readonly && (
                    <button
                        onClick={() => onChange(value)}
                        style={{
                            padding: '0.15rem 0.5rem',
                            borderRadius: '4px',
                            border: 'none',
                            background: 'var(--accent-tint)',
                            color: 'var(--accent)',
                            cursor: 'pointer',
                            fontSize: '0.7rem',
                        }}
                    >
                        Apply
                    </button>
                )}
            </div>
            {monacoError ? (
                <div
                    role="status"
                    style={{
                        height,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: 'var(--text-muted)',
                        fontSize: '0.8rem',
                    }}
                >
                    Editor could not be loaded.
                </div>
            ) : !monacoReady ? (
                <div
                    style={{
                        height,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: 'var(--text-muted)',
                        fontSize: '0.8rem',
                    }}
                >
                    Loading editor...
                </div>
            ) : (
                <Editor
                    height={height}
                    language={lang}
                    value={value}
                    onChange={(v) => {
                        if (v !== undefined) onChange(v);
                    }}
                    options={{
                        readOnly: readonly,
                        minimap: { enabled: minimap ?? false },
                        fontSize: 13,
                        lineNumbers: 'on',
                        scrollBeyondLastLine: false,
                        wordWrap: 'on',
                        theme: editorTheme,
                        padding: { top: 8 },
                    }}
                />
            )}
        </div>
    );
};

export default CodeEditor;
