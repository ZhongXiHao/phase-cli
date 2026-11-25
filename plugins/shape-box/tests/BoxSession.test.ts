import { beforeEach, describe, expect, it } from 'vitest';
import { InMemoryFileSystem } from '../../../tests/support/InMemoryFileSystem.js';
import { TestKernel } from '../../../tests/support/TestKernel.js';
import { BoxPlugin } from '../src/index.js';

/**
 * 在缺省装配（内置命令与六种图形）上装 box，经命令行为验证 Phase 1 §4.4 与 Phase 2 §3–4 的要求。
 * 不依赖任何其他可选插件。
 */
let fs: InMemoryFileSystem;
let run: (line: string) => string[];

beforeEach(() => {
  fs = new InMemoryFileSystem();
  ({ run } = TestKernel.session(fs, new BoxPlugin()));
  run('init 800 600');
});

describe('Phase 1 §6.1 version B', () => {
  it('replays the whole session', () => {
    const steps: Array<[string, ...string[]]> = [
      ['create box n1 120 100 160 60 "开始"', 'box#n1 created (g#n1 + rect#n1-rect + text#n1-label)'],
      ['create box n2 520 100 160 60 "处理数据"', 'box#n2 created (g#n2 + rect#n2-rect + text#n2-label)'],
      ['create line arrow1 280 130 520 130 black', 'line#arrow1 created'],
      ['group flowchart n1 n2 arrow1', 'g#flowchart created with 3 children'],
      ['move n2 0 100', 'box#n2 moved by (0,100)'],
      ['undo', 'box#n2 moved back by (0,-100)'],
      ['set n2 fill #f5a623', 'box#n2 fill propagated to n2-rect'],
      ['set n2 label "处理数据 v2"', 'box#n2 label updated: "处理数据 v2"'],
      ['undo', 'box#n2 label restored: "处理数据"'],
      [
        'tree',
        'svg (800x600)',
        '└── g#flowchart',
        '    ├── g#n1 (box)',
        '    │   ├── rect#n1-rect   x=120 y=100 w=160 h=60 fill=#4a90d9',
        '    │   └── text#n1-label  (140,135) "开始"',
        '    ├── g#n2 (box)',
        '    │   ├── rect#n2-rect   x=520 y=100 w=160 h=60 fill=#f5a623',
        '    │   └── text#n2-label  (540,135) "处理数据"',
        '    └── line#arrow1        (280,130) -> (520,130)',
      ],
      ['save flowchart-box.svg', 'saved to flowchart-box.svg (8 elements)'],
    ];
    for (const [input, ...expected] of steps) {
      expect(run(input), input).toEqual(expected);
    }
  });
});

describe('creating', () => {
  it('in a container, nested in another box, and `tree <id>` shows the type label', () => {
    run('create g flow');
    expect(run('create box n1 0 0 100 50 "a" in flow')).toEqual(['box#n1 created (g#n1 + rect#n1-rect + text#n1-label) in g#flow']);
    expect(run('create box n3 10 10 20 20 "c" in n1')).toEqual(['box#n3 created (g#n3 + rect#n3-rect + text#n3-label) in box#n1']);
    expect(run('tree n1')).toEqual([
      'g#n1 (box)',
      '├── rect#n1-rect       x=0 y=0 w=100 h=50 fill=#4a90d9',
      '├── text#n1-label      (20,30) "a"',
      '└── g#n3 (box)',
      '    ├── rect#n3-rect   x=10 y=10 w=20 h=20 fill=#4a90d9',
      '    └── text#n3-label  (30,25) "c"',
    ]);
  });

  it('checks every id of the new subtree first; a clash leaves nothing behind', () => {
    run('create circle n1-rect 1 1 1');
    const before = run('tree');
    expect(run('create box n1 0 0 10 10 "x"')).toEqual(['error: id already exists: n1-rect']);
    expect(run('tree')).toEqual(before);
  });

  it('argument errors come from box, or from the part types it is built from', () => {
    expect(run('create box n1 0 0 10')).toEqual(['error: usage: create box <id> <x> <y> <w> <h> "<label>"']);
    expect(run('create box n1 0 0 ten 10 "x"')[0]).toMatch(/^error: /);
    expect(run('tree')).toEqual(['svg (800x600)']);
  });

  it('create / undo / redo is one unit; help lists box', () => {
    run('create box n1 0 0 10 10 "x"');
    expect(run('undo')).toEqual(['box#n1 removed']);
    expect(run('tree')).toEqual(['svg (800x600)']);
    expect(run('redo')).toEqual(['box#n1 created (g#n1 + rect#n1-rect + text#n1-label)']);
    expect(run('help').join('\n')).toContain('create a shape: rect | circle | ellipse | line | text | g | box');
  });
});

describe('composite operations', () => {
  beforeEach(() => {
    run('create box n1 0 0 100 50 "a"');
    run('create g other');
  });

  it('move and scale act on the whole box; delete removes it in one undo unit', () => {
    expect(run('move n1 5 5')).toEqual(['box#n1 moved by (5,5)']);
    expect(run('show n1-label')).toContain('  x=25 y=35');
    expect(run('scale n1 2')[0]).toMatch(/^box#n1 /);
    expect(run('delete n1')).toEqual(['box#n1 deleted']);
    expect(run('undo')[0]).toMatch(/^box#n1 restored/);
    expect(run('tree')[1]).toBe('├── g#n1 (box)');
  });

  it('can be grouped, but not ungrouped', () => {
    expect(run('group cluster n1')).toEqual(['g#cluster created with 1 children']);
    expect(run('ungroup n1')).toEqual(['error: cannot ungroup composite shape: n1']);
  });

  it.each([
    ['delete n1-rect', 'n1-rect'],
    ['delete n1-label', 'n1-label'],
    ['addto other n1-label', 'n1-label'],
    ['group pair n1-rect', 'n1-rect'],
  ])('`%s` is refused and changes nothing', (command, part) => {
    const before = run('tree');
    expect(run(command)).toEqual([`error: cannot detach ${part}: required part of box n1`]);
    expect(run('tree')).toEqual(before);
  });

  it('parts can still be edited directly; extra children can be added and removed', () => {
    expect(run('set n1-rect stroke red')).toEqual(['rect#n1-rect updated: stroke=red']);
    expect(run('create circle dot 1 1 1 in n1')).toEqual(['circle#dot created in box#n1']);
    expect(run('delete dot')).toEqual(['circle#dot deleted']);
  });
});

describe('set on a box', () => {
  beforeEach(() => {
    run('create box n1 0 0 100 50 "a"');
    run('create circle dot 1 1 1 in n1');
  });

  it('fill changes only the frame (a plain g would recolour every child); undo and redo are one unit each', () => {
    expect(run('set n1 fill #f5a623')).toEqual(['box#n1 fill propagated to n1-rect']);
    expect(run('show n1-rect')).toContain('  fill=#f5a623');
    expect(run('show dot').join('\n')).not.toContain('#f5a623');
    expect(run('undo')).toEqual(['box#n1 fill restored: #4a90d9']);
    expect(run('show n1-rect')).toContain('  fill=#4a90d9');
    expect(run('redo')).toEqual(['box#n1 fill propagated to n1-rect']);
    expect(run('show n1-rect')).toContain('  fill=#f5a623');
  });

  it('label rewrites the caption; undo and redo are one unit each', () => {
    expect(run('set n1 label "处理数据 v2"')).toEqual(['box#n1 label updated: "处理数据 v2"']);
    expect(run('undo')).toEqual(['box#n1 label restored: "a"']);
    expect(run('redo')).toEqual(['box#n1 label updated: "处理数据 v2"']);
    expect(run('tree n1')[2]).toContain('"处理数据 v2"');
  });

  it('a handler failure reports the error, changes nothing, does not fall back to the g rules, and leaves history alone', () => {
    run('set n1 label b');
    const before = run('tree');
    expect(run('set n1 fill ""')).toEqual(['error: invalid value for fill: ']);
    expect(run('tree')).toEqual(before);
    expect(run('undo')).toEqual(['box#n1 label restored: "a"']);
  });

  it('attributes the handler does not cover follow the Phase 1 rules for g', () => {
    expect(run('set n1 stroke blue')[0]).toMatch(/^box#n1 updated: stroke=blue/);
    expect(run('set n1 width 3')).toEqual(['error: unknown attribute: width']);
  });

  it('label means nothing on other shapes', () => {
    run('create rect r 0 0 1 1');
    expect(run('set r label x')).toEqual(['error: unknown attribute: label']);
  });
});

describe('serialization and read-back', () => {
  it('saves as <g data-kind="box"> and reads back as a box', () => {
    run('create box n1 0 0 100 50 "a"');
    run('save out.svg');
    expect(fs.files.get('out.svg')).toContain(
      '  <g id="n1" data-kind="box">\n    <rect id="n1-rect" x="0" y="0" width="100" height="50" fill="#4a90d9"/>\n    <text id="n1-label" x="20" y="30">a</text>\n  </g>',
    );
    expect(run('read out.svg')).toEqual(['read out.svg (3 elements)']);
    expect(run('tree')[1]).toBe('└── g#n1 (box)');
    expect(run('set n1 label b')).toEqual(['box#n1 label updated: "b"']);
    expect(run('ungroup n1')).toEqual(['error: cannot ungroup composite shape: n1']);
  });

  it('without the plugin it degrades to a plain g with a warning', () => {
    run('create box n1 0 0 100 50 "a"');
    run('save out.svg');
    const plain = TestKernel.session(fs);
    expect(plain.run('read out.svg')).toEqual([
      'warning: no plugin for data-kind="box" on <g id="n1">; read as plain <g>',
      'read out.svg (3 elements)',
    ]);
    expect(plain.run('tree')[1]).toBe('└── g#n1');
    expect(plain.run('set n1 label b')).toEqual(['error: unknown attribute: label']);
  });

  it.each([
    ['a missing part', '<rect id="n1-rect" width="1" height="1"/>', 'box n1 is missing part n1-label'],
    ['a part of the wrong type', '<circle id="n1-rect" r="1"/><text id="n1-label">a</text>', 'box n1 part n1-rect is a circle, expected rect'],
  ])('%s degrades to a plain g (never a broken box)', (_case, parts, problem) => {
    fs.files.set('bad.svg', `<svg width="10" height="10"><g id="n1" data-kind="box">${parts}</g></svg>`);
    const result = run('read bad.svg');
    expect(result[0]).toBe(`warning: ${problem}; read <g id="n1"> as plain <g>`);
    expect(run('tree')[1]).toBe('└── g#n1');
    // 降级后是普通 g：没有必要子部件的约束
    expect(run('delete n1-rect')[0]).toMatch(/#n1-rect deleted$/);
  });

  it('duplicate ids reject the whole read and keep the current document', () => {
    run('create rect keep 0 0 1 1');
    fs.files.set(
      'dup.svg',
      '<svg><g id="n1" data-kind="box"><rect id="n1-rect"/><text id="n1-label">a</text></g><rect id="n1-rect"/></svg>',
    );
    expect(run('read dup.svg')).toEqual(['error: id already exists: n1-rect']);
    expect(run('tree')).toEqual(['svg (800x600)', '└── rect#keep  x=0 y=0 w=1 h=1']);
  });
});
