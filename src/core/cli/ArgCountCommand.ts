import { InvalidArgumentsError } from '../model/errors/InvalidArgumentsError.js';
import type { Command } from './Command.js';
import type { CommandContext } from './CommandContext.js';

/**
 * Command 的便捷基类（Template Method）：先检查参数个数，再交给子类把
 * 字符串参数转成类型化参数、调用 Editor。子类只做"文本 → 调用"的翻译，不含业务规则。
 */
export abstract class ArgCountCommand implements Command {
  protected constructor(
    readonly name: string,
    readonly usage: string,
    private readonly summary: string,
    private readonly minArgs: number,
    private readonly maxArgs: number = minArgs,
  ) {}

  /** 子类可重写为随注册内容变化的文案。 */
  get description(): string {
    return this.summary;
  }

  run(args: readonly string[], context: CommandContext): string[] {
    if (!this.acceptsArgCount(args.length)) {
      throw new InvalidArgumentsError(this.usage);
    }
    return this.execute(args, context);
  }

  /** 默认接受 [minArgs, maxArgs]；"要么 0 个要么 2 个"之类的规则由子类重写。 */
  protected acceptsArgCount(count: number): boolean {
    return count >= this.minArgs && count <= this.maxArgs;
  }

  protected abstract execute(args: readonly string[], context: CommandContext): string[];
}
