import type { DocumentView } from '../model/DocumentView.js';
import { NumberCodec } from '../model/NumberCodec.js';
import type { ShapeView } from '../model/shape/ShapeView.js';
import type { TreeDecorator } from './TreeDecorator.js';

interface Entry {
  readonly head: string;
  readonly description: string;
  readonly labels: readonly string[];
}

/**
 * 结构树，属性内联。所有带描述的行的描述列统一对齐：
 * 列位置 = 全树最长的"前缀 + 元素名#id" + 2 个空格。
 * 行尾标签由 TreeDecorator 提供，按注册顺序以空格拼接；没有标签时输出与 Phase 1 逐字节相同。
 * 渲染器不认识任何具体标签，新增标签不需要改这里。
 */
export class TreeRenderer {
  constructor(private readonly decorators: readonly TreeDecorator[] = []) {}

  renderDocument(document: DocumentView): string[] {
    const header = `svg (${NumberCodec.format(document.width)}x${NumberCodec.format(document.height)})`;
    const entries: Entry[] = [];
    this.walk(document.root.children(), '', entries);
    return [this.withLabels(header, this.labelsFor(document.root)), ...this.align(entries)];
  }

  /** 只显示以 root 为根的子树。 */
  renderSubtree(root: ShapeView): string[] {
    const entries: Entry[] = [{ head: TreeRenderer.nodeName(root), description: root.describe(), labels: this.labelsFor(root) }];
    this.walk(root.children(), '', entries);
    return this.align(entries);
  }

  private walk(nodes: readonly ShapeView[], prefix: string, entries: Entry[]): void {
    nodes.forEach((node, index) => {
      const last = index === nodes.length - 1;
      entries.push({
        head: `${prefix}${last ? '└── ' : '├── '}${TreeRenderer.nodeName(node)}`,
        description: node.describe(),
        labels: this.labelsFor(node),
      });
      this.walk(node.children(), `${prefix}${last ? '    ' : '│   '}`, entries);
    });
  }

  private align(entries: readonly Entry[]): string[] {
    const width = Math.max(0, ...entries.filter((e) => e.description !== '').map((e) => e.head.length));
    return entries.map((e) =>
      this.withLabels(e.description === '' ? e.head : `${e.head.padEnd(width + 2)}${e.description}`, e.labels),
    );
  }

  private labelsFor(node: ShapeView): string[] {
    return this.decorators.map((d) => d.decorate(node)).filter((label): label is string => label !== undefined);
  }

  private withLabels(line: string, labels: readonly string[]): string {
    return labels.length === 0 ? line : `${line} ${labels.join(' ')}`;
  }

  /** 树按序列化后的元素名显示（box 显示为 `g#n1`，类型由标签补充）。 */
  private static nodeName(node: ShapeView): string {
    return `${node.tag}#${node.id}`;
  }
}
