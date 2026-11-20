import { ArgCountCommand, NumberCodec, type CommandContext } from '../../core/index.js';

export class ScaleCommand extends ArgCountCommand {
  constructor() {
    super('scale', 'scale <id> <factor>', 'scale position and size by factor (> 0); recursive for containers', 2);
  }

  protected execute(args: readonly string[], { editor }: CommandContext): string[] {
    const [id, factor] = args as [string, string];
    return [editor.scale(id, NumberCodec.parse(factor))];
  }
}
