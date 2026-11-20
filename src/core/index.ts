/**
 * 内核对插件公开的 API。插件（src/builtin 与 plugins/*）只能从这里导入，
 * 不得直接引用内核内部文件或宿主装配模块（由 .dependency-cruiser.cjs 检查）。
 */

// ---- 四个扩展点 ----
export type { ShapeProvider } from './model/extension/ShapeProvider.js';
export type { Command } from './cli/Command.js';
export type { TreeDecorator } from './cli/TreeDecorator.js';
export type { AttributeHandler } from './model/extension/AttributeHandler.js';

// ---- 插件机制 ----
export type { Plugin } from './plugin/Plugin.js';
export type { PluginContext } from './plugin/PluginContext.js';
export type { Contributes, ExtensionCategory } from './plugin/Contributes.js';

// ---- 扩展点配套类型与便捷实现 ----
export { ShapeSpec, type ShapeBuilder } from './model/extension/ShapeSpec.js';
export { ShapeAttributes } from './model/extension/ShapeAttributes.js';
export type { AttributeScope } from './model/extension/AttributeScope.js';
export { TypeScope } from './model/extension/TypeScope.js';
export { CategoryScope } from './model/extension/CategoryScope.js';
export { AnyShapeScope } from './model/extension/AnyShapeScope.js';
export { AttributeTarget } from './model/extension/AttributeTarget.js';
export type { AttributeChange } from './model/extension/AttributeChange.js';
export { ArgCountCommand } from './cli/ArgCountCommand.js';
export type { CommandContext } from './cli/CommandContext.js';
export type { CommandInfo } from './cli/CommandInfo.js';
export { TreeRenderer } from './cli/TreeRenderer.js';
export { ShowRenderer } from './cli/ShowRenderer.js';
export type { DocumentListener } from './app/DocumentListener.js';

// ---- 领域抽象 ----
export type { Editor } from './app/Editor.js';
export type { DocumentView } from './model/DocumentView.js';
export type { ShapeView } from './model/shape/ShapeView.js';
export { Shape } from './model/shape/Shape.js';
export { Group } from './model/shape/Group.js';
export { ShapeState, type StateValue } from './model/shape/ShapeState.js';
export type { StyleInit } from './model/shape/StyleInit.js';
export { NumberCodec } from './model/NumberCodec.js';

// ---- 领域错误（message 即 `error:` 之后的文本） ----
export { DomainError } from './model/errors/DomainError.js';
export { InvalidArgumentsError } from './model/errors/InvalidArgumentsError.js';
export { InvalidValueError } from './model/errors/InvalidValueError.js';
export { UnknownAttributeError } from './model/errors/UnknownAttributeError.js';
