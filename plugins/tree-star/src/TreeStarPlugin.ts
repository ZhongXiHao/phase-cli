import type { Plugin, PluginContext } from '../../../src/core/index.js';
import { ModifiedStar } from './ModifiedStar.js';

/** 树标签插件：同一个 ModifiedStar 实例既是树标签，又观察文档的打开与保存（用于建立快照）。 */
export class TreeStarPlugin implements Plugin {
  readonly name = '@svgframe/plugin-tree-star';

  activate(context: PluginContext): void {
    const star = new ModifiedStar();
    context.registerTreeDecorator(star);
    context.addDocumentListener(star);
  }
}
