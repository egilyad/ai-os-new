# Cloudflare Pages and mobile PWA

Status: deployment-ready configuration added; Cloudflare account setup and a real device smoke test are still pending.

## Cloudflare Pages preview

Use the repository `egilyad/ai-os-new` and connect the branch `feat/component-registry-core` for a preview deployment.

| Setting | Value |
|---|---|
| Framework preset | Vite |
| Root directory | `/` |
| Build output directory | `dist` |
| Node.js | `22` (matches `package.json` engines) |
| Preview build command | `npm ci && npm run build:skip-typecheck` |

The normal `npm run build` runs TypeScript project checks before Vite. The repository currently has known baseline TypeScript diagnostics outside this deployment work, so `build:skip-typecheck` is a temporary preview path, not a declaration that type-checking is clean. Restore `npm run build` when the baseline diagnostics are resolved.

Do not put provider API keys or other secrets in `VITE_*` variables: Vite embeds those values in public client assets. Keep credentials in the app's browser-local secret storage.

## SPA routing and response headers

- `public/_redirects` routes deep links to `index.html` for React Router.
- `public/_headers` sets baseline security headers and cache policy.
- The existing HTML Content Security Policy remains the source policy for allowed provider connections. Review it deliberately before adding any new provider origin.

## Mobile installation

The app remains one React/Vite codebase. The PWA layer adds:
- `public/manifest.webmanifest` and `public/icons/app-icon.svg`;
- production service-worker registration scoped to Vite's configured base path;
- a small offline shell cache and same-origin JS/CSS caching;
- mobile viewport-fit and safe-area handling for the bottom navigation.

The service worker must never cache IndexedDB contents, credentials, provider API responses, model downloads, or sync traffic. Offline mode can reopen the cached app shell and previously cached entry assets; it does not make remote model providers available offline.

On Android, open the deployed site in Chrome and use the browser's Install app / Add to Home screen action. On iOS, open it in Safari and use Share → Add to Home Screen.

## Access protection and device data

Cloudflare Access is configured in the Cloudflare dashboard after the Pages hostname or custom domain exists; it is not enabled by repository files alone. Protect the entire application hostname, not only a guessed admin route, and verify the login flow on both desktop and phone before sharing the URL.

This is still a local-first app: IndexedDB and browser-local settings on a phone are a separate instance from the computer. PWA installation does not synchronize history, agents, keys, or settings. Cross-device synchronization remains a separate, opt-in architecture task; do not enable a remote database or copy secrets as part of static hosting.
