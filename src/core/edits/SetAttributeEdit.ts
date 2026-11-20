import type { Document } from '../model/Document.js';
import type { AttributeChange } from '../model/extension/AttributeChange.js';
import type { AttributeHandlerRegistry } from '../model/extension/AttributeHandlerRegistry.js';
import { AttributeTarget } from '../model/extension/AttributeTarget.js';
import type { Shape } from '../model/shape/Shape.js';
import type { ShapeState } from '../model/shape/ShapeState.js';
import type { EditCommand } from './EditCommand.js';

/**
 * `set <id> <attr> <value>`。先查属性处理器（AttributeHandler）：有则由它执行领域语义，
 * 无则按 Phase 1 的白名单规则直接设置。两条路径都以目标子树的快照作为撤销依据，
 * 因此无论处理器修改了几个子部件，一次 set 都是一个 undo 单元。
 */
export class SetAttributeEdit implements EditCommand {
  private target: { shape: Shape; before: ShapeState; reverted: string } | null = null;

  constructor(
    private readonly document: Document,
    private readonly handlers: AttributeHandlerRegistry,
    private readonly id: string,
    private readonly attribute: string,
    private readonly value: string,
  ) {}

  execute(): string {
    const shape = this.document.find(this.id);
    const before = shape.captureState();
    const handler = this.handlers.resolve(shape, this.attribute);
    const change =
      handler === undefined
        ? this.applyWhitelisted(shape)
        : SetAttributeEdit.transactional(shape, before, () =>
            handler.apply(new AttributeTarget(shape), this.attribute, this.value),
          );
    this.target = { shape, before, reverted: change.reverted };
    return change.applied;
  }

  /** 快照还原；对容器则每个子孙回到各自原来的值。 */
  undo(): string {
    const { shape, before, reverted } = this.target as NonNullable<typeof this.target>;
    shape.restoreState(before);
    return reverted;
  }

  /** 处理器在改了一部分之后抛错：恢复快照再把错误抛给上层，不转入白名单规则、不进入 undo 栈。 */
  private static transactional(shape: Shape, before: ShapeState, apply: () => AttributeChange): AttributeChange {
    try {
      return apply();
    } catch (error) {
      shape.restoreState(before);
      throw error;
    }
  }

  /** Phase 1 规则：图形自身先校验后赋值，失败时不留下半成品。 */
  private applyWhitelisted(shape: Shape): AttributeChange {
    const oldValue = SetAttributeEdit.valueOf(shape, this.attribute);
    shape.setAttribute(this.attribute, this.value);
    return {
      applied: `${shape.label()} updated: ${this.assignment(this.value)}`,
      reverted:
        oldValue === undefined
          ? `${shape.label()} restored: ${this.attribute}`
          : `${shape.label()} updated: ${this.assignment(oldValue)}`,
    };
  }

  /** text 内容带引号显示（与规范示例一致），其余属性不带。 */
  private assignment(value: string): string {
    return this.attribute === 'text' ? `text="${value}"` : `${this.attribute}=${value}`;
  }

  private static valueOf(shape: Shape, attribute: string): string | undefined {
    if (attribute === 'text') {
      return shape.textContent() ?? undefined;
    }
    return shape.attributes().find(([name]) => name === attribute)?.[1];
  }
}
