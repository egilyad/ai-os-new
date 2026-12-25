import { initializeThemePreference } from './kernel/utils/theme-preference';

// Migrate the former dark default once, then respect explicit theme choices.
initializeThemePreference();
