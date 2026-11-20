import { ArgCountCommand, type CommandContext } from '../../core/index.js';

export class GroupCommand extends ArgCountCommand {
  constructor() {
    super('group', 'group <newGid> <id1> <id2>…', 'wrap existing shapes into a new container', 2, Number.POSITIVE_INFINITY);
  }

  protected execute(args: readonly string[], { editor }: CommandContext): string[] {
    const [newId, ...ids] = args as [string, ...string[]];
    return [editor.group(newId, ids)];
  }
}
