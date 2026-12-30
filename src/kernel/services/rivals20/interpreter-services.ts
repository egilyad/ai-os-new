import type { IInterpreterService, IMiniSweService, ICodexService } from '../../contracts/rivals20';
import type { IEventBus } from '../../types/interfaces';
import type { DataAccessLayer } from '../../dal/types';
import type { ICodeExecService } from '../../contracts/rivals5';
import { EVENTS } from '../../events/event-names';
import { rootLogger } from '../logger-service';

const L1 = rootLogger.child('Interpreter');
const L2 = rootLogger.child('MiniSwe');

export class InterpreterService implements IInterpreterService {
    private static readonly HISTORY_KEY = 'interpreter/history';
    constructor(
        private events?: IEventBus,
        private dal?: DataAccessLayer,
        private codeExec?: ICodeExecService,
    ) {}
    async init(): Promise<void> { L1.info('Interpreter', 'init', {}); }
    async destroy(): Promise<void> {}

    async exec(code: string, lang = 'python'): Promise<string> {
        const trimmed = code.slice(0, 4000);
        let output: string;
        let ok = false;
        if (this.codeExec) {
            try {
                const ticketId = await this.codeExec.submit(lang, trimmed);
                try {
                    const res = await this.codeExec.result(ticketId);
                    output = res || `queued ${ticketId} (${lang}) — awaiting executor`;
                    ok = Boolean(res) && !/^queued\b/i.test(output);
                } catch (e) {
                    output = `exec failed for ticket ${ticketId}: ${e instanceof Error ? e.message : String(e)}`;
                }
            } catch (e) {
                output = `exec failed: ${e instanceof Error ? e.message : String(e)}`;
            }
        } else {
            output = `not-configured: CodeExec unavailable; no ${lang} execution performed`;
        }
        if (this.dal) {
            try {
                const hist = (await this.dal.kv.get<Array<{ lang: string; code: string; output: string; at: number }>>(
                    InterpreterService.HISTORY_KEY,
                )) ?? [];
                hist.unshift({ lang, code: trimmed.slice(0, 1000), output: output.slice(0, 2000), at: Date.now() });
                await this.dal.kv.set(InterpreterService.HISTORY_KEY, hist.slice(0, 30));
            } catch { /* best-effort */ }
        }
        try {
            this.events?.emit(EVENTS.INTERPRETER_EXEC, { lang, codeHash: String(trimmed.length), ok });
        } catch { /* best-effort */ }
        return output;
    }
}
export class MiniSweService implements IMiniSweService {
    private static readonly HISTORY_KEY = 'miniswe/history';
    constructor(
        private events?: IEventBus,
        private dal?: DataAccessLayer,
        private codex?: ICodexService,
    ) {}
    async init(): Promise<void> {}
    async destroy(): Promise<void> {}
    async solve(issue: string): Promise<{ patch: string; passed: boolean }> {
        let patch = `--- a/fix\n+++ b/fix\n+ proposed fix for ${issue.slice(0, 80)}`;
        // A generated patch is not a test result. Only an explicitly applied
        // change may be reported as passed; this adapter does not run tests.
        let passed = false;
        if (this.codex) {
            try {
                const r = await this.codex.prompt(issue);
                patch = r.diff;
                // Applying a proposed diff is not the same as running and passing tests.
                passed = false;
            } catch { /* retain an unverified proposal */ }
        }
        if (this.dal) {
            try {
                const hist = (await this.dal.kv.get<Array<{ issue: string; patch: string; passed: boolean; at: number }>>(
                    MiniSweService.HISTORY_KEY,
                )) ?? [];
                hist.unshift({ issue: issue.slice(0, 500), patch: patch.slice(0, 2000), passed, at: Date.now() });
                await this.dal.kv.set(MiniSweService.HISTORY_KEY, hist.slice(0, 20));
            } catch { /* best-effort */ }
        }
        try {
            this.events?.emit(EVENTS.MINISWE_SOLVED, { issue: issue.slice(0, 200), passed });
        } catch { /* best-effort */ }
        L2.info('MiniSwe', 'solve', { issue: issue.slice(0, 60), passed });
        return { patch, passed };
    }
}
