import { UnknownShapeTypeError } from '../errors/UnknownShapeTypeError.js';
import type { Shape } from '../shape/Shape.js';
import type { ShapeProvider } from './ShapeProvider.js';

/**
 * 已注册的图形类型：类型名 → ShapeProvider。内核里唯一按类型名查找图形实现的地方，
 * 表里的内容全部来自插件（包括内置图形插件），内核不预置任何类型。
 */
export class ShapeRegistry {
  private readonly byType = new Map<string, ShapeProvider>();

  register(provider: ShapeProvider): void {
    if (this.byType.has(provider.type)) {
      throw new Error(`shape type already registered: ${provider.type}`);
    }
    this.byType.set(provider.type, provider);
  }

  has(type: string): boolean {
    return this.byType.has(type);
  }

  /** 按注册顺序。 */
  types(): string[] {
    return [...this.byType.keys()];
  }

  /** CLI 路径。未注册的类型报 `unknown shape type: <type> (is the plugin loaded?)`。 */
  create(type: string, id: string, args: readonly string[]): Shape {
    const provider = this.byType.get(type);
    if (provider === undefined) {
      throw new UnknownShapeTypeError(type);
    }
    return provider.create(id, args);
  }

  /** 读回路径：选出负责该元素的 provider，规则见 ShapeProvider 的说明。 */
  readerFor(elementName: string, dataKind?: string): ShapeProvider | undefined {
    if (dataKind !== undefined) {
      const special = this.byType.get(dataKind);
      if (special !== undefined && special.elementName === elementName) {
        return special;
      }
    }
    const plain = this.byType.get(elementName);
    return plain !== undefined && plain.elementName === elementName ? plain : undefined;
  }
}
