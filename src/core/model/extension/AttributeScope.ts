import type { ShapeView } from '../shape/ShapeView.js';

/**
 * 属性处理器声明的作用范围，类比 CSS 选择器：范围越具体，特异性越高。
 * 同一属性有多个处理器覆盖同一图形时，只执行特异性最高的那一个；
 * 同一特异性下范围重叠的两个处理器在注册时就被拒绝（见 ADR「属性扩展点契约」）。
 */
export interface AttributeScope {
  /** 数值越大越具体：类型 3 > 类别 2 > 任意图形 1。 */
  readonly specificity: number;
  /** 同一特异性下用于判断重叠的键；键相同即重叠。 */
  readonly key: string;
  covers(shape: ShapeView): boolean;
  /** 用于报错与文档，如 `type box`。 */
  describe(): string;
}
