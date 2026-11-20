import { InvalidArgumentsError } from '../errors/InvalidArgumentsError.js';
import type { Shape } from '../shape/Shape.js';
import { ShapeAttributes } from './ShapeAttributes.js';
import type { ShapeProvider } from './ShapeProvider.js';

export type ShapeBuilder = (id: string, attributes: ShapeAttributes) => Shape;

/**
 * 普通图形的 ShapeProvider 便捷实现："位置参数表 + 构造函数"。
 * CLI 位置参数与 SVG 属性都先归一化成"属性名 → 值"，再交给同一个构造函数。
 */
export class ShapeSpec implements ShapeProvider {
  constructor(
    readonly type: string,
    /** `create <type> ` 之后的用法文本，用于参数个数错误时的提示。 */
    private readonly usage: string,
    /** 必填位置参数对应的属性名（按位置）。 */
    private readonly required: readonly string[],
    /** 可选位置参数对应的属性名（紧跟必填之后）。 */
    private readonly optional: readonly string[],
    private readonly build: ShapeBuilder,
  ) {}

  get elementName(): string {
    return this.type;
  }

  create(id: string, args: readonly string[]): Shape {
    if (args.length < this.required.length || args.length > this.required.length + this.optional.length) {
      throw new InvalidArgumentsError(`create ${this.type} ${this.usage}`);
    }
    const names = [...this.required, ...this.optional];
    const values = new Map<string, string>();
    args.forEach((arg, index) => values.set(names[index] as string, arg));
    return this.build(id, new ShapeAttributes(values));
  }

  fromElement(id: string, attributes: ReadonlyMap<string, string>): Shape {
    return this.build(id, new ShapeAttributes(attributes));
  }

  /** 普通图形没有额外的结构不变量。 */
  checkReadback(): undefined {
    return undefined;
  }
}
