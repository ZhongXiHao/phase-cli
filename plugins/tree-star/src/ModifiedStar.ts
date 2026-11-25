import type { DocumentListener, DocumentView, ShapeView, TreeDecorator } from '../../../src/core/index.js';

/**
 * 树标签 `modified-star`：为"与上次保存（或打开）时内容不一致"的节点在行尾追加 `*`。
 *
 * 语义（见 ADR）：
 * - 按内容比较：编辑后再 undo / 手动改回保存时的值，`*` 消失；保存或重新打开后全部清除。
 * - 节点的"内容" = 自身属性 + 文本 + 父节点 id。新建的节点（快照里没有的 id）立即标记；
 *   容器的子节点增减或子孙被修改，不会让容器自己标 `*`（不向祖先传播）。
 * - 标题行（画布根）表示整份文档：画布尺寸、任一节点的内容、节点集合或兄弟顺序与快照不同时标 `*`，
 *   因此删除节点、front / back 这类不改变任何节点自身内容的编辑也能看出来。
 *
 * 状态全部在实例字段里：每个插件实例（每个编辑会话）各自独立。
 */
export class ModifiedStar implements TreeDecorator, DocumentListener {
  readonly name = 'modified-star';
  static readonly MARK = '*';

  /** 当前文档（只读视图，随编辑实时变化）。 */
  private document: DocumentView | null = null;
  /** 快照：id → 节点内容指纹。 */
  private savedNodes = new Map<string, string>();
  /** 快照：整份文档的指纹。 */
  private savedDocument = '';

  documentOpened(document: DocumentView): void {
    this.takeSnapshot(document);
  }

  documentSaved(document: DocumentView): void {
    this.takeSnapshot(document);
  }

  decorate(node: ShapeView): string | undefined {
    if (this.document === null) {
      return undefined;
    }
    const changed =
      node === this.document.root
        ? ModifiedStar.documentFingerprint(this.document) !== this.savedDocument
        : this.savedNodes.get(node.id) !== ModifiedStar.nodeFingerprint(node);
    return changed ? ModifiedStar.MARK : undefined;
  }

  private takeSnapshot(document: DocumentView): void {
    this.document = document;
    this.savedNodes = new Map(ModifiedStar.descendants(document.root).map((n) => [n.id, ModifiedStar.nodeFingerprint(n)]));
    this.savedDocument = ModifiedStar.documentFingerprint(document);
  }

  private static nodeFingerprint(node: ShapeView): string {
    return JSON.stringify([node.parent?.id ?? null, node.attributes(), node.textContent()]);
  }

  /** 尺寸 + 深度优先顺序下每个节点的指纹（顺序本身记录了结构与兄弟次序）。 */
  private static documentFingerprint(document: DocumentView): string {
    const nodes = ModifiedStar.descendants(document.root).map((n) => ModifiedStar.nodeFingerprint(n));
    return JSON.stringify([document.width, document.height, nodes]);
  }

  private static descendants(root: ShapeView): ShapeView[] {
    return root.children().flatMap((child) => [child, ...ModifiedStar.descendants(child)]);
  }
}
