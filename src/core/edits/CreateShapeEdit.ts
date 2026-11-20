import type { Document } from '../model/Document.js';
import type { ShapeRegistry } from '../model/extension/ShapeRegistry.js';
import type { Shape } from '../model/shape/Shape.js';
import type { EditCommand } from './EditCommand.js';

export class CreateShapeEdit implements EditCommand {
  /** 首次 execute 时创建，之后 redo 复用同一个对象，保证与其他命令持有的引用一致。 */
  private shape: Shape | null = null;

  constructor(
    private readonly document: Document,
    private readonly shapes: ShapeRegistry,
    private readonly type: string,
    private readonly id: string,
    private readonly args: readonly string[],
    private readonly containerId?: string,
  ) {}

  /** 复合图形一次创建整棵子树：子树内每个 id 都先查重，冲突则整条命令失败、什么都不留下。 */
  execute(): string {
    const shape = this.shape ?? this.shapes.create(this.type, this.id, this.args);
    this.document.assertSubtreeIdsFree(shape);
    const parent = this.containerId === undefined ? this.document.root : this.document.findContainer(this.containerId);

    parent.insertChild(shape);
    this.shape = shape;
    const note = shape.compositionNote();
    const created = note === undefined ? `${shape.label()} created` : `${shape.label()} created ${note}`;
    return this.containerId === undefined ? created : `${created} in ${parent.label()}`;
  }

  undo(): string {
    const shape = this.created();
    shape.parent?.removeChild(shape);
    return `${shape.label()} removed`;
  }

  private created(): Shape {
    if (this.shape === null) {
      throw new Error('CreateShapeEdit.undo called before execute');
    }
    return this.shape;
  }
}
