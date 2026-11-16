/** 源码中的一段字符区间，[start, end)，按 UTF-16 偏移计（与 TextDocument.positionAt 一致）。 */
export interface TextSpan {
  readonly start: number;
  readonly end: number;
}

/**
 * 大纲树上的一个元素节点。只记录大纲需要的信息：标签名、id、源码位置、子元素。
 * 与 vscode 无关，方便脱离 VSCode 单独测试。
 */
export class OutlineNode {
  constructor(
    readonly tag: string,
    readonly id: string | undefined,
    /** 整个元素：从 `<` 到结束标签（或 `/>`）的 `>` 之后 */
    readonly span: TextSpan,
    /** 开始标签里的标签名，点击大纲节点时选中这一段 */
    readonly nameSpan: TextSpan,
    readonly children: readonly OutlineNode[],
  ) {}

  /** 大纲中显示的文字：有 id 时为 `标签名#id`，否则仅标签名。 */
  get label(): string {
    return this.id === undefined ? this.tag : `${this.tag}#${this.id}`;
  }
}
