import { ArgCountCommand, type CommandContext } from '../../core/index.js';

export class FrontCommand extends ArgCountCommand {
  constructor() {
    super('front', 'front <id>', 'bring to front among siblings', 1);
  }

  protected execute(args: readonly string[], { editor }: CommandContext): string[] {
    return [editor.front(args[0] as string)];
  }
}
