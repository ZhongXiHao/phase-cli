/** 属性处理器执行一次修改后的结果摘要：执行（及 redo）时显示 `applied`，undo 时显示 `reverted`。 */
export interface AttributeChange {
  readonly applied: string;
  readonly reverted: string;
}
