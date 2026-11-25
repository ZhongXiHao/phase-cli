import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { InMemoryFileSystem } from '../../../tests/support/InMemoryFileSystem.js';
import { TestKernel } from '../../../tests/support/TestKernel.js';
import { DirPlugin, NodeDirectoryReader } from '../src/index.js';

/** 真实文件系统适配器 + `dir` 命令，在内容固定的临时目录上组合运行。 */
let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'svg-dir-'));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

const dirIn = (cwd: string) =>
  TestKernel.session(new InMemoryFileSystem(), new DirPlugin(new NodeDirectoryReader(), () => cwd)).run;

describe('NodeDirectoryReader with dir', () => {
  it('mixed files and subdirectories, hidden entries included, nothing recursed into', () => {
    mkdirSync(join(root, 'plugins'));
    mkdirSync(join(root, 'docs'));
    mkdirSync(join(root, '.cache'));
    writeFileSync(join(root, 'docs', 'inner.md'), '');
    writeFileSync(join(root, 'package.json'), '{}');
    writeFileSync(join(root, 'demo.svg'), '<svg/>');
    writeFileSync(join(root, '.hidden'), '');
    expect(dirIn(root)('dir')).toEqual([
      '[DIR]  .cache',
      '[DIR]  docs',
      '[DIR]  plugins',
      '[FILE] .hidden',
      '[FILE] demo.svg',
      '[FILE] package.json',
    ]);
  });

  it('an empty directory', () => {
    expect(dirIn(root)('dir')).toEqual(['(empty directory)']);
  });

  it('a missing directory, or a file in place of a directory, is a read failure', () => {
    const missing = join(root, 'missing');
    expect(dirIn(missing)('dir')).toEqual([`error: cannot read directory: ${missing}`]);
    const file = join(root, 'file.txt');
    writeFileSync(file, '');
    expect(dirIn(file)('dir')).toEqual([`error: cannot read directory: ${file}`]);
  });

  it('a symbolic link is listed as [LINK] and not followed', (context) => {
    mkdirSync(join(root, 'target'));
    try {
      // Windows 上 junction 不需要管理员权限；其他平台忽略第三个参数
      symlinkSync(join(root, 'target'), join(root, 'link'), 'junction');
    } catch {
      context.skip();
    }
    expect(dirIn(root)('dir')).toEqual(['[DIR]  target', '[LINK] link']);
  });

  it('the adapter returns plain entries, never "." or ".."', () => {
    mkdirSync(join(root, 'd'));
    writeFileSync(join(root, 'f'), '');
    const entries = new NodeDirectoryReader().list(root);
    expect(entries.sort((a, b) => (a.name < b.name ? -1 : 1))).toEqual([
      { name: 'd', kind: 'directory' },
      { name: 'f', kind: 'file' },
    ]);
  });
});
