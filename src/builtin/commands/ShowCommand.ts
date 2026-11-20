import { ArgCountCommand, ShowRenderer, type CommandContext } from '../../core/index.js';

export class ShowCommand extends ArgCountCommand {
  private readonly renderer = new ShowRenderer();

  constructor() {
    super('show', 'show <id>', 'show the attributes of one shape', 1);
  }

  protected execute(args: readonly string[], { editor }: CommandContext): string[] {
    return this.renderer.render(editor.shapeView(args[0] as string));
  }
}
