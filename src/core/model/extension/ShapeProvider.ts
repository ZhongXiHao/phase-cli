import type { Shape } from '../shape/Shape.js';

/**
 * 扩展点：一种图形类型。内核只通过这个接口创建与读回图形，不认识任何具体图形类。
 *
 * 读回规则（由 ShapeRegistry.readerFor 实现）：SVG 元素带 `data-kind="<type>"` 且该类型已注册、
 * 元素名与 `elementName` 一致时，由该 provider 读回；否则由 `type === 元素名` 的"普通" provider 读回；
 * 都没有则跳过该元素并警告。
 */
export interface ShapeProvider {
  /** 类型名：`create <type>` 的 type，也是序列化时 `data-kind` 的取值；注册名，全局唯一。 */
  readonly type: string;
  /** 序列化后的 SVG 元素名。普通图形与 type 相同；复合图形（如 box → g）不同。 */
  readonly elementName: string;
  /** CLI 路径：`create <type> <id> <args…>` 的位置参数（不含 `in` 子句）。参数不合法时抛 DomainError。 */
  create(id: string, args: readonly string[]): Shape;
  /** 读回路径：属性名 → 值（含元素文本内容，键为 `text`）。返回的容器先不含子节点，由内核随后挂入。 */
  fromElement(id: string, attributes: ReadonlyMap<string, string>): Shape;
  /**
   * 读回后（子节点已挂上）校验图形的不变量。返回 undefined 表示合格；
   * 返回问题描述时，内核把该元素降级为同名元素的普通图形并打印警告（见 ADR「读回降级」）。
   */
  checkReadback(shape: Shape): string | undefined;
}
