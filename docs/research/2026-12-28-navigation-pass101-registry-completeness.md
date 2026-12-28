# Navigation Pass 101 — Registry and Canonical Route Completeness

Date: 2026-12-28  
Branch: `main`

## Audit findings

- The static navigation registry and panel component map are separate sources consumed by the sidebar and route renderer.
- All static registry entries are expected to resolve to either a panel component or a component passport; the dashboard is the one explicit root-route exception.
- The dashboard registry item had no explicit path. Sidebar quick access and the command palette therefore derived `/dashboard`, which is only a redirect alias; the actual dashboard route is `/`.
- The command palette used route IDs for all registry entries even when a canonical path was explicitly supplied.

## Changes

- Set the dashboard registry path explicitly to `/`.
- Command Palette now prefers each registry item's canonical path and supports absolute paths without adding a second slash.
- Added a registry completeness test that checks component/passport coverage, uniqueness of canonical paths, and the dashboard root path.

## Scope and validation

No workspace or tab assignments, route IDs, component implementations, plugin route registration, or mobile shortcuts changed. The new test is intended to detect orphaned menu entries and canonical path collisions as the registry evolves. GitHub Actions status is reported separately against this commit; this document does not claim local test execution.
