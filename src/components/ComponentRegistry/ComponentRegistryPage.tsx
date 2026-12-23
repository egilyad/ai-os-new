import React from 'react';
import { Link } from 'react-router-dom';
import { listComponentPassports } from '../../component-registry/selectors';

const STATUS_LABELS: Record<string, string> = {
    verified: 'Проверен',
    implemented: 'Реализован',
    'partially-implemented': 'Частично реализован',
    'in-progress': 'В работе',
    planned: 'Запланирован',
    'not-started': 'Не начат',
    blocked: 'Заблокирован',
};

export const ComponentRegistryPage: React.FC = () => {
    const passports = listComponentPassports();

    return (
        <main
            data-testid="component-registry-page"
            style={{
                maxWidth: 1120,
                margin: '0 auto',
                padding: '0.5rem 0 2rem',
                color: 'var(--text-main)',
            }}
        >
            <header style={{ marginBottom: '1.25rem' }}>
                <h1 style={{ margin: '0 0 0.5rem', color: 'var(--text-main)', fontSize: '1.6rem' }}>
                    Реестр компонентов
                </h1>
                <p style={{ margin: 0, color: 'var(--text-muted)', lineHeight: 1.6 }}>
                    Единый каталог паспортов, документации, состояния реализации и точек интеграции.
                </p>
            </header>

            <div
                style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
                    gap: '0.85rem',
                }}
            >
                {passports.map((passport) => (
                    <Link
                        key={passport.id}
                        to={`/components/${passport.id}`}
                        style={{
                            display: 'block',
                            padding: '1rem',
                            border: '1px solid var(--border-subtle)',
                            borderRadius: 10,
                            background: 'var(--surface-secondary, rgba(255,255,255,0.025))',
                            color: 'inherit',
                            textDecoration: 'none',
                        }}
                    >
                        <div style={{ color: 'var(--text-muted)', fontSize: '0.72rem', marginBottom: 6 }}>
                            {passport.category.replaceAll('-', ' ')}
                        </div>
                        <h2 style={{ margin: '0 0 0.45rem', fontSize: '1rem', color: 'var(--text-main)' }}>
                            {passport.name}
                        </h2>
                        <p style={{ margin: '0 0 0.85rem', color: 'var(--slate-400)', fontSize: '0.84rem', lineHeight: 1.5 }}>
                            {passport.summary}
                        </p>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', fontSize: '0.72rem' }}>
                            <span style={{ color: 'var(--text-main)' }}>
                                Реализация: {STATUS_LABELS[passport.statuses.implementation] ?? passport.statuses.implementation}
                            </span>
                            <span style={{ color: 'var(--slate-500)' }}>·</span>
                            <span style={{ color: 'var(--slate-400)' }}>
                                Документация: {passport.statuses.documentation}
                            </span>
                        </div>
                    </Link>
                ))}
            </div>
        </main>
    );
};

export default ComponentRegistryPage;
