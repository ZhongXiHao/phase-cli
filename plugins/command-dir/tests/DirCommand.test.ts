import { describe, expect, it } from 'vitest';
import { InMemoryFileSystem } from '../../../tests/support/InMemoryFileSystem.js';
import { TestKernel } from '../../../tests/support/TestKernel.js';
import { DirPlugin, type DirectoryEntry } from '../src/index.js';
import { FakeDirectoryReader, dirEntry, fileEntry } from './support/FakeDirectoryReader.js';

/** `dir` 命令逻辑：只经由 DirectoryReader 接口，用测试替身代替真实文件系统。 */
const CWD = '/work';

function session(entries: DirectoryEntry[] | undefined) {
  const reader = new FakeDirectoryReader(entries === undefined ? {} : { [CWD]: entries });
  const fs = new InMemoryFileSystem();
  return { reader, fs, ...TestKernel.session(fs, new DirPlugin(reader, () => CWD)) };
}

describe('dir with a test double', () => {
  it('lists directories first, then files, each sorted by name', () => {
    const { run } = session([fileEntry('package.json'), dirEntry('plugins'), fileEntry('demo.svg'), dirEntry('docs')]);
    expect(run('dir')).toEqual(['[DIR]  docs', '[DIR]  plugins', '[FILE] demo.svg', '[FILE] package.json']);
  });

  it('reads the working directory it is given, not the directory of the current SVG', () => {
    const { run, reader, fs } = session([fileEntry('a.svg')]);
    fs.files.set('sub/b.svg', '<svg width="1" height="1"/>');
    run('read sub/b.svg');
    run('dir');
    expect(reader.reads).toEqual([CWD]);
  });

  it('an empty directory', () => {
    expect(session([]).run('dir')).toEqual(['(empty directory)']);
  });

  it('includes hidden entries', () => {
    const { run } = session([fileEntry('.gitignore'), dirEntry('.git'), fileEntry('a')]);
    expect(run('dir')).toEqual(['[DIR]  .git', '[FILE] .gitignore', '[FILE] a']);
  });

  it('a read failure prints the path and the session goes on', () => {
    const { run } = session(undefined);
    expect(run('dir')).toEqual([`error: cannot read directory: ${CWD}`]);
    expect(run('init 10 10')).toEqual(['canvas 10x10 created']);
  });

  it('the order is stable whatever order the reader returns, and does not depend on locale', () => {
    const names = ['b', 'B', 'a', 'A', '_x', '10', '9', 'é', 'Z'];
    const expected = ['10', '9', 'A', 'B', 'Z', '_x', 'a', 'b', 'é'].map((n) => `[FILE] ${n}`);
    for (const order of [names, [...names].reverse(), [...names].sort()]) {
      expect(session(order.map(fileEntry)).run('dir')).toEqual(expected);
    }
  });

  it('symbolic links and other special entries come after files, with their own markers', () => {
    const { run } = session([{ name: 'pipe', kind: 'other' }, { name: 'link', kind: 'symlink' }, fileEntry('f'), dirEntry('d')]);
    expect(run('dir')).toEqual(['[DIR]  d', '[FILE] f', '[LINK] link', '[OTHER] pipe']);
  });

  it('takes no arguments', () => {
    expect(session([]).run('dir x')).toEqual(['error: usage: dir']);
  });
});

describe('dir and the document', () => {
  it('works without a document', () => {
    const { run } = session([fileEntry('a')]);
    expect(run('dir')).toEqual(['[FILE] a']);
    expect(run('tree')).toEqual(["error: no document. use 'init' or 'read' first"]);
  });

  it.each([
    ['succeeds', [fileEntry('a')]],
    ['fails', undefined],
  ])('when it %s, the document and the undo/redo history are untouched', (_case, entries) => {
    const { run } = session(entries);
    run('init');
    run('create rect r1 0 0 1 1');
    run('create rect r2 0 0 1 1');
    run('undo');
    const tree = run('tree');
    run('dir');
    expect(run('tree')).toEqual(tree);
    expect(run('redo')).toEqual(['rect#r2 created']);
    expect(run('undo')).toEqual(['rect#r2 removed']);
    expect(run('undo')).toEqual(['rect#r1 removed']);
  });

  it('does not lift the undo restriction after an io command', () => {
    const { run } = session([fileEntry('a')]);
    run('init');
    run('create rect r 0 0 1 1');
    run('save out.svg');
    run('dir');
    expect(run('undo')).toEqual(['error: undo not allowed after io command']);
  });

  it('is listed in help when loaded; unknown when not loaded', () => {
    expect(session([]).run('help').at(-1)).toMatch(/^ {2}dir +list files and subdirectories of the working directory$/);
    const plain = TestKernel.session(new InMemoryFileSystem());
    expect(plain.run('dir')).toEqual(["error: unknown command: dir (type 'help' for commands)"]);
  });
});
