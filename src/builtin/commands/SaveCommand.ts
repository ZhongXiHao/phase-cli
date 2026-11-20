import { ArgCountCommand, type CommandContext } from '../../core/index.js';

export class SaveCommand extends ArgCountCommand {
  constructor() {
    super('save', 'save [file.svg]', 'save the document (no argument: back to the path it was read from)', 0, 1);
  }

  protected execute(args: readonly string[], { editor }: CommandContext): string[] {
    return [editor.save(args[0])];
  }
}
