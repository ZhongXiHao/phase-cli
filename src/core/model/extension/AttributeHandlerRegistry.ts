import type { ShapeView } from '../shape/ShapeView.js';
import type { AttributeHandler } from './AttributeHandler.js';

/** 已注册的属性处理器，以及"按特异性选一个"的选择规则。 */
export class AttributeHandlerRegistry {
  private readonly handlers: AttributeHandler[] = [];

  register(handler: AttributeHandler): void {
    if (this.has(handler.name)) {
      throw new Error(`attribute handler already registered: ${handler.name}`);
    }
    const conflict = this.conflictWith(handler);
    if (conflict !== undefined) {
      throw new Error(`attribute handler conflict: ${handler.name} vs ${conflict.handler.name}`);
    }
    this.handlers.push(handler);
  }

  has(name: string): boolean {
    return this.handlers.some((h) => h.name === name);
  }

  /** 已注册处理器中与 candidate 冲突的一个：同一属性、同一特异性、范围重叠。 */
  conflictWith(candidate: AttributeHandler): { handler: AttributeHandler; attribute: string } | undefined {
    return AttributeHandlerRegistry.conflictAmong(this.handlers, candidate);
  }

  static conflictAmong(
    existing: readonly AttributeHandler[],
    candidate: AttributeHandler,
  ): { handler: AttributeHandler; attribute: string } | undefined {
    for (const handler of existing) {
      if (handler.scope.specificity !== candidate.scope.specificity || handler.scope.key !== candidate.scope.key) {
        continue;
      }
      const attribute = candidate.attributes.find((a) => handler.attributes.includes(a));
      if (attribute !== undefined) {
        return { handler, attribute };
      }
    }
    return undefined;
  }

  /** 负责 (shape, attribute) 的处理器：特异性最高者；注册时已排除同级重叠，因此结果唯一。 */
  resolve(shape: ShapeView, attribute: string): AttributeHandler | undefined {
    let best: AttributeHandler | undefined;
    for (const handler of this.handlers) {
      if (!handler.attributes.includes(attribute) || !handler.scope.covers(shape)) {
        continue;
      }
      if (best === undefined || handler.scope.specificity > best.scope.specificity) {
        best = handler;
      }
    }
    return best;
  }
}
