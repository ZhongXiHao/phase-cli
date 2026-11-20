import type { CommandContext } from './CommandContext.js';
import type { CommandInfo } from './CommandInfo.js';

/**
 * 扩展点：一条用户可输入的命令。命令名、参数规则、help 文案都由实现提供；
 * 内核按命令名在 CommandRegistry 中分发，不认识任何具体命令。
 *
 * 契约：`run` 返回要打印的输出行；失败时抛出 DomainError（内核加 `error:` 前缀打印），
 * 失败的命令不得改变文档状态。会改文档的命令应经由 Editor 的编辑方法，从而自动进入 undo 栈。
 */
export interface Command extends CommandInfo {
  run(args: readonly string[], context: CommandContext): string[];
}
