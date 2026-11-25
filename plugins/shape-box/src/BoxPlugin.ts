import type { Plugin, PluginContext } from '../../../src/core/index.js';
import { BoxAttributes } from './BoxAttributes.js';
import { BoxProvider } from './BoxProvider.js';
import { BoxTypeLabel } from './BoxTypeLabel.js';

/**
 * 图形插件 box：一个类型（ShapeProvider）、一个属性处理器、一个树标签。
 * options.fill（可选，字符串）：新建 box 的框体颜色，缺省 #4a90d9。
 */
export class BoxPlugin implements Plugin {
  readonly name = '@svgframe/plugin-shape-box';
  static readonly DEFAULT_FILL = '#4a90d9';

  activate(context: PluginContext): void {
    const fill = context.options['fill'] ?? BoxPlugin.DEFAULT_FILL;
    if (typeof fill !== 'string' || fill === '') {
      throw new Error('options.fill must be a non-empty string');
    }
    context.registerShape(new BoxProvider(context, fill));
    context.registerAttributeHandler(new BoxAttributes());
    context.registerTreeDecorator(new BoxTypeLabel());
  }
}
