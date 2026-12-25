import React from 'react';
import './passport-paper.css';
import { Link } from 'react-router-dom';
import { resolveWikiArticleHref } from '../../component-registry/wiki-link-resolver';
import { getComponentPassport } from '../../component-registry/selectors';
import type { ComponentPassport, ComponentStatusSet } from '../../component-registry/types';

interface ComponentInfoPageProps {
    componentId: string;
}

const STATUS_LABELS: Record<keyof ComponentStatusSet, string> = {
    documentation: 'Документация',
    repositoryAudit: 'Аудит репозитория',
    implementation: 'Реализация',
    menu: 'Пункт меню',
};

function StatusList({ statuses }: { statuses: ComponentStatusSet }) {
    return (
        <div
            style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                gap: '0.75rem',
            }}
        >
            {(Object.keys(STATUS_LABELS) as Array<keyof ComponentStatusSet>).map((key) => (
                <div
                    key={key}
                    className="sa-passport-status"
                    style={{
                        padding: '0.85rem 1rem',
                        border: '1px solid var(--border-subtle)',
                        borderRadius: 10,
                        background: 'var(--bg-elevated, var(--surface))',
                    }}
                >
                    <div style={{ color: 'var(--text-muted)', fontSize: '0.75rem', marginBottom: 6 }}>
                        {STATUS_LABELS[key]}
                    </div>
                    <div style={{ color: 'var(--text-main)', fontWeight: 650, fontSize: '0.9rem' }}>
                        {statuses[key].replaceAll('-', ' ')}
                    </div>
                </div>
            ))}
        </div>
    );
}

function Section({
    title,
    children,
}: {
    title: string;
    children: React.ReactNode;
}) {
    return (
        <section className="sa-passport-section" style={{ marginTop: '1.5rem' }}>
            <h2
                style={{
                    margin: '0 0 0.75rem',
                    color: 'var(--text-main)',
                    fontSize: '1rem',
                    fontWeight: 700,
                }}
            >
                {title}
            </h2>
            {children}
        </section>
    );
}

function ImplementationReferences({ passport }: { passport: ComponentPassport }) {
    const entries = Object.entries(passport.implementation).filter(([, value]) =>
        Array.isArray(value) ? value.length > 0 : Boolean(value),
    );

    if (entries.length === 0) return <p className="sa-passport-empty" style={{ color: 'var(--text-muted)' }}>Подтверждённые ссылки на реализацию пока не зарегистрированы.</p>;

    return (
        <ul style={{ margin: 0, paddingLeft: '1.25rem', color: 'var(--text-main)' }}>
            {entries.flatMap(([key, value]) => {
                const values = Array.isArray(value) ? value : [value];
                return values.map((entry, index) => (
                    <li key={`${key}-${index}`} style={{ margin: '0.35rem 0' }}>
                        <span style={{ color: 'var(--text-muted)' }}>{key}: </span>
                        <code>{String(entry)}</code>
                    </li>
                ));
            })}
        </ul>
    );
}

/** Read-only universal passport view for registered and planned components. */
export const ComponentInfoPage: React.FC<ComponentInfoPageProps> = ({ componentId }) => {
    const passport = getComponentPassport(componentId);

    if (!passport) {
        return (
            <main style={{ color: 'var(--text-main)' }}>
                <h1 style={{ marginTop: 0, fontSize: '1.25rem' }}>Паспорт компонента не найден</h1>
                <p>Компонент с ID <code>{componentId}</code>.</p>
            </main>
        );
    }

    return (
        <main
            className="sa-passport"
            data-testid="component-info-page"
            data-component-id={passport.id}
            style={{
                maxWidth: 1040,
                margin: '0 auto',
                padding: 0,
                color: 'var(--text-main)',
            }}
        >
            <header className="sa-passport-cover">
                <div
                    style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        gap: '0.5rem',
                        marginBottom: '0.5rem',
                        color: 'var(--text-muted)',
                        fontSize: '0.75rem',
                    }}
                >
                    <span>{passport.category.replaceAll('-', ' ')}</span>
                    <span aria-hidden="true">·</span>
                    <span>{passport.lifecycle}</span>
                </div>
                <h1 style={{ margin: '0 0 0.5rem', fontSize: '1.6rem', color: 'var(--text-main)' }}>
                    {passport.name}
                </h1>
                <p style={{ margin: 0, color: 'var(--text-muted)', lineHeight: 1.6 }}>
                    {passport.summary}
                </p>
            </header>

            <Section title="Назначение компонента">
                <p style={{ margin: 0, lineHeight: 1.7, color: 'var(--text-main)' }}>
                    {passport.purpose}
                </p>
            </Section>

            <Section title="Статус">
                <StatusList statuses={passport.statuses} />
            </Section>

            <Section title="Материалы компонента">
                {passport.documents.length === 0 ? (
                    <p className="sa-passport-empty" style={{ color: 'var(--text-muted)' }}>Материалы пока не зарегистрированы.</p>
                ) : (() => {
                    const groups: Array<{ title: string; kinds: string[] }> = [
                        { title: 'Исследование', kinds: ['research'] },
                        { title: 'Аудит репозитория', kinds: ['repository-audit'] },
                        { title: 'Подготовка и архитектура', kinds: ['architecture', 'data-model', 'coverage', 'events-contracts', 'repository-integration', 'file-tree', 'ui-spec'] },
                        { title: 'Техническое задание', kinds: ['engineering-spec', 'implementation-spec'] },
                        { title: 'План реализации', kinds: ['execution-plan'] },
                        { title: 'Тестирование', kinds: ['testing-spec'] },
                        { title: 'Открытые вопросы', kinds: ['open-questions'] },
                        { title: 'Другие материалы', kinds: ['other'] },
                    ];
                    const assigned = new Set(groups.flatMap((group) => group.kinds));
                    const grouped = groups.map((group) => ({
                        ...group,
                        documents: passport.documents.filter((document) => group.kinds.includes(document.kind)),
                    }));
                    const additionalDocuments = passport.documents.filter((document) => !assigned.has(document.kind));
                    const visibleGroups = [
                        ...grouped,
                        ...(additionalDocuments.length > 0
                            ? [{ title: 'Дополнительные материалы', kinds: [], documents: additionalDocuments }]
                            : []),
                    ];

                    return visibleGroups.map((group) => (
                        <div key={group.title} style={{ marginTop: '1rem' }}>
                            <h3 style={{ margin: '0 0 0.5rem', color: 'var(--text-main)', fontSize: '0.9rem' }}>
                                {group.title}
                            </h3>
                            {group.documents.length === 0 ? (
                                <p className="sa-passport-empty" style={{ color: 'var(--text-muted)', fontSize: '0.82rem' }}>
                                    Материалы этого раздела пока не зарегистрированы.
                                </p>
                            ) : (
                                <ul style={{ margin: 0, paddingLeft: '1.25rem' }}>
                                    {group.documents.map((document) => (
                                        <li key={document.id} style={{ margin: '0.65rem 0' }}>
                                            <div style={{ color: 'var(--text-main)', fontWeight: 600 }}>
                                                {document.wikiSlug && resolveWikiArticleHref(document.wikiSlug) ? (
                                                    <Link to={resolveWikiArticleHref(document.wikiSlug)!}>{document.title}</Link>
                                                ) : document.externalUrl ? (
                                                    <a href={document.externalUrl} target="_blank" rel="noreferrer">{document.title}</a>
                                                ) : document.title}
                                            </div>
                                            <div style={{ color: 'var(--text-muted)', fontSize: '0.8rem', marginTop: 3 }}>
                                                {document.kind.replaceAll('-', ' ')} · {document.status}
                                                {document.version ? ` · ${document.version}` : ''}
                                                {document.wikiSlug && resolveWikiArticleHref(document.wikiSlug)
                                                    ? ' · Wiki-страница привязана'
                                                    : ' · Wiki-ссылка не подтверждена'}
                                            </div>
                                            {!document.wikiSlug && !document.externalUrl && (
                                                <p style={{ margin: '0.25rem 0 0', color: 'var(--text-muted)', fontSize: '0.78rem' }}>
                                                    Ссылка на первоисточник пока не зарегистрирована.
                                                </p>
                                            )}
                                            {document.notes && (
                                                <p style={{ margin: '0.25rem 0 0', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                                                    {document.notes}
                                                </p>
                                            )}
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </div>
                    ));
                })()}
            </Section>

            <Section title="Связи с компонентами">
                {passport.relations.length === 0 ? (
                    <p className="sa-passport-empty" style={{ color: 'var(--text-muted)' }}>Связи с другими компонентами пока не зарегистрированы.</p>
                ) : (
                    <ul style={{ margin: 0, paddingLeft: '1.25rem' }}>
                        {passport.relations.map((relation, index) => {
                            const target = getComponentPassport(relation.targetId);
                            return (
                                <li key={`${relation.targetId}-${index}`} style={{ margin: '0.4rem 0' }}>
                                    <strong>{target?.name ?? relation.targetId}</strong>
                                    <span style={{ color: 'var(--text-muted)' }}> — {relation.kind}</span>
                                    {relation.reason && <div style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>{relation.reason}</div>}
                                </li>
                            );
                        })}
                    </ul>
                )}
            </Section>

            <Section title="Текущая реализация и точки интеграции">
                <ImplementationReferences passport={passport} />
            </Section>

            {passport.notes && passport.notes.length > 0 && (
                <Section title="Примечания">
                    <ul style={{ margin: 0, paddingLeft: '1.25rem', color: 'var(--text-muted)' }}>
                        {passport.notes.map((note, index) => (
                            <li key={index} style={{ margin: '0.4rem 0', lineHeight: 1.5 }}>{note}</li>
                        ))}
                    </ul>
                </Section>
            )}
        </main>
    );
};

export default ComponentInfoPage;
