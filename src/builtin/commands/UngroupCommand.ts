import { ArgCountCommand, type CommandContext } from '../../core/index.js';

export class UngroupCommand extends ArgCountCommand {
  constructor() {
    super('ungroup', 'ungroup <gid>', 'dissolve a container, lifting its children one level', 1);
  }

  protected execute(args: readonly string[], { editor }: CommandContext): string[] {
    return [editor.ungroup(args[0] as string)];
  }
}
