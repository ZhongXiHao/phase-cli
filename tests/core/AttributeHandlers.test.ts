import { beforeEach, describe, expect, it } from 'vitest';
import {
  AnyShapeScope,
  CategoryScope,
  TypeScope,
  type AttributeChange,
  type AttributeHandler,
  type AttributeScope,
  type AttributeTarget,
  type Plugin,
  type PluginContext,
} from '../../src/core/index.js';
import { FakeBoxPlugin } from '../support/FakeBoxPlugin.js';
import { InMemoryFileSystem } from '../support/InMemoryFileSystem.js';
import { TestKernel } from '../support/TestKernel.js';

/** 记录自己被调用；把 value 写到目标自身的 stroke 上，便于观察是谁执行的。 */
class TaggingHandler implements AttributeHandler {
  constructor(
    readonly name: string,
    readonly scope: AttributeScope,
    readonly attributes: readonly string[] = ['title'],
  ) {}

  apply(target: AttributeTarget, attribute: string, value: string): AttributeChange {
    target.set(target.view.id, 'stroke', `${this.name}:${value}`);
    return { applied: `${this.name} applied ${attribute}`, reverted: `${this.name} reverted ${attribute}` };
  }
}

/** 先改一个子部件，再抛错：模拟"部分修改后失败"。 */
class HalfwayFailingHandler implements AttributeHandler {
  readonly name = 'halfway';
  readonly scope = new TypeScope('fbox');
  readonly attributes = ['explode'];

  apply(target: AttributeTarget): AttributeChange {
    target.set(`${target.view.id}-rect`, 'fill', 'red');
    target.set(`${target.view.id}-label`, 'text', 'half-done');
    throw new Error('handler failed midway');
  }
}

/** 试图修改目标子树之外的图形。 */
class OutOfBoundsHandler implements AttributeHandler {
  readonly name = 'escape';
  readonly scope = new TypeScope('fbox');
  readonly attributes = ['escape'];

  apply(target: AttributeTarget): AttributeChange {
    target.set(`${target.view.id}-rect`, 'fill', 'red');
    target.set('outside', 'fill', 'red');
    return { applied: '', reverted: '' };
  }
}

class HandlersPlugin implements Plugin {
  readonly name = 'handlers';

  constructor(private readonly handlers: AttributeHandler[]) {}

  activate(context: PluginContext): void {
    this.handlers.forEach((h) => context.registerAttributeHandler(h));
  }
}

let run: (line: string) => string[];
const tree = (): string[] => run('tree');

describe('no handler: Phase 1 whitelist rules', () => {
  beforeEach(() => {
    ({ run } = TestKernel.session(new InMemoryFileSystem(), new FakeBoxPlugin()));
    run('init');
    run('create rect r 0 0 10 10');
  });

  it('allowed attribute is set, undefined attribute is an error', () => {
    expect(run('set r fill red')).toEqual(['rect#r updated: fill=red']);
    expect(run('set r label hi')).toEqual(['error: unknown attribute: label']);
  });

  it('a type-scoped handler for another type does not apply to rect', () => {
    run('create fbox b 0 0 100 40 "x"');
    expect(run('set r fill blue')).toEqual(['rect#r updated: fill=blue']);
  });
});

describe('selection by specificity (like CSS): the most specific handler runs, only it', () => {
  beforeEach(() => {
    ({ run } = TestKernel.session(
      new InMemoryFileSystem(),
      new HandlersPlugin([
        new TaggingHandler('any', new AnyShapeScope()),
        new TaggingHandler('leaves', CategoryScope.leaves()),
        new TaggingHandler('rect', new TypeScope('rect')),
      ]),
    ));
    run('init');
    run('create rect r 0 0 10 10');
    run('create circle c 0 0 5');
    run('create g grp');
  });

  it('type beats category beats any', () => {
    expect(run('set r title t')).toEqual(['rect applied title']);
    expect(run('set c title t')).toEqual(['leaves applied title']);
    expect(run('set grp title t')).toEqual(['any applied title']);
    expect(run('show r')).toContain('  stroke=rect:t');
    expect(run('show c')).toContain('  stroke=leaves:t');
  });

  it('the result does not depend on registration order', () => {
    ({ run } = TestKernel.session(
      new InMemoryFileSystem(),
      new HandlersPlugin([
        new TaggingHandler('rect', new TypeScope('rect')),
        new TaggingHandler('leaves', CategoryScope.leaves()),
        new TaggingHandler('any', new AnyShapeScope()),
      ]),
    ));
    run('init');
    run('create rect r 0 0 10 10');
    expect(run('set r title t')).toEqual(['rect applied title']);
  });
});

describe('transaction: one set = one undo unit, failures roll back', () => {
  beforeEach(() => {
    ({ run } = TestKernel.session(
      new InMemoryFileSystem(),
      new FakeBoxPlugin(),
      new HandlersPlugin([new HalfwayFailingHandler(), new OutOfBoundsHandler()]),
    ));
    run('init');
    run('create rect outside 0 0 1 1 black');
    run('create fbox n1 120 100 160 60 "开始"');
    // 通过 undo/redo 的可用性观察历史：先做一步可撤销的编辑并撤销，形成非空的 redo 栈
    run('move outside 1 1');
    run('undo');
  });

  it('handler touching two parts: one undo restores both, one redo re-applies both', () => {
    expect(run('set n1 fill #f5a623')).toEqual(['fbox#n1 fill propagated to n1-rect']);
    expect(run('set n1 label "处理数据 v2"')).toEqual(['fbox#n1 label updated: "处理数据 v2"']);
    expect(run('undo')).toEqual(['fbox#n1 label restored: "开始"']);
    expect(run('undo')).toEqual(['fbox#n1 fill restored: #4a90d9']);
    expect(run('show n1-rect')).toContain('  fill=#4a90d9');
    expect(run('redo')).toEqual(['fbox#n1 fill propagated to n1-rect']);
    expect(run('redo')).toEqual(['fbox#n1 label updated: "处理数据 v2"']);
    expect(run('show n1-label')).toContain('  text="处理数据 v2"');
  });

  it('handler throwing after a partial change: document and undo/redo history are as before', () => {
    const before = tree();
    expect(run('set n1 explode 1')).toEqual(['error: internal: handler failed midway']);
    expect(tree()).toEqual(before);
    // 历史未变：redo 栈仍是失败前那一步 move（若失败的 set 入了栈，redo 栈会被清空）
    expect(run('redo')).toEqual(['rect#outside moved to (1,1)']);
    expect(run('undo')).toEqual(['rect#outside moved back to (0,0)']);
    expect(run('undo')).toEqual(['fbox#n1 removed']);
  });

  it('a failed handler does not fall through to the whitelist rules', () => {
    // `fill` 对 g 容器在白名单里会传播到所有子孙；这里处理器失败，不得发生传播
    expect(run('set n1 explode 1')[0]).toMatch(/^error:/);
    expect(run('show n1-label').join('\n')).not.toContain('fill=');
  });

  it('handlers can only reach the target subtree; reaching outside fails and rolls back', () => {
    const before = tree();
    expect(run('set n1 escape 1')).toEqual(['error: no such shape: outside']);
    expect(tree()).toEqual(before);
    expect(run('redo')).toEqual(['rect#outside moved to (1,1)']);
  });

  it('a part refusing the value (its own whitelist) is reported and rolled back', () => {
    const before = tree();
    expect(run('set n1 fill " "')).toEqual(['error: invalid value for fill:  ']);
    expect(tree()).toEqual(before);
  });
});
