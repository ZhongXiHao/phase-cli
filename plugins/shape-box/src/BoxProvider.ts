import { InvalidArgumentsError, NumberCodec, type PluginContext, type Shape, type ShapeProvider } from '../../../src/core/index.js';
import { Box } from './Box.js';

/**
 * ShapeProvider：`create box <id> <x> <y> <w> <h> "<label>"`。
 * 子部件经由已注册的 rect / text 类型创建（PluginContext.createShape），参数校验沿用它们自己的规则，
 * 本插件不依赖提供这两种类型的插件。标题位于 (x + 20, y + h/2 + 5)。
 */
export class BoxProvider implements ShapeProvider {
  readonly type = Box.TYPE;
  readonly elementName = 'g';
  static readonly USAGE = 'create box <id> <x> <y> <w> <h> "<label>"';

  constructor(
    private readonly context: Pick<PluginContext, 'createShape'>,
    private readonly fill: string,
  ) {}

  create(id: string, args: readonly string[]): Shape {
    if (args.length !== 5) {
      throw new InvalidArgumentsError(BoxProvider.USAGE);
    }
    const [x, y, w, h, label] = args as [string, string, string, string, string];
    const { rect, label: labelId } = Box.partIds(id);
    const frame = this.context.createShape('rect', rect, [x, y, w, h, this.fill]);
    const textX = NumberCodec.format(NumberCodec.parse(x) + 20);
    const textY = NumberCodec.format(NumberCodec.parse(y) + NumberCodec.parse(h) / 2 + 5);
    const caption = this.context.createShape('text', labelId, [textX, textY, label]);

    const box = new Box(id);
    box.insertChild(frame);
    box.insertChild(caption);
    return box;
  }

  /** 读回：先建空容器，子元素由解析器照常读入，随后经 checkReadback 校验。 */
  fromElement(id: string): Shape {
    return new Box(id);
  }

  checkReadback(shape: Shape): string | undefined {
    return shape instanceof Box ? shape.problem() : `box ${shape.id} was not read as a box`;
  }
}
