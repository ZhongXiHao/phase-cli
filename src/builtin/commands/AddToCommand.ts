import { ArgCountCommand, type CommandContext } from '../../core/index.js';

export class AddToCommand extends ArgCountCommand {
  constructor() {
    super('addto', 'addto <gid> <id>', 'move an existing shape into a container (as last child)', 2);
  }

  protected execute(args: readonly string[], { editor }: CommandContext): string[] {
    const [containerId, id] = args as [string, string];
    return [editor.addTo(containerId, id)];
  }
}
