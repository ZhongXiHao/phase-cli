import type { AttributeScope } from './AttributeScope.js';

/** 任意图形（类比 CSS 的 `*`）。特异性最低。 */
export class AnyShapeScope implements AttributeScope {
  readonly specificity = 1;
  readonly key = '*';

  covers(): boolean {
    return true;
  }

  describe(): string {
    return 'any shape';
  }
}
