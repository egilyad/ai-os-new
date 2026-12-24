import { describe, expect, it, vi } from 'vitest';
import { CrewService } from './crew-service';
import { EVENTS } from '../../events/event-names';

function makeDeps() {
    const repo = {
        putCrew: vi.fn(async () => {}),
        putTask: vi.fn(async () => {}),
        getCrew: vi.fn(async () => null),
        deleteCrew: vi.fn(async () => {}),
        listTasks: vi.fn(async () => []),
    };
    return {
        repo,
        events: { emit: vi.fn() },
        base: { repository: repo as never, eventBus: { emit: vi.fn() } as never },
    };
}

describe('CrewService authorization', () => {
    it('отвергает мутацию при deny от authorizationService', async () => {
        const { repo, base } = makeDeps();
        const assertAllowed = vi.fn(async () => {
            throw new Error('crew mutation denied');
        });
        const svc = new CrewService({
            ...base,
            authorization: { assertAllowed } as never,
        });

        await expect(svc.createCrew({ name: 'x' } as never)).rejects.toThrow(
            /crew mutation denied/,
        );
        expect(assertAllowed).toHaveBeenCalledWith(
            expect.objectContaining({ action: 'crew:create', actor: 'anonymous', actorType: 'user' }),
        );
        expect(repo.putCrew).not.toHaveBeenCalled();
    });

    it('проверяет авторизацию для resume, human input и reset', async () => {
        const { base } = makeDeps();
        const assertAllowed = vi.fn(async (_request: { action: string }) => {
            throw new Error('crew mutation denied');
        });
        const svc = new CrewService({
            ...base,
            authorization: { assertAllowed } as never,
        });

        await expect(svc.resumeCrew('crew-1')).rejects.toThrow(/denied/);
        await expect(svc.submitHumanTask('crew-1', 'task-1', 'output')).rejects.toThrow(/denied/);
        await expect(svc.resetTasks('crew-1')).rejects.toThrow(/denied/);

        expect(assertAllowed.mock.calls.map(([request]) => request.action)).toEqual([
            'crew:resume',
            'crew:submit-human-task',
            'crew:reset-tasks',
        ]);
    });

    it('без authorizationService локальный режим работает как раньше', async () => {
        const { repo, base } = makeDeps();
        const svc = new CrewService(base);
        const crew = await svc.createCrew({ name: 'x' } as never);
        expect(crew.name).toBe('x');
        expect(repo.putCrew).toHaveBeenCalled();
    });
});


describe('CrewService stale executor fencing', () => {
    function runningFixture() {
        const crew = {
            id: 'crew-race', name: 'race', process: 'sequential',
            roles: [{ id: 'role-race', name: 'Worker', role: 'worker', goal: '', backstory: '', createdAt: 1, updatedAt: 1 }],
            taskIds: ['task-race'], status: 'ready', createdAt: 1, updatedAt: 1,
        };
        const task: { id: string; crewId: string; description: string; expectedOutput: string; assigneeId: string; status: string; createdAt: number; updatedAt: number; output?: string } = {
            id: 'task-race', crewId: 'crew-race', description: 'work',
            expectedOutput: 'result', assigneeId: 'role-race',
            status: 'pending', createdAt: 1, updatedAt: 1,
        };
        const repo = {
            getCrew: vi.fn(async () => ({ ...crew, roles: [...crew.roles], taskIds: [...crew.taskIds] })),
            listTasks: vi.fn(async () => [{ ...task }]),
            getTask: vi.fn(async () => ({ ...task })),
            putCrew: vi.fn(async () => {}),
            putTask: vi.fn(async (value: typeof task) => { Object.assign(task, value); }),
            deleteCrew: vi.fn(async () => {}),
        };
        let resolveExecution!: (value: string) => void;
        let markEntered!: () => void;
        const entered = new Promise<void>((resolve) => { markEntered = resolve; });
        const executor = {
            execute: vi.fn(async () => {
                markEntered();
                return new Promise<string>((resolve) => { resolveExecution = resolve; });
            }),
        };
        const events = { emit: vi.fn() };
        const service = new CrewService({
            repository: repo as never,
            eventBus: events as never,
            executor: executor as never,
        });
        return { service, repo, task, executor, events, entered, resolve: (v: string) => resolveExecution(v) };
    }

    it('does not let a late executor overwrite a reset task', async () => {
        const f = runningFixture();
        const running = f.service.startCrew('crew-race');
        await f.entered;
        await f.service.resetTasks('crew-race');
        expect(f.task.status).toBe('pending');
        f.resolve('late result');
        const result = await running;
        expect(result.status).toBe('aborted');
        expect(f.task.status).toBe('pending');
        expect(f.task.output).toBeUndefined();
        expect(f.repo.putTask).toHaveBeenCalledTimes(2);
        expect(f.events.emit).not.toHaveBeenCalledWith(
            EVENTS.TASK_COMPLETED,
            expect.objectContaining({ taskId: 'task-race' }),
        );
    });

    it('does not write task or crew state after deletion during execution', async () => {
        const f = runningFixture();
        const running = f.service.startCrew('crew-race');
        await f.entered;
        await f.service.deleteCrew('crew-race');
        const writesBeforeResolve = f.repo.putTask.mock.calls.length;
        f.resolve('late result');
        const result = await running;
        expect(result.status).toBe('aborted');
        expect(f.repo.putTask).toHaveBeenCalledTimes(writesBeforeResolve);
        expect(f.events.emit).toHaveBeenCalledWith(EVENTS.CREW_DELETED, { crewId: 'crew-race' });
    });
});
