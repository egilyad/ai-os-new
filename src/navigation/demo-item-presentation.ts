import type { DemoNavigationItem } from './demo-navigation';

export type DemoItemPresentation =
    | 'curated-read-only'
    | 'disabled-placeholder'
    | 'local-only-info';

export interface DemoItemPresentationInfo {
    status: DemoItemPresentation;
    label: string;
    description: string;
}

export function getDemoItemPresentation(item: DemoNavigationItem): DemoItemPresentationInfo {
    if (item.kind === 'plugin-placeholder') {
        return {
            status: 'disabled-placeholder',
            label: 'Disabled in public demo',
            description: 'The extension catalog is listed for orientation only. Runtime plugin discovery, installation and activation are not available here.',
        };
    }

    if (item.kind === 'component-passport') {
        return {
            status: 'curated-read-only',
            label: 'Curated · read-only',
            description: 'A curated public summary with separate documentation, repository-audit, implementation and menu status fields.',
        };
    }

    if (item.id === 'wiki') {
        return {
            status: 'curated-read-only',
            label: 'Curated · read-only',
            description: 'A small public knowledge guide. It is separate from the editable, local application Wiki.',
        };
    }

    if (item.kind === 'generated-technique') {
        return {
            status: 'local-only-info',
            label: 'Local feature · preview only',
            description: 'A named reasoning technique in the product map. Its operational implementation is not mounted in the public explorer.',
        };
    }

    return {
        status: 'local-only-info',
        label: 'Local feature · preview only',
        description: 'This entry maps to a product area in the local application. The public explorer does not mount its operational panel or connect to its runtime.',
    };
}
