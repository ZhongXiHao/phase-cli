import type { Command } from './Command.js';
import type { CommandContext } from './CommandContext.js';
import { UnknownCommandError } from './UnknownCommandError.js';

/**
 * 已注册的命令：命令名 → Command。内核里唯一按命令名分派的地方，
 * 表里的内容全部来自插件（包括内置命令插件），内核不预置任何命令。
 */
export class CommandRegistry {
  private readonly byName = new Map<string, Command>();

  register(command: Command): void {
    if (this.byName.has(command.name)) {
      throw new Error(`command already registered: ${command.name}`);
    }
    this.byName.set(command.name, command);
  }

  has(name: string): boolean {
    return this.byName.has(name);
  }

  /** 按注册顺序，供 help 使用。 */
  all(): Command[] {
    return [...this.byName.values()];
  }

  dispatch(tokens: readonly string[], context: CommandContext): string[] {
    const [name, ...args] = tokens as [string, ...string[]];
    const command = this.byName.get(name);
    if (command === undefined) {
      throw new UnknownCommandError(name);
    }
    return command.run(args, context);
  }
}
