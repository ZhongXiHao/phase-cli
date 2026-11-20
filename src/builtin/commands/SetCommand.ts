import { ArgCountCommand, type CommandContext } from '../../core/index.js';

export class SetCommand extends ArgCountCommand {
  constructor() {
    super('set', 'set <id> <attr> <value>', 'set fill | stroke | stroke-width | a geometry attribute | text', 3);
  }

  protected execute(args: readonly string[], { editor }: CommandContext): string[] {
    const [id, attribute, value] = args as [string, string, string];
    return [editor.set(id, attribute, value)];
  }
}
