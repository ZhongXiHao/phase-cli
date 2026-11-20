import { ArgCountCommand, type CommandContext } from '../../core/index.js';

export class BackCommand extends ArgCountCommand {
  constructor() {
    super('back', 'back <id>', 'send to back among siblings', 1);
  }

  protected execute(args: readonly string[], { editor }: CommandContext): string[] {
    return [editor.back(args[0] as string)];
  }
}
