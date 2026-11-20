import type { AttributeHandlerRegistry } from '../model/extension/AttributeHandlerRegistry.js';
import type { ShapeRegistry } from '../model/extension/ShapeRegistry.js';
import type { DocumentListenerRegistry } from './DocumentListenerRegistry.js';

/** Editor 用到的扩展：图形类型、属性处理器、文档监听者。全部是"活"的注册表，内容由插件填充。 */
export interface EditorExtensions {
  readonly shapes: ShapeRegistry;
  readonly attributes: AttributeHandlerRegistry;
  readonly documentListeners: DocumentListenerRegistry;
}
