import { NoSuchShapeError } from '../errors/NoSuchShapeError.js';
import type { Shape } from '../shape/Shape.js';
import type { ShapeView } from '../shape/ShapeView.js';

/**
 * 交给属性处理器的受限门面：只能读取目标图形的子树，只能通过 `set` 修改子树内图形的属性。
 *
 * 不暴露父节点的修改、增删子节点等结构操作，因此处理器能造成的全部变化都落在
 * "目标子树的属性值"之内——内核据此用目标子树的状态快照（Memento）实现整体撤销与失败回滚。
 */
export class AttributeTarget {
  constructor(private readonly shape: Shape) {}

  /** 目标图形的只读视图（类型、id、子节点…）。 */
  get view(): ShapeView {
    return this.shape;
  }

  /** 目标子树内（含目标自身）按 id 取图形的只读视图；不在子树内报 `no such shape`。 */
  part(id: string): ShapeView {
    return this.find(id);
  }

  /**
   * 设置子树内某个图形的属性，按该图形自身的白名单与校验规则执行（例如 text 的 `text`、rect 的 `fill`）。
   * 校验失败抛出领域错误，内核随后回滚本次 set 已做的全部修改。
   */
  set(id: string, attribute: string, value: string): void {
    this.find(id).setAttribute(attribute, value);
  }

  private find(id: string): Shape {
    const found = AttributeTarget.search(this.shape, id);
    if (found === undefined) {
      throw new NoSuchShapeError(id);
    }
    return found;
  }

  private static search(node: Shape, id: string): Shape | undefined {
    if (node.id === id) {
      return node;
    }
    for (const child of node.children()) {
      const found = AttributeTarget.search(child, id);
      if (found !== undefined) {
        return found;
      }
    }
    return undefined;
  }
}
