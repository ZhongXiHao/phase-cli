import { Group, ShapeSpec, type Plugin, type PluginContext } from '../../core/index.js';
import { Circle } from './Circle.js';
import { Ellipse } from './Ellipse.js';
import { Line } from './Line.js';
import { Rect } from './Rect.js';
import { Text } from './Text.js';

/**
 * 内置图形插件：Phase 1 的六种图形，经同一条注册路径装入。
 * 注册顺序决定 `create` 的 help 文案中类型的顺序。
 */
export class BuiltinShapesPlugin implements Plugin {
  readonly name = 'builtin-shapes';

  activate(context: PluginContext): void {
    for (const spec of [Rect.spec(), Circle.spec(), Ellipse.spec(), Line.spec(), Text.spec(), BuiltinShapesPlugin.groupSpec()]) {
      context.registerShape(spec);
    }
  }

  /** `create g <id>`；Group 是内核类（group / ungroup 命令要用），这里只负责把它注册为 `g` 类型。 */
  private static groupSpec(): ShapeSpec {
    return new ShapeSpec('g', '<id>', [], [], (id, a) => new Group(id, a.optionalText('transform')));
  }
}
