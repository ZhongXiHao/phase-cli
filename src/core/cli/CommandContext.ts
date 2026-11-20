import type { Editor } from '../app/Editor.js';
import type { CommandInfo } from './CommandInfo.js';
import type { TreeDecorator } from './TreeDecorator.js';

/** 内核交给命令的运行环境：编辑会话门面，以及当前已注册扩展的只读清单。 */
export interface CommandContext {
  readonly editor: Editor;
  /** 已注册的全部命令，按注册顺序（help 用）。 */
  commands(): readonly CommandInfo[];
  /** 已注册的全部树标签，按注册顺序（tree 用）。 */
  treeDecorators(): readonly TreeDecorator[];
  /** 请求结束会话（exit 用）。 */
  requestExit(): void;
}
