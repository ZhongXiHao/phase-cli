/** 一条命令对外可见的说明（help 用）；Command 在此基础上加上执行方法。 */
export interface CommandInfo {
  /** 命令名，注册名，全局唯一。 */
  readonly name: string;
  /** 如 `move <id> <dx> <dy>`；用于 help 与参数错误提示。 */
  readonly usage: string;
  /** help 中的一句话说明。 */
  readonly description: string;
}
