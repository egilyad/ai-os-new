import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { checkCommandPolicy, truncateObservation } from '../code-runner-policy.mjs';

describe('code-runner policy', () => {
    it('blocks interactive commands', () => {
        assert.match(checkCommandPolicy('vim', ['file.txt']) ?? '', /blocked by policy/);
        assert.match(checkCommandPolicy('tail', ['-f', 'log.txt']) ?? '', /blocked by policy/);
        assert.match(checkCommandPolicy('node', ['-i']) ?? '', /interactive flag/);
        assert.match(checkCommandPolicy('python3', ['--interactive']) ?? '', /interactive flag/);
    });

    it('allows normal commands', () => {
        assert.equal(checkCommandPolicy('node', ['-e', 'console.log(1)']), null);
        assert.equal(checkCommandPolicy('npm', ['test']), null);
        assert.equal(checkCommandPolicy('grep', ['-i', 'needle', 'file.txt']), null);
        assert.equal(checkCommandPolicy('sed', ['-i', 's/a/b/', 'file.txt']), null);
    });

    it('matches blocklist entries against executable names, not argument substrings', () => {
        assert.match(checkCommandPolicy('vim', ['file.txt']) ?? '', /blocked by policy/);
        assert.equal(checkCommandPolicy('node', ['-e', 'const editor = "vim";']), null);
        assert.equal(checkCommandPolicy('node', ['-e', 'console.log("tail -f")']), null);
    });

    it('matches deployment blocklist entries as exact command names', () => {
        const previous = process.env.CODE_RUNNER_BLOCKLIST;
        process.env.CODE_RUNNER_BLOCKLIST = 'custom-runner, editor ';
        try {
            assert.match(checkCommandPolicy('custom-runner', []) ?? '', /blocked by policy/);
            assert.equal(checkCommandPolicy('node', ['-e', 'custom-runner']), null);
        } finally {
            if (previous === undefined) delete process.env.CODE_RUNNER_BLOCKLIST;
            else process.env.CODE_RUNNER_BLOCKLIST = previous;
        }
    });

    it('honours CODE_RUNNER_ALLOW_REGEX when configured', () => {
        process.env.CODE_RUNNER_ALLOW_REGEX = '^node ';
        assert.equal(checkCommandPolicy('node', ['-e', '1']), null);
        assert.match(checkCommandPolicy('npm', ['test']) ?? '', /allow regex/);
        delete process.env.CODE_RUNNER_ALLOW_REGEX;
    });

    it('truncates with an explicit elision note and keeps head+tail', () => {
        const text = 'A'.repeat(100) + 'MIDDLE' + 'B'.repeat(100);
        const r = truncateObservation(text, 50);
        assert.equal(r.elided, text.length - 50);
        assert.match(r.text, /ELIDED \d+ chars/);
        assert.match(r.text, /^A+/);
        assert.match(r.text, /B+$/);
        assert.match(r.note, /truncated/);
    });

    it('does not alter short observations', () => {
        const r = truncateObservation('short output', 50);
        assert.equal(r.text, 'short output');
        assert.equal(r.elided, 0);
        assert.equal(r.note, '');
    });
});
