import { TypeScope, type AttributeChange, type AttributeHandler, type AttributeTarget } from '../../../src/core/index.js';
import { Box } from './Box.js';

/**
 * AttributeHandler（作用于类型 box）：
 *   fill  → 只改内部矩形的 fill（不像普通 g 那样递归到全部子节点）
 *   label → 改写内部文字的内容（g 本身没有 label 属性，不必扩张内核白名单）
 * 只经由 AttributeTarget 读写目标子树；一次 set 的撤销与失败回滚由内核的快照负责。
 */
export class BoxAttributes implements AttributeHandler {
  readonly name = 'box-attributes';
  readonly scope = new TypeScope(Box.TYPE);
  readonly attributes = ['fill', 'label'];

  apply(target: AttributeTarget, attribute: string, value: string): AttributeChange {
    const id = target.view.id;
    const parts = Box.partIds(id);
    if (attribute === 'fill') {
      const old = target.part(parts.rect).attributes().find(([name]) => name === 'fill')?.[1] ?? 'none';
      target.set(parts.rect, 'fill', value);
      return { applied: `box#${id} fill propagated to ${parts.rect}`, reverted: `box#${id} fill restored: ${old}` };
    }
    const old = target.part(parts.label).textContent() ?? '';
    target.set(parts.label, 'text', value);
    return { applied: `box#${id} label updated: "${value}"`, reverted: `box#${id} label restored: "${old}"` };
  }
}
