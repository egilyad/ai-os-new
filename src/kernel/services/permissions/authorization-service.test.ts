import { describe, expect, it } from 'vitest';
import { AuthorizationService } from './authorization-service';
import { LOCAL_USER_ACTOR } from '../../contracts/authorization';

const req = (actor: string, action: string, resource: string) => ({
    actor,
    actorType: 'agent' as const,
    action,
    resource,
});

describe('AuthorizationService (SPEC_08)', () => {
    it('default deny при отсутствии правил', async () => {
        const svc = new AuthorizationService();
        const dec = await svc.evaluate(req('agent-1', 'tool:exec', 't-web'));
        expect(dec.effect).toBe('deny');
    });

    it('явное allow срабатывает', async () => {
        const svc = new AuthorizationService();
        await svc.setRules([
            { id: 'r1', subject: 'agent-1', action: '*', resource: '*', effect: 'allow' },
        ]);
        expect((await svc.evaluate(req('agent-1', 'anything', 'anything'))).effect).toBe('allow');
    });

    it('не-совпавший субъект → deny', async () => {
        const svc = new AuthorizationService();
        await svc.setRules([
            { id: 'r1', subject: 'agent-1', action: '*', resource: '*', effect: 'allow' },
        ]);
        expect((await svc.evaluate(req('agent-2', 'x', 'y'))).effect).toBe('deny');
    });

    it('wildcard-паттерны: "*" и "prefix:*"', async () => {
        const svc = new AuthorizationService();
        await svc.setRules([
            { id: 'r1', subject: '*', action: 'tool:exec', resource: 't-web', effect: 'allow' },
            { id: 'r2', subject: '*', action: 'tool:exec', resource: 't-mcp:*', effect: 'deny' },
        ]);
        expect((await svc.evaluate(req('any', 'tool:exec', 't-web'))).effect).toBe('allow');
        expect((await svc.evaluate(req('any', 'tool:exec', 't-mcp:local-files'))).effect).toBe('deny');
    });

    it('priority: первое совпадение (выше priority) выигрывает', async () => {
        const svc = new AuthorizationService();
        await svc.setRules([
            { id: 'low', subject: '*', action: '*', resource: '*', effect: 'allow', priority: 1 },
            { id: 'high', subject: '*', action: 'tool:exec', resource: 't-web', effect: 'deny', priority: 10 },
        ]);
        expect((await svc.evaluate(req('agent', 'tool:exec', 't-web'))).effect).toBe('deny');
    });

    it('disabled-правила игнорируются', async () => {
        const svc = new AuthorizationService();
        await svc.setRules([
            { id: 'r1', subject: '*', action: '*', resource: '*', effect: 'allow', enabled: false },
        ]);
        expect((await svc.evaluate(req('a', 'b', 'c'))).effect).toBe('deny');
    });

    it('allows the explicit local owner only for the local-user subject type', async () => {
        const svc = new AuthorizationService([
            {
                id: 'local-user:crew-operations',
                subject: 'local-user',
                subjectType: 'user',
                action: 'crew:*',
                resource: '*',
                effect: 'allow',
            },
        ]);

        await expect(svc.assertAllowed({
            actor: LOCAL_USER_ACTOR.id,
            actorType: LOCAL_USER_ACTOR.type,
            action: 'crew:start',
            resource: 'crew-1',
        })).resolves.toBeUndefined();
        await expect(svc.assertAllowed({
            actor: LOCAL_USER_ACTOR.id,
            actorType: 'service',
            action: 'crew:start',
            resource: 'crew-1',
        })).rejects.toThrow(/denied/i);
    });

    it('requires the actor type to match a typed policy subject', async () => {
        const svc = new AuthorizationService([
            {
                id: 'service-only',
                subject: 'service:crew-demo-seed',
                subjectType: 'service',
                action: 'crew:create',
                resource: 'crew',
                effect: 'allow',
            },
        ]);

        await expect(svc.assertAllowed({
            actor: 'service:crew-demo-seed',
            actorType: 'user',
            action: 'crew:create',
            resource: 'crew',
        })).rejects.toThrow(/denied/i);
        await expect(svc.assertAllowed({
            actor: 'service:crew-demo-seed',
            actorType: 'service',
            action: 'crew:create',
            resource: 'crew',
        })).resolves.toBeUndefined();
    });

    it('initial rules grant only the explicitly named service principal', async () => {
        const svc = new AuthorizationService([
            {
                id: 'system:crew-demo-seed:create',
                subject: 'service:crew-demo-seed',
                action: 'crew:create',
                resource: 'crew',
                effect: 'allow',
            },
        ]);

        await expect(svc.assertAllowed({
            actor: 'service:crew-demo-seed',
            actorType: 'service',
            action: 'crew:create',
            resource: 'crew',
        })).resolves.toBeUndefined();

        await expect(svc.assertAllowed({
            actor: 'anonymous',
            actorType: 'user',
            action: 'crew:create',
            resource: 'crew',
        })).rejects.toThrow(/denied/i);
        await expect(svc.assertAllowed({
            actor: 'service:crew-demo-seed',
            actorType: 'service',
            action: 'crew:delete',
            resource: 'crew-1',
        })).rejects.toThrow(/denied/i);
    });

    it('assertAllowed бросает при deny и проходит при allow', async () => {
        const svc = new AuthorizationService();
        await svc.setRules([
            { id: 'r1', subject: '*', action: '*', resource: '*', effect: 'deny' },
        ]);
        await expect(svc.assertAllowed(req('a', 'b', 'c'))).rejects.toThrow(/denied|deny/i);

        await svc.setRules([
            { id: 'r1', subject: '*', action: '*', resource: '*', effect: 'allow' },
        ]);
        await expect(svc.assertAllowed(req('a', 'b', 'c'))).resolves.toBeUndefined();
    });

    it('assertAllowed blocks ask until an approval flow resolves it', async () => {
        const svc = new AuthorizationService();
        await svc.setRules([
            { id: 'needs-approval', subject: '*', action: '*', resource: '*', effect: 'ask' },
        ]);

        await expect(svc.evaluate(req('a', 'b', 'c'))).resolves.toMatchObject({
            effect: 'ask',
            matchedRule: 'needs-approval',
        });
        await expect(svc.assertAllowed(req('a', 'b', 'c'))).rejects.toThrow(
            /approval required/i,
        );
    });

    it('onDecision уведомляет наблюдателей, не ломая решение', async () => {
        const svc = new AuthorizationService();
        let seen: string | undefined;
        const unsub = svc.onDecision((_req, dec) => {
            seen = dec.effect;
        });
        await svc.setRules([{ id: 'r1', subject: '*', action: '*', resource: '*', effect: 'allow' }]);
        const dec = await svc.evaluate(req('a', 'b', 'c'));
        expect(dec.effect).toBe('allow');
        expect(seen).toBe('allow');
        unsub();
    });
});
