import { Group, type Shape } from '../../../src/core/index.js';
import { RequiredPartError } from './RequiredPartError.js';

/**
 * 带标题的矩形框：一个容器，必有两个子部件 `<id>-rect`（rect）与 `<id>-label`（text）。
 * 序列化为 `<g id="<id>" data-kind="box">`；结构树显示元素名 `g`，命令反馈显示类型名 `box`。
 * 容器语义（in、整体 move / scale、嵌套、被 group）沿用 Group；ungroup 拒绝；必要子部件不能被摘走。
 */
export class Box extends Group {
  static readonly TYPE = 'box';

  override get kind(): string {
    return Box.TYPE;
  }

  override get tag(): string {
    return 'g';
  }

  /** 子部件 id 的派生规则。 */
  static partIds(id: string): { rect: string; label: string } {
    return { rect: `${id}-rect`, label: `${id}-label` };
  }

  override canUngroup(): boolean {
    return false;
  }

  override assertDetachable(child: Shape): void {
    const { rect, label } = Box.partIds(this.id);
    if (child.id === rect || child.id === label) {
      throw new RequiredPartError(child.id, this.id);
    }
  }

  override compositionNote(): string {
    const { rect, label } = Box.partIds(this.id);
    return `(g#${this.id} + rect#${rect} + text#${label})`;
  }

  protected override ownAttributes(): Array<[string, string]> {
    return [['data-kind', Box.TYPE], ...super.ownAttributes()];
  }

  /** 读回后的不变量：两个必要子部件都在、且类型正确；返回问题描述，满足时返回 undefined。 */
  problem(): string | undefined {
    const { rect, label } = Box.partIds(this.id);
    const kinds = new Map(this.children().map((child) => [child.id, child.kind]));
    for (const [part, expected] of [[rect, 'rect'], [label, 'text']] as const) {
      const actual = kinds.get(part);
      if (actual === undefined) {
        return `box ${this.id} is missing part ${part}`;
      }
      if (actual !== expected) {
        return `box ${this.id} part ${part} is a ${actual}, expected ${expected}`;
      }
    }
    return undefined;
  }
}
