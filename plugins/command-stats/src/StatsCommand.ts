import { ArgCountCommand, type CommandContext, type ShapeView } from '../../../src/core/index.js';

/**
 * `stats`：从画布子节点起按当前子节点顺序深度优先遍历。
 * 叶子按类型计数（类型按首次出现的顺序列出）；容器（普通 g 与 box 等复合图形）只计入 containers，
 * 其内部的叶子照常计数；画布根不计入。只读，不经过 Editor 的编辑方法，因而不进入 undo 栈。
 */
export class StatsCommand extends ArgCountCommand {
  constructor() {
    super('stats', 'stats', 'count leaf shapes by type, and containers', 0);
  }

  protected execute(_args: readonly string[], { editor }: CommandContext): string[] {
    const counts = new Map<string, number>();
    let containers = 0;
    const visit = (node: ShapeView): void => {
      if (node.isContainer) {
        containers += 1;
        node.children().forEach(visit);
      } else {
        counts.set(node.kind, (counts.get(node.kind) ?? 0) + 1);
      }
    };
    editor.documentView().root.children().forEach(visit);

    const total = [...counts.values()].reduce((sum, n) => sum + n, 0);
    const perType = [...counts].map(([kind, n]) => `${kind}: ${n}  `).join('');
    return [`${perType}(total ${total}, containers ${containers})`];
  }
}
