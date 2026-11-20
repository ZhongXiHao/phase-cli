import { ArgCountCommand, type CommandContext } from '../../core/index.js';

/** 列出当前已注册的全部命令（含插件命令），按注册顺序。 */
export class HelpCommand extends ArgCountCommand {
  constructor() {
    super('help', 'help', 'show all commands and their syntax', 0);
  }

  protected execute(_args: readonly string[], context: CommandContext): string[] {
    const commands = context.commands();
    const width = Math.max(...commands.map((c) => c.usage.length));
    return [
      'Commands (a line starting with # is a comment; use "double quotes" for arguments with spaces):',
      ...commands.map((c) => `  ${c.usage.padEnd(width + 2)}${c.description}`),
    ];
  }
}
