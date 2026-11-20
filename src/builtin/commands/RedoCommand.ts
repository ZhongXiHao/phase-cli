import { ArgCountCommand, type CommandContext } from '../../core/index.js';

export class RedoCommand extends ArgCountCommand {
  constructor() {
    super('redo', 'redo', 'redo the last undone edit command', 0);
  }

  protected execute(_args: readonly string[], { editor }: CommandContext): string[] {
    return [editor.redo()];
  }
}
