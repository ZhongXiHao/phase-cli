import { ArgCountCommand, type CommandContext } from '../../core/index.js';

export class DeleteCommand extends ArgCountCommand {
  constructor() {
    super('delete', 'delete <id>', 'delete a shape (a container with all its descendants)', 1);
  }

  protected execute(args: readonly string[], { editor }: CommandContext): string[] {
    return [editor.delete(args[0] as string)];
  }
}
