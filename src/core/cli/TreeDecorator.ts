import type { ShapeView } from '../model/shape/ShapeView.js';

/**
 * 扩展点：结构树每行行尾的标签（如 `(box)`、`*`）。
 *
 * 契约：`decorate` 只读、无副作用，返回要追加的标签，不追加时返回 undefined。
 * 对标题行（`svg (WxH)`）传入画布根，其 `kind` 为 `svg`、`parent` 为 null。
 * 同一行多个标签按注册顺序以一个空格拼接，接在原行之后（见 ADR「dirty 语义」中的拼接顺序）。
 * 标签需要的状态必须保存在实现对象的字段里。
 */
export interface TreeDecorator {
  /** 稳定的注册名（`contributes.decorators` 中的名字），全局唯一。 */
  readonly name: string;
  decorate(node: ShapeView): string | undefined;
}
