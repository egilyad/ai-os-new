import React from 'react';
import { AppLayout } from './components/AppLayout';
import { ResponsiveShell } from './components/Layout/ResponsiveShell';
import CommandPalette from './components/Common/CommandPalette';
import NotificationToasts from './components/NotificationToasts';

// Opt-in wall-clock marker for the first shell commit (not hub readiness).
let shellCommitMeasured = false;

const App: React.FC = () => {
    React.useEffect(() => {
        if (import.meta.env.VITE_DEBUG_STARTUP === 'true' && !shellCommitMeasured) {
            shellCommitMeasured = true;
            console.info(`[STARTUP] shell first effect: ${performance.now().toFixed(1)}ms since navigation start`);
        }
    }, []);
    return (
        <ResponsiveShell>
            <AppLayout />
            <CommandPalette />
            <NotificationToasts />
        </ResponsiveShell>
    );
};

export default App;
