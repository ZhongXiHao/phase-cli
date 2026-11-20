import { ArgCountCommand, NumberCodec, type CommandContext } from '../../core/index.js';

export class MoveCommand extends ArgCountCommand {
  constructor() {
    super('move', 'move <id> <dx> <dy>', 'translate by (dx, dy); a container moves as a whole', 3);
  }

  protected execute(args: readonly string[], { editor }: CommandContext): string[] {
    const [id, dx, dy] = args as [string, string, string];
    return [editor.move(id, NumberCodec.parse(dx), NumberCodec.parse(dy))];
  }
}
