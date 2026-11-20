import { ArgCountCommand, type CommandContext } from '../../core/index.js';

export class ReadCommand extends ArgCountCommand {
  constructor() {
    super('read', 'read <file.svg>', 'load an SVG file as the current document', 1);
  }

  protected execute(args: readonly string[], { editor }: CommandContext): string[] {
    return editor.read(args[0] as string);
  }
}
