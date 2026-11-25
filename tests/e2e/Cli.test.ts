import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';

/**
 * 端到端：真正启动 `src/main.ts`（经 tsx），走真实的 stdin / 文件系统 / 退出码。
 * 其余测试都在进程内用内存流驱动，覆盖不到组合根 main.ts。
 */
const ROOT = resolve(__dirname, '..', '..');
const dir = mkdtempSync(join(tmpdir(), 'svg-editor-e2e-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

function runCli(args: string[], input?: string): { stdout: string; stderr: string; status: number | null } {
  const result = spawnSync(process.execPath, ['--import', 'tsx', 'src/main.ts', ...args], {
    cwd: ROOT,
    input,
    encoding: 'utf8',
    timeout: 60_000,
  });
  return { stdout: result.stdout, stderr: result.stderr, status: result.status };
}

describe('CLI process', () => {
  it('replays a script file, writes a real SVG, and exits 0', () => {
    const svg = join(dir, 'out.svg');
    const script = join(dir, 'session.txt');
    writeFileSync(script, ['init 400 200', 'create rect r1 10 20 100 50 red', 'tree', `save ${svg}`, 'undo', ''].join('\n'), 'utf8');

    const { stdout, stderr, status } = runCli([script]);

    expect(status).toBe(0);
    expect(stderr).toBe('');
    expect(stdout).toContain("svg-editor 0.1 — type 'help' for commands");
    expect(stdout).toContain('svg> init 400 200\ncanvas 400x200 created\n');
    // 缺省（配置）装配含 modified-star：未保存的新节点与标题行带 `*`
    expect(stdout).toContain('svg (400x200) *\n└── rect#r1  x=10 y=20 w=100 h=50 fill=red *\n');
    expect(stdout).toContain(`saved to ${svg} (1 elements)\nsvg> undo\nerror: undo not allowed after io command\n`);
    expect(readFileSync(svg, 'utf8')).toBe(
      [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="200" viewBox="0 0 400 200">',
        '  <rect id="r1" x="10" y="20" width="100" height="50" fill="red"/>',
        '</svg>',
        '',
      ].join('\n'),
    );
  });

  it('reads commands from a pipe', () => {
    const { stdout, status } = runCli([], 'init 5 5\ncreate circle c 1 1 1\nshow c\n');
    expect(status).toBe(0);
    expect(stdout).toContain('svg> show c\ncircle#c  parent=svg\n  cx=1 cy=1 r=1\n');
  });

  it('a missing script file is a clean one-line error with a non-zero exit code, not a stack trace', () => {
    const missing = join(dir, 'nope.txt');
    const { stdout, stderr, status } = runCli([missing]);
    expect(status).toBe(1);
    expect(stderr.trim()).toBe(`error: cannot read file: ${missing}`);
    expect(stderr).not.toContain('node:events');
    expect(stdout).toBe('');
  });

  it('`exit` in a script stops the session; later lines are not executed', () => {
    const script = join(dir, 'exit.txt');
    writeFileSync(script, 'init\nexit\ncreate rect r 0 0 1 1\n', 'utf8');
    const { stdout, status } = runCli([script]);
    expect(status).toBe(0);
    expect(stdout).not.toContain('rect#r created');
  });
});

describe('assembling optional plugins', () => {
  const work = mkdtempSync(join(tmpdir(), 'svg-editor-assembly-'));
  mkdirSync(join(work, 'assets'));
  writeFileSync(join(work, 'demo.svg'), '<svg/>');
  afterAll(() => rmSync(work, { recursive: true, force: true }));

  const runIn = (cwd: string, args: string[], input: string) =>
    spawnSync(process.execPath, [join(ROOT, 'node_modules', 'tsx', 'dist', 'cli.mjs'), join(ROOT, 'src', 'main.ts'), ...args], {
      cwd,
      input,
      encoding: 'utf8',
      timeout: 60_000,
    });

  it('code and config assembly give byte-identical output for the same session in the same fixed directory', () => {
    const session = readFileSync(join(ROOT, 'doc', 'transcript', 'cli-2-commands.txt'), 'utf8').replace('save out.svg', '');
    const code = runIn(work, ['--assembly=code'], session);
    const config = runIn(work, ['--assembly=config'], session);
    expect(code.status).toBe(0);
    expect(code.stderr).toBe('');
    expect(code.stdout).toContain('svg> dir\n[DIR]  assets\n[FILE] demo.svg\n');
    expect(code.stdout).toContain('rect: 2  circle: 1  text: 2  (total 5, containers 2)');
    expect(config.stdout).toBe(code.stdout);
    expect(runIn(work, [], session).stdout).toBe(config.stdout); // 缺省即配置装配
  });

  it('--builtin-only loads neither', () => {
    const { stdout } = runIn(work, ['--builtin-only'], 'stats\ndir\n');
    expect(stdout).toContain("svg> stats\nerror: unknown command: stats (type 'help' for commands)\n");
    expect(stdout).toContain("svg> dir\nerror: unknown command: dir (type 'help' for commands)\n");
  });

  it('config errors are printed before the banner and startup continues', () => {
    writeFileSync(join(work, 'bad.json'), '{ nope');
    const bad = runIn(work, ['--config=bad.json'], 'init 1 1\n');
    expect(bad.status).toBe(0);
    expect(bad.stdout.startsWith("error: invalid plugin config\nsvg-editor 0.1 — type 'help' for commands\n")).toBe(true);
    expect(bad.stdout).toContain('canvas 1x1 created');

    writeFileSync(join(work, 'missing.json'), JSON.stringify({ plugins: [{ module: './nowhere' }] }));
    expect(runIn(work, ['--config=missing.json'], '').stdout.split('\n')[0]).toBe('error: plugin not found: ./nowhere');
  });

  it('an unknown assembly is a startup error', () => {
    const { stderr, status } = runIn(work, ['--assembly=magic'], '');
    expect(status).toBe(1);
    expect(stderr.trim()).toBe('error: unknown assembly: magic (use code or config)');
  });
});
