import { ArgCountCommand, type CommandContext } from '../../core/index.js';

export class CreateCommand extends ArgCountCommand {
  /** @param shapeTypes 当前已注册的图形类型，help 文案据此生成（装了 box 插件就会列出 box）。 */
  constructor(private readonly shapeTypes: () => readonly string[]) {
    super('create', 'create <type> <id> [params…] [in <containerId>]', '', 2, Number.POSITIVE_INFINITY);
  }

  override get description(): string {
    return `create a shape: ${this.shapeTypes().join(' | ')}`;
  }

  protected execute(args: readonly string[], { editor }: CommandContext): string[] {
    const [type, id, ...rest] = args as [string, string, ...string[]];
    // 尾缀 `in <containerId>`：倒数第二个 token 恰为 `in`
    const hasContainer = rest.length >= 2 && rest[rest.length - 2] === 'in';
    const params = hasContainer ? rest.slice(0, -2) : rest;
    const containerId = hasContainer ? rest[rest.length - 1] : undefined;
    return [editor.createShape(type, id, params, containerId)];
  }
}
