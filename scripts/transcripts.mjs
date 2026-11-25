#!/usr/bin/env node
/**
 * 会话回放与逐字节比较。每次回放都在一个新建的临时工作目录中进行（只含 doc/transcript/fixtures 的文件），
 * 输出日志写在该目录之外，避免日志本身改变 `dir` 的结果。
 *
 *   node scripts/transcripts.mjs final     Phase 1 兼容：tag `final` 与当前版本（--builtin-only）逐字节比较
 *   node scripts/transcripts.mjs record    用当前版本重新生成 doc/transcript/expected/*.out
 *   node scripts/transcripts.mjs check     当前版本与 expected/*.out 逐字节比较
 *   node scripts/transcripts.mjs assembly  双装配：Phase 2 会话分别用 --assembly=code 与 --assembly=config 回放，逐字节比较
 *
 * 会话文件只含命令与注释，经 stdin 输入（与 `<启动入口> < cli-1.txt` 相同）。
 * 文件名以 `cli-1` 开头的是 Phase 1 会话：用 --builtin-only 运行，并与 `final` 对照；
 * 其余是 Phase 2 会话：record / check 用缺省装配（配置），assembly 模式比较两种装配。
 */
import { spawnSync, execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const TRANSCRIPTS = join(ROOT, 'doc', 'transcript');
const FIXTURES = join(TRANSCRIPTS, 'fixtures');
const EXPECTED = join(TRANSCRIPTS, 'expected');
const TSX = join(ROOT, 'node_modules', 'tsx', 'dist', 'cli.mjs');
const CURRENT_ENTRY = join(ROOT, 'src', 'main.ts');
const LOGS = mkdtempSync(join(tmpdir(), 'svg-transcript-logs-'));

/** 会话文件 → 运行参数。Phase 1 会话只装内置插件。 */
function argsFor(transcript) {
  return basename(transcript).startsWith('cli-1') ? ['--builtin-only'] : [];
}

function transcripts() {
  return readdirSync(TRANSCRIPTS)
    .filter((name) => name.endsWith('.txt'))
    .sort()
    .map((name) => join(TRANSCRIPTS, name));
}

/** 在全新的临时目录中经 stdin 回放一个会话，返回完整 stdout（stderr 附在后面以免漏掉）。 */
function replay(entry, transcript, args) {
  const work = mkdtempSync(join(tmpdir(), 'svg-transcript-work-'));
  try {
    if (existsSync(FIXTURES)) {
      cpSync(FIXTURES, work, { recursive: true });
    }
    const result = spawnSync(process.execPath, [TSX, entry, ...args], {
      cwd: work,
      input: readFileSync(transcript),
      encoding: 'utf8',
      timeout: 120_000,
    });
    if (result.error) {
      throw result.error;
    }
    return result.stderr === '' ? result.stdout : `${result.stdout}\n--- stderr ---\n${result.stderr}`;
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

/** tag `final` 的只读工作树，放在仓库内（已 gitignore），以便沿用仓库的 node_modules。 */
function finalEntry() {
  const tree = join(ROOT, '.worktrees', 'final');
  if (!existsSync(tree)) {
    mkdirSync(dirname(tree), { recursive: true });
    execFileSync('git', ['worktree', 'add', '--detach', tree, 'final'], { cwd: ROOT, stdio: 'ignore' });
  }
  return join(tree, 'src', 'main.ts');
}

function log(name, content) {
  const path = join(LOGS, name);
  writeFileSync(path, content);
  return path;
}

function compare(label, transcript, left, right) {
  const name = basename(transcript, '.txt');
  if (left === right) {
    console.log(`  same  ${name} (${label})`);
    return true;
  }
  console.log(`  DIFF  ${name} (${label})`);
  console.log(`        ${log(`${name}.left.out`, left)}`);
  console.log(`        ${log(`${name}.right.out`, right)}`);
  return false;
}

const mode = process.argv[2] ?? 'check';
let ok = true;
console.log(`logs: ${LOGS}`);

if (mode === 'final') {
  const entry = finalEntry();
  for (const transcript of transcripts().filter((t) => basename(t).startsWith('cli-1'))) {
    const old = replay(entry, transcript, []);
    const now = replay(CURRENT_ENTRY, transcript, argsFor(transcript));
    ok = compare('final vs current --builtin-only', transcript, old, now) && ok;
  }
} else if (mode === 'assembly') {
  for (const transcript of transcripts().filter((t) => !basename(t).startsWith('cli-1'))) {
    const code = replay(CURRENT_ENTRY, transcript, ['--assembly=code']);
    const config = replay(CURRENT_ENTRY, transcript, ['--assembly=config']);
    ok = compare('--assembly=code vs --assembly=config', transcript, code, config) && ok;
  }
} else if (mode === 'record') {
  mkdirSync(EXPECTED, { recursive: true });
  for (const transcript of transcripts()) {
    const out = replay(CURRENT_ENTRY, transcript, argsFor(transcript));
    writeFileSync(join(EXPECTED, `${basename(transcript, '.txt')}.out`), out);
    console.log(`  wrote expected/${basename(transcript, '.txt')}.out`);
  }
} else if (mode === 'check') {
  for (const transcript of transcripts()) {
    const expectedPath = join(EXPECTED, `${basename(transcript, '.txt')}.out`);
    const expected = existsSync(expectedPath) ? readFileSync(expectedPath, 'utf8') : '(missing)';
    ok = compare('expected vs current', transcript, expected, replay(CURRENT_ENTRY, transcript, argsFor(transcript))) && ok;
  }
} else {
  console.error(`unknown mode: ${mode}`);
  process.exit(2);
}

process.exitCode = ok ? 0 : 1;
