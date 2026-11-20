import { ArgCountCommand, NumberCodec, type CommandContext } from '../../core/index.js';

export class CanvasCommand extends ArgCountCommand {
  constructor() {
    super('canvas', 'canvas [w] [h]', 'show canvas size, or resize it', 0, 2);
  }

  protected override acceptsArgCount(count: number): boolean {
    return count === 0 || count === 2;
  }

  protected execute(args: readonly string[], { editor }: CommandContext): string[] {
    if (args.length === 0) {
      return [editor.canvas()];
    }
    const width = NumberCodec.parse(args[0] as string);
    const height = NumberCodec.parse(args[1] as string);
    return [editor.canvas({ width, height })];
  }
}
