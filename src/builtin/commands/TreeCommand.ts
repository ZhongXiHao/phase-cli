import { ArgCountCommand, TreeRenderer, type CommandContext } from '../../core/index.js';

/** 结构树；行尾标签来自当前已注册的 TreeDecorator，本命令不认识任何具体标签。 */
export class TreeCommand extends ArgCountCommand {
  constructor() {
    super('tree', 'tree [id]', 'show the structure tree (whole document, or the subtree of <id>)', 0, 1);
  }

  protected execute(args: readonly string[], { editor, treeDecorators }: CommandContext): string[] {
    const renderer = new TreeRenderer(treeDecorators());
    return args.length === 0
      ? renderer.renderDocument(editor.documentView())
      : renderer.renderSubtree(editor.shapeView(args[0] as string));
  }
}
