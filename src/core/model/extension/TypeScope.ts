import type { ShapeView } from '../shape/ShapeView.js';
import type { AttributeScope } from './AttributeScope.js';

/** 某一种图形类型（按 `kind`），如 `box`。特异性最高。 */
export class TypeScope implements AttributeScope {
  readonly specificity = 3;

  constructor(private readonly type: string) {}

  get key(): string {
    return this.type;
  }

  covers(shape: ShapeView): boolean {
    return shape.kind === this.type;
  }

  describe(): string {
    return `type ${this.type}`;
  }
}
