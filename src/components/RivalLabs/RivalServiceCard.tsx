import { useState } from 'react';
import { useTranslation } from '../../i18n/useTranslation';
import { Button } from '../../components/Common';
import type { RivalServiceDef } from './rivalLabsConfig';
import { RivalInputValidationError } from './rivalInputValidationError';

function stringify(value: unknown): string {
    try {
        if (typeof value === 'string') return value;
        return JSON.stringify(value, null, 2) ?? String(value);
    } catch {
        return String(value);
    }
}

const fieldStyle = {
    width: '100%',
    boxSizing: 'border-box' as const,
    marginBottom: '0.35rem',
    background: 'var(--bg-elevated)',
    color: 'inherit',
    border: '1px solid var(--border-subtle)',
    borderRadius: 6,
    padding: '0.3rem 0.5rem',
    font: 'inherit',
};

export default function RivalServiceCard({ def }: { def: RivalServiceDef }) {
    const { t } = useTranslation();
    const [a, setA] = useState('');
    const [b, setB] = useState('');
    const [values, setValues] = useState<Record<string, string>>({});
    const [busy, setBusy] = useState(false);
    const [result, setResult] = useState<string | null>(null);
    const [failed, setFailed] = useState(false);
    const [armed, setArmed] = useState(false);
    const [approvalPreview, setApprovalPreview] = useState<string | null>(null);
    const [validationError, setValidationError] = useState<string | null>(null);

    const run = async () => {
        if (def.requiresConfirmation && !armed) {
            setBusy(true);
            setFailed(false);
            setValidationError(null);
            setResult(null);
            try {
                const args = def.mapFields ? def.mapFields(values) : def.map(a, b);
                const preview = def.preview
                    ? await def.preview(a, b, values)
                    : { action: def.title, method: def.method, arguments: args };
                setApprovalPreview(stringify(preview));
                setArmed(true);
            } catch (e) {
                if (e instanceof RivalInputValidationError) {
                    setValidationError(e.message);
                } else {
                    console.error(`[RivalLabs:${def.key}:preview]`, e);
                    setFailed(true);
                }
            } finally {
                setBusy(false);
            }
            return;
        }
        setArmed(false);
        setBusy(true);
        setFailed(false);
        setValidationError(null);
        setResult(null);
        try {
            // Validate and map structured inputs before resolving a lazy service.
            // This keeps user-input errors visible even when the runtime is unavailable.
            const args = def.mapFields ? def.mapFields(values) : def.map(a, b);
            if (def.run) {
                setResult(stringify(await def.run(a, b)));
            } else {
                const target = def.svc as unknown as Record<string, (...args: never[]) => Promise<unknown>>;
                const fn = target[def.method];
                if (!fn) throw new Error(`Unknown RivalLabs method: ${def.method}`);
                setResult(stringify(await fn(...(args as never[]))));
            }
        } catch (e) {
            console.error(`[RivalLabs:${def.key}]`, e);
            const message = e instanceof Error ? e.message : String(e);
            if (e instanceof RivalInputValidationError) {
                setValidationError(message);
            } else {
                setFailed(true);
            }
        } finally {
            setBusy(false);
        }
    };

    return (
        <div style={{ border: '1px solid var(--border-default)', borderRadius: 8, padding: '0.6rem 0.75rem', background: 'var(--surface)' }}>
            <div style={{ fontWeight: 600, marginBottom: '0.4rem' }}>{def.title}</div>
            {def.fields ? (
                <div>
                    {def.fields.map((field) => (
                        <label key={field.key} style={{ display: 'block', fontSize: '0.78rem', marginBottom: '0.15rem' }}>
                            {field.label}
                            {field.multiline ? (
                                <textarea
                                    aria-label={field.label}
                                    placeholder={field.placeholder ?? field.label}
                                    value={values[field.key] ?? ''}
                                    disabled={busy}
                                    onChange={(e) => { setArmed(false); setApprovalPreview(null); setValues((prev) => ({ ...prev, [field.key]: e.target.value })); }}
                                    rows={3}
                                    style={{ ...fieldStyle, resize: 'vertical' }}
                                />
                            ) : (
                                <input
                                    aria-label={field.label}
                                    placeholder={field.placeholder ?? field.label}
                                    value={values[field.key] ?? ''}
                                    disabled={busy}
                                    onChange={(e) => { setArmed(false); setApprovalPreview(null); setValues((prev) => ({ ...prev, [field.key]: e.target.value })); }}
                                    style={fieldStyle}
                                />
                            )}
                        </label>
                    ))}
                </div>
            ) : (
                <>
                    {def.args !== 'none' && (
                        <input aria-label={t('rivalLabs.inputA')} placeholder={t('rivalLabs.inputA')} value={a} disabled={busy}
                            onChange={(e) => { setArmed(false); setApprovalPreview(null); setA(e.target.value); }} style={fieldStyle} />
                    )}
                    {def.args === 'ab' && (
                        <input aria-label={t('rivalLabs.inputB')} placeholder={t('rivalLabs.inputB')} value={b} disabled={busy}
                            onChange={(e) => { setArmed(false); setApprovalPreview(null); setB(e.target.value); }} style={fieldStyle} />
                    )}
                </>
            )}
            {def.precondition && (
                <p style={{ margin: '0.35rem 0', color: 'var(--text-muted)', fontSize: '0.75rem' }}>
                    Before running: {def.precondition}
                </p>
            )}
            {def.behaviorNote && (
                <p style={{ margin: '0.35rem 0', color: 'var(--text-muted)', fontSize: '0.75rem' }}>
                    Capability note: {def.behaviorNote}
                </p>
            )}
            {armed && (
                <div role="alert" style={{ border: '1px solid var(--warning)', borderRadius: 6, padding: '0.5rem', marginTop: '0.4rem' }}>
                    <div style={{ fontWeight: 600, marginBottom: '0.25rem' }}>Review before execution</div>
                    <pre style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word', fontSize: '0.72rem', maxHeight: 180, overflow: 'auto' }}>
                        {approvalPreview}
                    </pre>
                    <p style={{ color: 'var(--warning)', fontSize: '0.78rem' }}>
                        Confirm only if the target and operation shown above are correct.
                    </p>
                </div>
            )}
            <div style={{ display: 'flex', gap: '0.4rem' }}>
                <Button variant="secondary" size="sm" disabled={busy} onClick={() => void run()}>
                    {busy ? t('rivalLabs.running') : armed ? 'Confirm action' : t('rivalLabs.run')}
                </Button>
                {armed && (
                    <Button variant="secondary" size="sm" disabled={busy} onClick={() => { setArmed(false); setApprovalPreview(null); }}>
                        Cancel
                    </Button>
                )}
            </div>
            {validationError && <p role="alert" style={{ color: 'var(--warning)', fontSize: '0.78rem' }}>{validationError}</p>}
            {failed && <p role="alert" style={{ color: 'var(--error)' }}>{t('rivalLabs.error.generic')}</p>}
            {result !== null && (
                <pre style={{ marginTop: '0.4rem', fontSize: '0.75rem', whiteSpace: 'pre-wrap', wordBreak: 'break-word', maxHeight: 220, overflow: 'auto' }}>
                    {result}
                </pre>
            )}
        </div>
    );
}
