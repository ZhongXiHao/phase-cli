import { ArgCountCommand, type CommandContext } from '../../core/index.js';

export class ExitCommand extends ArgCountCommand {
  constructor() {
    super('exit', 'exit', 'leave the editor (Ctrl+D also works)', 0);
  }

  protected execute(_args: readonly string[], context: CommandContext): string[] {
    context.requestExit();
    return [];
  }
}
