import type { CommandRegistry } from './CommandRegistry.js';
import type { TreeDecoratorRegistry } from './TreeDecoratorRegistry.js';

/** 文本界面用到的扩展：命令与树标签。 */
export interface CliExtensions {
  readonly commands: CommandRegistry;
  readonly decorators: TreeDecoratorRegistry;
}
