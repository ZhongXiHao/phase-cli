/** 图形的只读视图：cli 只能通过它观察模型，看不到任何变更方法。 */
export interface ShapeView {
  readonly id: string;
  /** 图形类型名，如 `rect`、`box`；用于命令反馈 `label()` 与按类型的扩展（属性处理器、树标签）。 */
  readonly kind: string;
  /** 序列化后的 SVG 元素名；普通图形与 kind 相同，复合图形（box → `g`）不同。结构树按它显示。 */
  readonly tag: string;
  readonly isContainer: boolean;
  readonly parent: ShapeView | null;
  /** 如 `rect#r1`；画布根为 `svg`。 */
  label(): string;
  children(): readonly ShapeView[];
  /** SVG 属性名 → 值，按序列化顺序（id 在最前）。 */
  attributes(): ReadonlyArray<readonly [string, string]>;
  /** 元素的文本内容（仅 text 有），其余为 null。 */
  textContent(): string | null;
  /** tree 用的内联摘要，如 `x=0 y=0 w=800 h=600 fill=#fff`。 */
  describe(): string;
  /** show 用的属性明细行。 */
  details(): string[];
}
