import {
  DomainError,
  Group,
  InvalidArgumentsError,
  NumberCodec,
  TypeScope,
  type AttributeChange,
  type AttributeHandler,
  type AttributeTarget,
  type Plugin,
  type PluginContext,
  type Shape,
  type ShapeProvider,
  type ShapeView,
  type TreeDecorator,
} from '../../src/core/index.js';

/**
 * 测试替身：一个最小的复合图形插件（`fbox` = 矩形 + 文字，序列化为 `<g data-kind="fbox">`）。
 * 只用 src/core/index.ts 公开的 API，用来证明真正的 box 插件需要的内核钩子都已就位：
 * 子树创建与 id 查重、组成说明、tag 与 kind 分离、data-kind 读回与降级、子部件不变量、属性处理器、树标签。
 */
export class FakeBox extends Group {
  override get kind(): string {
    return 'fbox';
  }

  override get tag(): string {
    return 'g';
  }

  override canUngroup(): boolean {
    return false;
  }

  partIds(): [string, string] {
    return [`${this.id}-rect`, `${this.id}-label`];
  }

  override assertDetachable(child: Shape): void {
    if (this.partIds().includes(child.id)) {
      throw new RequiredPartError(child.id, this.id);
    }
  }

  override compositionNote(): string {
    const [rect, label] = this.partIds();
    return `(g#${this.id} + rect#${rect} + text#${label})`;
  }

  protected override ownAttributes(): Array<[string, string]> {
    return [['data-kind', 'fbox'], ...super.ownAttributes()];
  }

  missingPart(): string | undefined {
    const [rect, label] = this.partIds();
    const kinds = new Map(this.children().map((c) => [c.id, c.kind]));
    if (kinds.get(rect) !== 'rect') {
      return rect;
    }
    return kinds.get(label) === 'text' ? undefined : label;
  }
}

export class RequiredPartError extends DomainError {
  constructor(part: string, owner: string) {
    super(`cannot detach ${part}: required part of fbox ${owner}`);
  }
}

export class FakeBoxProvider implements ShapeProvider {
  readonly type = 'fbox';
  readonly elementName = 'g';

  constructor(private readonly context: PluginContext) {}

  create(id: string, args: readonly string[]): Shape {
    if (args.length !== 5) {
      throw new InvalidArgumentsError('create fbox <id> <x> <y> <w> <h> "<label>"');
    }
    const [x, y, , h] = args.slice(0, 4).map((a) => NumberCodec.parse(a)) as [number, number, number, number];
    const box = new FakeBox(id);
    // 子部件经由已注册的 rect / text 类型创建，不依赖提供它们的插件
    box.insertChild(this.context.createShape('rect', `${id}-rect`, [...args.slice(0, 4), '#4a90d9']));
    const [tx, ty] = [x + 20, y + h / 2 + 5].map((n) => NumberCodec.format(n)) as [string, string];
    box.insertChild(this.context.createShape('text', `${id}-label`, [tx, ty, args[4] as string]));
    return box;
  }

  fromElement(id: string): Shape {
    return new FakeBox(id);
  }

  checkReadback(shape: Shape): string | undefined {
    const missing = (shape as FakeBox).missingPart();
    return missing === undefined ? undefined : `fbox ${shape.id} is missing part ${missing}`;
  }
}

/** fill → 内部矩形；label → 内部文字。 */
export class FakeBoxAttributes implements AttributeHandler {
  readonly name = 'fbox-attributes';
  readonly scope = new TypeScope('fbox');
  readonly attributes = ['fill', 'label'];

  apply(target: AttributeTarget, attribute: string, value: string): AttributeChange {
    const id = target.view.id;
    if (attribute === 'fill') {
      const old = target.part(`${id}-rect`).attributes().find(([n]) => n === 'fill')?.[1] ?? 'none';
      target.set(`${id}-rect`, 'fill', value);
      return { applied: `fbox#${id} fill propagated to ${id}-rect`, reverted: `fbox#${id} fill restored: ${old}` };
    }
    const old = target.part(`${id}-label`).textContent() ?? '';
    target.set(`${id}-label`, 'text', value);
    return { applied: `fbox#${id} label updated: "${value}"`, reverted: `fbox#${id} label restored: "${old}"` };
  }
}

export class FakeBoxLabel implements TreeDecorator {
  readonly name = 'fbox-type-label';

  decorate(node: ShapeView): string | undefined {
    return node.kind === 'fbox' ? '(fbox)' : undefined;
  }
}

export class FakeBoxPlugin implements Plugin {
  readonly name = 'fake-box';

  activate(context: PluginContext): void {
    context.registerShape(new FakeBoxProvider(context));
    context.registerAttributeHandler(new FakeBoxAttributes());
    context.registerTreeDecorator(new FakeBoxLabel());
  }
}
