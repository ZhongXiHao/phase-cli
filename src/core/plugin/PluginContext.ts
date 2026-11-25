import type { DocumentListener } from '../app/DocumentListener.js';
import type { Command } from '../cli/Command.js';
import type { TreeDecorator } from '../cli/TreeDecorator.js';
import type { AttributeHandler } from '../model/extension/AttributeHandler.js';
import type { Shape } from '../model/shape/Shape.js';
import type { ShapeProvider } from '../model/extension/ShapeProvider.js';

/**
 * 插件在 activate 中拿到的注册入口。注册先进入暂存区，activate 正常返回且校验通过后才整体生效；
 * 任何一步失败，本插件的全部暂存注册一起丢弃（见 PluginHost）。
 */
export interface PluginContext {
  /** 配置文件中该插件项的 `options`；代码装配时由组合根传入；缺省为空对象。 */
  readonly options: Readonly<Record<string, unknown>>;

  registerShape(provider: ShapeProvider): void;
  registerCommand(command: Command): void;
  registerTreeDecorator(decorator: TreeDecorator): void;
  registerAttributeHandler(handler: AttributeHandler): void;
  /** 观察文档的打开与保存（不属于四个扩展点，不参与清单比较，但同样随插件整体生效或撤销）。 */
  addDocumentListener(listener: DocumentListener): void;

  /** 当前已生效的图形类型名（按注册顺序），实时反映后续插件的注册。 */
  shapeTypes(): readonly string[];

  /**
   * 经由已生效的 ShapeProvider 按类型名创建图形（与 `create <type> <id> <args…>` 同一条路径、同样的参数校验）。
   * 供复合图形在自己的 `create` 中用已注册类型搭建子部件，而不依赖提供这些类型的插件；
   * activate 返回后仍可调用。类型未注册报 `unknown shape type`。
   */
  createShape(type: string, id: string, args: readonly string[]): Shape;
}
