import { DocumentListenerRegistry } from '../app/DocumentListenerRegistry.js';
import type { EditorExtensions } from '../app/EditorExtensions.js';
import type { CliExtensions } from '../cli/CliExtensions.js';
import { CommandRegistry } from '../cli/CommandRegistry.js';
import { TreeDecoratorRegistry } from '../cli/TreeDecoratorRegistry.js';
import { AttributeHandlerRegistry } from '../model/extension/AttributeHandlerRegistry.js';
import { ShapeRegistry } from '../model/extension/ShapeRegistry.js';

/** 全部已生效的扩展。新建时全部为空：内核不预置任何图形、命令、处理器或标签。 */
export class Extensions implements EditorExtensions, CliExtensions {
  readonly shapes = new ShapeRegistry();
  readonly attributes = new AttributeHandlerRegistry();
  readonly documentListeners = new DocumentListenerRegistry();
  readonly commands = new CommandRegistry();
  readonly decorators = new TreeDecoratorRegistry();
}
