import type { DocumentListener } from '../app/DocumentListener.js';
import type { Command } from '../cli/Command.js';
import type { TreeDecorator } from '../cli/TreeDecorator.js';
import type { AttributeHandler } from '../model/extension/AttributeHandler.js';
import type { ShapeProvider } from '../model/extension/ShapeProvider.js';
import type { Shape } from '../model/shape/Shape.js';
import type { ExtensionCategory } from './Contributes.js';
import type { PluginContext } from './PluginContext.js';

/**
 * 一个插件在 activate 期间的暂存区，同时是交给插件的 PluginContext。
 * 注册只记录、不生效；PluginHost 校验通过后才把这里的内容提交到 Extensions。
 * activate 结束后关闭，之后再注册视为违反契约。
 */
export class StagedRegistrations implements PluginContext {
  readonly shapes: ShapeProvider[] = [];
  readonly commands: Command[] = [];
  readonly decorators: TreeDecorator[] = [];
  readonly attributeHandlers: AttributeHandler[] = [];
  readonly documentListeners: DocumentListener[] = [];
  private open = true;

  constructor(
    readonly options: Readonly<Record<string, unknown>>,
    private readonly committedShapeTypes: () => readonly string[],
    private readonly committedShapeFactory: (type: string, id: string, args: readonly string[]) => Shape,
  ) {}

  registerShape(provider: ShapeProvider): void {
    this.assertOpen();
    this.shapes.push(provider);
  }

  registerCommand(command: Command): void {
    this.assertOpen();
    this.commands.push(command);
  }

  registerTreeDecorator(decorator: TreeDecorator): void {
    this.assertOpen();
    this.decorators.push(decorator);
  }

  registerAttributeHandler(handler: AttributeHandler): void {
    this.assertOpen();
    this.attributeHandlers.push(handler);
  }

  addDocumentListener(listener: DocumentListener): void {
    this.assertOpen();
    this.documentListeners.push(listener);
  }

  shapeTypes(): readonly string[] {
    return this.committedShapeTypes();
  }

  /** 不受 close() 限制：复合图形在之后的 create 中调用。 */
  createShape(type: string, id: string, args: readonly string[]): Shape {
    return this.committedShapeFactory(type, id, args);
  }

  close(): void {
    this.open = false;
  }

  /** 各类别实际注册的名字，按注册顺序（用于查重与清单比较）。 */
  names(): Record<ExtensionCategory, string[]> {
    return {
      shapes: this.shapes.map((s) => s.type),
      commands: this.commands.map((c) => c.name),
      decorators: this.decorators.map((d) => d.name),
      attributes: this.attributeHandlers.map((h) => h.name),
    };
  }

  private assertOpen(): void {
    if (!this.open) {
      throw new Error('plugin registered an extension after activate() returned');
    }
  }
}
