import { beforeEach, describe, expect, it } from 'vitest';
import type { DocumentListener, DocumentView, Plugin, PluginContext, ShapeView, TreeDecorator } from '../../src/core/index.js';
import { FakeBoxPlugin } from '../support/FakeBoxPlugin.js';
import { InMemoryFileSystem } from '../support/InMemoryFileSystem.js';
import { TestKernel } from '../support/TestKernel.js';

/**
 * 内核为复合图形准备的钩子，用测试替身 fbox（tests/support/FakeBoxPlugin.ts）逐项验证。
 * 真正的 box 插件接入时，内核不再需要任何修改。
 */
let fs: InMemoryFileSystem;
let run: (line: string) => string[];

beforeEach(() => {
  fs = new InMemoryFileSystem();
  ({ run } = TestKernel.session(fs, new FakeBoxPlugin()));
  run('init');
});

describe('creating a composite subtree', () => {
  it('feedback carries the composition note; `in` works; the tree shows the element name plus the type label', () => {
    expect(run('create g flow')).toEqual(['g#flow created']);
    expect(run('create fbox n1 120 100 160 60 "开始" in flow')).toEqual([
      'fbox#n1 created (g#n1 + rect#n1-rect + text#n1-label) in g#flow',
    ]);
    expect(run('tree')).toEqual([
      'svg (800x600)',
      '└── g#flow',
      '    └── g#n1 (fbox)',
      '        ├── rect#n1-rect   x=120 y=100 w=160 h=60 fill=#4a90d9',
      '        └── text#n1-label  (140,135) "开始"',
    ]);
    expect(run('tree n1')[0]).toBe('g#n1 (fbox)');
  });

  it('every id of the new subtree is checked first; a clash leaves nothing behind', () => {
    run('create rect n1-label 0 0 1 1');
    const before = run('tree');
    expect(run('create fbox n1 0 0 10 10 "x"')).toEqual(['error: id already exists: n1-label']);
    expect(run('tree')).toEqual(before);
  });

  it('create / undo / redo of the whole subtree is one unit, and the help lists the new type', () => {
    run('create fbox n1 0 0 10 10 "x"');
    expect(run('undo')).toEqual(['fbox#n1 removed']);
    expect(run('tree')).toEqual(['svg (800x600)']);
    expect(run('redo')).toEqual(['fbox#n1 created (g#n1 + rect#n1-rect + text#n1-label)']);
    expect(run('help').join('\n')).toContain('create a shape: rect | circle | ellipse | line | text | g | fbox');
  });

  it('container semantics: move as a whole, nest, group; ungroup refused', () => {
    run('create fbox n1 0 0 10 10 "a"');
    run('create fbox n2 0 0 10 10 "b" in n1');
    expect(run('move n1 5 0')).toEqual(['fbox#n1 moved by (5,0)']);
    expect(run('show n2-rect')).toContain('  x=5 y=0 width=10 height=10');
    expect(run('ungroup n1')).toEqual(['error: cannot ungroup composite shape: n1']);
    expect(run('group cluster n1')).toEqual(['g#cluster created with 1 children']);
  });
});

describe('composite invariants: required parts cannot be detached by ordinary commands', () => {
  beforeEach(() => {
    run('create fbox n1 0 0 10 10 "a"');
    run('create g other');
  });

  it.each([
    ['delete n1-rect', 'n1-rect'],
    ['addto other n1-label', 'n1-label'],
    ['group pair n1-rect n1-label', 'n1-rect'],
  ])('%s is refused and changes nothing', (command, part) => {
    const before = run('tree');
    expect(run(command)).toEqual([`error: cannot detach ${part}: required part of fbox n1`]);
    expect(run('tree')).toEqual(before);
  });

  it('non-structural edits of parts and adding extra children are still allowed', () => {
    expect(run('set n1-rect fill red')).toEqual(['rect#n1-rect updated: fill=red']);
    expect(run('front n1-rect')).toEqual(['rect#n1-rect brought to front']);
    expect(run('create circle dot 1 1 1 in n1')).toEqual(['circle#dot created in fbox#n1']);
    expect(run('delete dot')).toEqual(['circle#dot deleted']);
    expect(run('delete n1')).toEqual(['fbox#n1 deleted']);
  });
});

describe('serialization and read-back of a composite', () => {
  it('saves as <g data-kind="fbox"> and reads back as fbox', () => {
    run('create fbox n1 0 0 10 10 "a"');
    run('save out.svg');
    expect(fs.files.get('out.svg')).toContain('  <g id="n1" data-kind="fbox">\n    <rect id="n1-rect"');
    expect(run('read out.svg')).toEqual(['read out.svg (3 elements)']);
    expect(run('set n1 label b')).toEqual(['fbox#n1 label updated: "b"']);
  });

  it('without the plugin, it degrades to a plain g with a warning', () => {
    run('create fbox n1 0 0 10 10 "a"');
    run('save out.svg');
    const plain = TestKernel.session(fs);
    expect(plain.run('read out.svg')).toEqual([
      'warning: no plugin for data-kind="fbox" on <g id="n1">; read as plain <g>',
      'read out.svg (3 elements)',
    ]);
    expect(plain.run('tree')[1]).toBe('└── g#n1');
    expect(plain.run('ungroup n1')).toEqual(['error: cannot ungroup top-level container: n1']);
  });

  it('a composite missing a required part degrades (never a broken composite)', () => {
    fs.files.set(
      'broken.svg',
      '<svg width="10" height="10"><g id="n1" data-kind="fbox"><rect id="n1-rect" width="1" height="1"/></g></svg>',
    );
    expect(run('read broken.svg')).toEqual([
      'warning: fbox n1 is missing part n1-label; read <g id="n1"> as plain <g>',
      'read broken.svg (2 elements)',
    ]);
    expect(run('tree')).toEqual(['svg (10x10)', '└── g#n1', '    └── rect#n1-rect  x=0 y=0 w=1 h=1']);
  });

  it('duplicate ids reject the whole read and keep the current document', () => {
    run('create rect keep 0 0 1 1');
    fs.files.set(
      'dup.svg',
      '<svg><g id="n1" data-kind="fbox"><rect id="n1-rect"/><text id="n1-label">a</text><rect id="n1-rect"/></g></svg>',
    );
    expect(run('read dup.svg')).toEqual(['error: id already exists: n1-rect']);
    expect(run('tree')).toEqual(['svg (800x600)', '└── rect#keep  x=0 y=0 w=1 h=1']);
  });
});

describe('tree decorators', () => {
  class Recorder implements TreeDecorator {
    constructor(
      readonly name: string,
      private readonly label: (node: ShapeView) => string | undefined,
    ) {}

    decorate(node: ShapeView): string | undefined {
      return this.label(node);
    }
  }

  const plugin = (decorators: TreeDecorator[]): Plugin => ({
    name: 'decorators',
    activate: (ctx: PluginContext) => decorators.forEach((d) => ctx.registerTreeDecorator(d)),
  });

  it('labels are appended after the aligned line, in registration order; the header line can be labelled', () => {
    ({ run } = TestKernel.session(
      new InMemoryFileSystem(),
      new FakeBoxPlugin(),
      plugin([
        new Recorder('first', (n) => (n.parent === null ? '[doc]' : n.kind === 'rect' ? '*' : undefined)),
        new Recorder('second', (n) => (n.kind === 'rect' ? '#2' : undefined)),
      ]),
    ));
    run('init 10 10');
    run('create fbox n1 0 0 10 10 "a"');
    expect(run('tree')).toEqual([
      'svg (10x10) [doc]',
      '└── g#n1 (fbox)',
      '    ├── rect#n1-rect   x=0 y=0 w=10 h=10 fill=#4a90d9 * #2',
      '    └── text#n1-label  (20,10) "a"',
    ]);
  });
});

describe('document listeners', () => {
  class Log implements DocumentListener {
    readonly events: string[] = [];

    documentOpened(document: DocumentView): void {
      this.events.push(`opened ${document.width}x${document.height}`);
    }

    documentSaved(document: DocumentView): void {
      this.events.push(`saved ${document.root.children().length}`);
    }
  }

  it('are told about init, read and save — and only when they succeed', () => {
    const log = new Log();
    const session = TestKernel.session(new InMemoryFileSystem(), {
      name: 'log',
      activate: (ctx) => ctx.addDocumentListener(log),
    });
    session.run('init 10 20');
    session.run('create rect r 0 0 1 1');
    session.run('save a.svg');
    session.run('read missing.svg');
    session.run('read a.svg');
    expect(log.events).toEqual(['opened 10x20', 'saved 1', 'opened 10x20']);
  });
});

describe('PluginContext.createShape', () => {
  it('builds parts through the registered providers, with the same argument checks as `create`', () => {
    let captured: PluginContext | undefined;
    const { run } = TestKernel.session(new InMemoryFileSystem(), { name: 'probe', activate: (ctx) => (captured = ctx) });
    run('init');
    const context = captured as PluginContext;
    // activate 早已返回，仍可调用
    expect(context.createShape('rect', 'r', ['1', '2', '3', '4']).describe()).toBe('x=1 y=2 w=3 h=4');
    expect(() => context.createShape('rect', 'r', ['1'])).toThrow('usage: create rect <id> <x> <y> <w> <h> [fill]');
    expect(() => context.createShape('star', 's', [])).toThrow('unknown shape type: star (is the plugin loaded?)');
  });

  it('sees types registered by plugins installed later', () => {
    let captured: PluginContext | undefined;
    TestKernel.session(new InMemoryFileSystem(), { name: 'probe', activate: (ctx) => (captured = ctx) }, new FakeBoxPlugin());
    expect((captured as PluginContext).createShape('fbox', 'b', ['0', '0', '1', '1', 'x']).kind).toBe('fbox');
  });
});
