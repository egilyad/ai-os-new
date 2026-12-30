import { describe, expect, it } from 'vitest';
import { registerPhase120 } from './phase120-agent-device';

function makeContainer(withRunner = true) {
    const added: Array<{ name: string; parameters: Record<string, unknown>; run: (args: Record<string, unknown>) => Promise<string> }> = [];
    const factories = new Map<string, (container: never) => unknown>();
    const runner = { addTool: (tool: (typeof added)[number]) => added.push(tool) };
    const container = {
        has: (name: string) => (name === 'toolRunnerService' && withRunner) || factories.has(name),
        get: (name: string) => name === 'toolRunnerService' ? runner : factories.get(name)?.(container as never),
        registerFactory: (name: string, factory: (c: never) => unknown) => factories.set(name, factory),
    };
    return { container, added, factories };
}

describe('phase120-agent-device', () => {
    it('registers the local device service and governed tool', () => {
        const { container, added, factories } = makeContainer();
        const helpers = {
            register: (name: string, factory: (c: never) => unknown) => container.registerFactory(name, factory),
            get: <T,>(name: string) => container.get(name) as T,
            asDeps: <T,>(value: unknown) => value as T,
        };
        registerPhase120(helpers as never, {} as never);
        expect(factories.has('deviceUseService')).toBe(true);
        container.get('deviceUseService');
        const tool = added.find(item => item.name === 'device.use');
        expect(tool).toBeDefined();
        expect((tool?.parameters.properties as Record<string, unknown>).action).toBeDefined();
        expect(tool?.parameters.required).toEqual(['action']);
    });

    it('degrades gracefully without a tool runner', () => {
        const { container, added } = makeContainer(false);
        const helpers = {
            register: (name: string, factory: (c: never) => unknown) => container.registerFactory(name, factory),
            get: <T,>(name: string) => container.get(name) as T,
            asDeps: <T,>(value: unknown) => value as T,
        };
        registerPhase120(helpers as never, {} as never);
        container.get('deviceUseService');
        expect(added).toHaveLength(0);
    });
});
