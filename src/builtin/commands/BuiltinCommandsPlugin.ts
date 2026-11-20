import type { Plugin, PluginContext } from '../../core/index.js';
import { AddToCommand } from './AddToCommand.js';
import { BackCommand } from './BackCommand.js';
import { CanvasCommand } from './CanvasCommand.js';
import { CreateCommand } from './CreateCommand.js';
import { DeleteCommand } from './DeleteCommand.js';
import { ExitCommand } from './ExitCommand.js';
import { FrontCommand } from './FrontCommand.js';
import { GroupCommand } from './GroupCommand.js';
import { HelpCommand } from './HelpCommand.js';
import { InitCommand } from './InitCommand.js';
import { MoveCommand } from './MoveCommand.js';
import { ReadCommand } from './ReadCommand.js';
import { RedoCommand } from './RedoCommand.js';
import { SaveCommand } from './SaveCommand.js';
import { ScaleCommand } from './ScaleCommand.js';
import { SetCommand } from './SetCommand.js';
import { ShowCommand } from './ShowCommand.js';
import { TreeCommand } from './TreeCommand.js';
import { UndoCommand } from './UndoCommand.js';
import { UngroupCommand } from './UngroupCommand.js';

/**
 * 内置命令插件：Phase 1 的 20 条命令，经同一条注册路径装入。
 * 注册顺序即 help 的列出顺序，与 Phase 1 一致。
 */
export class BuiltinCommandsPlugin implements Plugin {
  readonly name = 'builtin-commands';

  activate(context: PluginContext): void {
    for (const command of [
      new InitCommand(),
      new ReadCommand(),
      new SaveCommand(),
      new CanvasCommand(),
      new CreateCommand(() => context.shapeTypes()),
      new DeleteCommand(),
      new MoveCommand(),
      new ScaleCommand(),
      new SetCommand(),
      new GroupCommand(),
      new UngroupCommand(),
      new AddToCommand(),
      new FrontCommand(),
      new BackCommand(),
      new TreeCommand(),
      new ShowCommand(),
      new UndoCommand(),
      new RedoCommand(),
      new HelpCommand(),
      new ExitCommand(),
    ]) {
      context.registerCommand(command);
    }
  }
}
