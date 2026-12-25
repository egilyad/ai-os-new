import { MessageSquare, Bot, Zap, Shield } from 'lucide-react';
import type { TranslationKey } from '../../i18n/translations';

interface Props {
    t: (key: TranslationKey) => string;
}

const FEATURES = (t: (key: TranslationKey) => string) => [
    { icon: <MessageSquare size={16} />, label: t('onboarding.feature_chat') },
    { icon: <Bot size={16} />, label: t('onboarding.feature_debates') },
    { icon: <Zap size={16} />, label: t('onboarding.feature_agents') },
    { icon: <Shield size={16} />, label: t('onboarding.feature_private') },
];

const WelcomeStep: React.FC<Props> = ({ t }) => (
    <div className="sa-welcome">
        <img className="sa-welcome-mark" src={`${import.meta.env.BASE_URL}superagents-mark.svg`} alt="SuperAgents OS" />
        <h2>{t('onboarding.welcome_title')}</h2>
        <p className="sa-welcome-subtitle">{t('onboarding.welcome_subtitle')}</p>
        <div className="sa-welcome-features">
            {FEATURES(t).map((f) => (
                <div className="sa-welcome-feature" key={f.label}>{f.icon}{f.label}</div>
            ))}
        </div>
        <p className="sa-welcome-hint">{t('onboarding.welcome_skip_hint')}</p>
    </div>
);

export default WelcomeStep;
