import { beforeEach, describe, expect, it } from 'vitest';
import { InMemoryFileSystem } from '../../../tests/support/InMemoryFileSystem.js';
import { TestKernel } from '../../../tests/support/TestKernel.js';
import { TreeStarPlugin } from '../src/index.js';

/**
 * `modified-star` 的状态机：快照在打开 / 保存时建立，`*` = 当前内容与快照不一致。
 * 只装本插件（缺省装配之外不依赖其他插件）。
 */
let fs: InMemoryFileSystem;
let run: (line: string) => string[];

/** tree 输出中带 `*` 的行的节点名（标题行记为 `svg`）。 */
function starred(): string[] {
  return run('tree')
    .filter((line) => line.endsWith(' *'))
    .map((line) => line.replace(/^[│├└─\s]*/, '').split(/\s/)[0] as string);
}

beforeEach(() => {
  fs = new InMemoryFileSystem();
  ({ run } = TestKernel.session(fs, new TreeStarPlugin()));
  run('init 100 100');
});

describe('the save-point state machine', () => {
  it('edit → save → edit again → undo back to the save point → redo', () => {
    expect(starred()).toEqual([]); // 刚 init：空文档就是基准

    run('create rect r1 0 0 10 10 green');
    run('create rect r2 0 0 10 10');
    expect(starred()).toEqual(['svg', 'rect#r1', 'rect#r2']); // 新建节点立即标记

    run('save a.svg');
    expect(starred()).toEqual([]); // 保存清除全部

    run('set r1 fill red');
    expect(starred()).toEqual(['svg', 'rect#r1']); // 只标被改的节点

    run('undo');
    expect(starred()).toEqual([]); // 回到保存点：内容一致，`*` 消失

    run('redo');
    expect(starred()).toEqual(['svg', 'rect#r1']);

    run('set r1 fill green'); // 手动改回保存时的值
    expect(starred()).toEqual([]);
  });

  it('history cannot cross the save point (Phase 1 clears it on save); create-then-delete is back at it', () => {
    run('create rect r1 0 0 10 10');
    run('save a.svg');
    run('move r1 1 1');
    run('undo');
    expect(starred()).toEqual([]);
    expect(run('undo')).toEqual(['error: nothing to undo']);
    run('create rect r2 0 0 1 1');
    run('delete r2');
    expect(starred()).toEqual([]); // 建了又删：与保存点一致
  });

  it('read sets a new baseline; a failed read keeps the old one', () => {
    run('create rect r1 0 0 10 10');
    run('save a.svg');
    run('create rect r2 0 0 1 1');
    expect(run('read missing.svg')[0]).toMatch(/^error: /);
    expect(starred()).toEqual(['svg', 'rect#r2']);
    run('read a.svg');
    expect(starred()).toEqual([]);
    run('set r1 stroke blue');
    expect(starred()).toEqual(['svg', 'rect#r1']);
  });

  it('init starts a new baseline', () => {
    run('create rect r1 0 0 10 10');
    run('init 50 50');
    expect(starred()).toEqual([]);
  });

  it('saving to another path also becomes the save point', () => {
    run('create rect r1 0 0 10 10');
    run('save b.svg');
    expect(starred()).toEqual([]);
  });
});

describe('which lines get the star', () => {
  beforeEach(() => {
    run('create g outer');
    run('create g inner in outer');
    run('create rect deep 0 0 1 1 in inner');
    run('create circle c 5 5 1');
    run('save a.svg');
  });

  it('a change deep inside a container does not propagate to its ancestors', () => {
    run('set deep fill red');
    expect(starred()).toEqual(['svg', 'rect#deep']);
  });

  it('moving a container marks the leaves whose coordinates changed, not the container', () => {
    run('move outer 1 1');
    expect(starred()).toEqual(['svg', 'rect#deep']);
  });

  it('a node that changes parent is marked; its old and new parents are not', () => {
    run('addto outer c');
    expect(starred()).toEqual(['svg', 'circle#c']);
  });

  it('group: the new container and the wrapped nodes (their parent changed)', () => {
    run('group pair c');
    expect(starred()).toEqual(['svg', 'g#pair', 'circle#c']);
  });

  it('delete, z-order and canvas changes show on the header line only', () => {
    run('delete c');
    expect(starred()).toEqual(['svg']);
    run('undo');
    expect(starred()).toEqual([]);

    run('back c');
    expect(starred()).toEqual(['svg']);
    run('undo');

    run('canvas 200 100');
    expect(starred()).toEqual(['svg']);
  });

  it('`tree <id>` labels the subtree root like any other node', () => {
    run('set deep fill red');
    expect(run('tree inner')).toEqual(['g#inner', '└── rect#deep  x=0 y=0 w=1 h=1 fill=red *']);
  });
});

describe('state lives in the instance', () => {
  it('two sessions with their own plugin instances do not see each other', () => {
    const other = TestKernel.session(new InMemoryFileSystem(), new TreeStarPlugin());
    other.run('init 100 100');
    run('create rect r1 0 0 10 10');
    expect(other.run('tree')).toEqual(['svg (100x100)']);
    other.run('create rect x 0 0 1 1');
    other.run('save x.svg');
    expect(starred()).toEqual(['svg', 'rect#r1']);
  });

  it('without the plugin the tree is unchanged', () => {
    const plain = TestKernel.session(new InMemoryFileSystem());
    plain.run('init 100 100');
    plain.run('create rect r1 0 0 10 10');
    expect(plain.run('tree')).toEqual(['svg (100x100)', '└── rect#r1  x=0 y=0 w=10 h=10']);
  });
});
