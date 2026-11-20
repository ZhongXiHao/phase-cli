import type { TreeDecorator } from './TreeDecorator.js';

/** 已注册的树标签，按注册顺序。 */
export class TreeDecoratorRegistry {
  private readonly decorators: TreeDecorator[] = [];

  register(decorator: TreeDecorator): void {
    if (this.has(decorator.name)) {
      throw new Error(`tree decorator already registered: ${decorator.name}`);
    }
    this.decorators.push(decorator);
  }

  has(name: string): boolean {
    return this.decorators.some((d) => d.name === name);
  }

  all(): readonly TreeDecorator[] {
    return [...this.decorators];
  }
}
