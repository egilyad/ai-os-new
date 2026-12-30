import { useState } from 'react';
import { useTranslation } from '../../i18n/useTranslation';
import { Button } from '../../components/Common';
import type { RivalServiceDef } from './rivalLabsConfig';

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
    const [validationError, setValidationError] = useState<string | null>(null);
    const [approvalPending, setApprovalPending] = useState(false);
    const [approvalPreview, setApprovalPreview] = useState<string | null>(null);

    const run = async (confirmed = false) => {
        setBusy(true);
        setFailed(false);
        setValidationError(null);
        setResult(null);
        try {
            if (def.requiresApproval && !confirmed) {
                const preview = def.preview
                    ? await def.preview(a, b, values)
                    : { action: def.title, inputs: def.fields ? values : { inputA: a, inputB: b } };
                setApprovalPreview(stringify(preview));
                setApprovalPending(true);
                return;
            }
            setApprovalPending(false);
            setApprovalPreview(null);
            if (def.run) {
                setResult(stringify(await def.run(a, b)));
            } else {
                const target = def.svc as unknown as Record<string, (...args: never[]) => Promise<unknown>>;
                const fn = target[def.method];
                if (!fn) throw new Error(`Unknown RivalLabs method: ${def.method}`);
                const args = def.mapFields ? def.mapFields(values) : def.map(a, b);
                setResult(stringify(await fn(...(args as never[]))));
            }
        } catch (e) {
            console.error(`[RivalLabs:${def.key}]`, e);
            const message = e instanceof Error ? e.message : String(e);
            if (/required field|expected .*json|expected a number|must be|provide at least/i.test(message)) {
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
                                    onChange={(e) => setValues((prev) => ({ ...prev, [field.key]: e.target.value }))}
                                    rows={3}
                                    style={{ ...fieldStyle, resize: 'vertical' }}
                                />
                            ) : (
                                <input
                                    aria-label={field.label}
                                    placeholder={field.placeholder ?? field.label}
                                    value={values[field.key] ?? ''}
                                    onChange={(e) => setValues((prev) => ({ ...prev, [field.key]: e.target.value }))}
                                    style={fieldStyle}
                                />
                            )}
                        </label>
                    ))}
                </div>
            ) : (
                <>
                    {def.args !== 'none' && (
                        <input aria-label={t('rivalLabs.inputA')} placeholder={t('rivalLabs.inputA')} value={a}
                            onChange={(e) => setA(e.target.value)} style={fieldStyle} />
                    )}
                    {def.args === 'ab' && (
                        <input aria-label={t('rivalLabs.inputB')} placeholder={t('rivalLabs.inputB')} value={b}
                            onChange={(e) => setB(e.target.value)} style={fieldStyle} />
                    )}
                </>
            )}
            {approvalPending && approvalPreview !== null && (
                <div role="alert" style={{ border: '1px solid var(--warning)', borderRadius: 6, padding: '0.5rem', marginTop: '0.4rem' }}>
                    <div style={{ fontWeight: 600, marginBottom: '0.25rem' }}>Review before execution</div>
                    <pre style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word', fontSize: '0.72rem', maxHeight: 180, overflow: 'auto' }}>
                        {approvalPreview}
                    </pre>
                    <div style={{ display: 'flex', gap: '0.4rem' }}>
                        <Button variant="secondary" size="sm" disabled={busy} onClick={() => void run(true)}>
                            {busy ? t('rivalLabs.running') : 'Confirm and run'}
                        </Button>
                        <Button variant="secondary" size="sm" disabled={busy} onClick={() => { setApprovalPending(false); setApprovalPreview(null); }}>
                            Cancel
                        </Button>
                    </div>
                </div>
            )}
            {!approvalPending && (
                <Button variant="secondary" size="sm" disabled={busy} onClick={() => void run()}>
                    {busy ? t('rivalLabs.running') : t('rivalLabs.run')}
                </Button>
            )}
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
