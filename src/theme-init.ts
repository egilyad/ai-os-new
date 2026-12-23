import { applyThemeToDocument, resolveInitialTheme } from './kernel/utils/theme-preference';

// Default to light on first launch; preserve the user's explicit choice thereafter.
applyThemeToDocument(resolveInitialTheme());
