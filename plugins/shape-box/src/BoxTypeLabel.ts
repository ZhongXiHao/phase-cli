import type { ShapeView, TreeDecorator } from '../../../src/core/index.js';
import { Box } from './Box.js';

/** TreeDecorator：在 box 容器行尾追加 `(box)`，例如 `g#n1 (box)`。无状态。 */
export class BoxTypeLabel implements TreeDecorator {
  readonly name = 'box-type-label';

  decorate(node: ShapeView): string | undefined {
    return node.kind === Box.TYPE ? `(${Box.TYPE})` : undefined;
  }
}
