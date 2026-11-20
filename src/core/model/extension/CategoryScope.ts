import type { ShapeView } from '../shape/ShapeView.js';
import type { AttributeScope } from './AttributeScope.js';

/** 一类图形：全部容器或全部叶子。特异性居中。 */
export class CategoryScope implements AttributeScope {
  readonly specificity = 2;

  private constructor(private readonly containers: boolean) {}

  static containers(): CategoryScope {
    return new CategoryScope(true);
  }

  static leaves(): CategoryScope {
    return new CategoryScope(false);
  }

  get key(): string {
    return this.containers ? 'container' : 'leaf';
  }

  covers(shape: ShapeView): boolean {
    return shape.isContainer === this.containers;
  }

  describe(): string {
    return `all ${this.key}s`;
  }
}
