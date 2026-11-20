import { ArgCountCommand, type CommandContext } from '../../core/index.js';

export class UndoCommand extends ArgCountCommand {
  constructor() {
    super('undo', 'undo', 'undo the last edit command', 0);
  }

  protected execute(_args: readonly string[], { editor }: CommandContext): string[] {
    return [editor.undo()];
  }
}
