import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  Group,
  type AttributeHandler,
  type Command,
  type DocumentListener,
  type PluginContext,
  type Shape,
  type ShapeProvider,
  type TreeDecorator,
} from '../../../src/core/index.js';
import { Box, BoxPlugin, BoxProvider, BoxTypeLabel } from '../src/index.js';

/**
 * 单元测试：用测试替身代替扩展上下文，不装任何其他插件（连内置图形也不装）。
 * createShape 由替身记录调用并返回占位图形。
 */
class StubContext implements PluginContext {
  readonly shapes: ShapeProvider[] = [];
  readonly handlers: AttributeHandler[] = [];
  readonly decorators: TreeDecorator[] = [];
  readonly commands: Command[] = [];
  readonly created: Array<[string, string, readonly string[]]> = [];

  constructor(readonly options: Record<string, unknown> = {}) {}

  registerShape(provider: ShapeProvider): void {
    this.shapes.push(provider);
  }
  registerCommand(command: Command): void {
    this.commands.push(command);
  }
  registerTreeDecorator(decorator: TreeDecorator): void {
    this.decorators.push(decorator);
  }
  registerAttributeHandler(handler: AttributeHandler): void {
    this.handlers.push(handler);
  }
  addDocumentListener(_listener: DocumentListener): void {}
  shapeTypes(): readonly string[] {
    return ['rect', 'text'];
  }
  createShape(type: string, id: string, args: readonly string[]): Shape {
    this.created.push([type, id, args]);
    return new Group(id);
  }
}

function activated(options?: Record<string, unknown>): StubContext {
  const context = new StubContext(options);
  new BoxPlugin().activate(context);
  return context;
}

describe('BoxPlugin.activate', () => {
  it('registers exactly what package.json declares in contributes', () => {
    const { contributes } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as {
      contributes: Record<string, string[]>;
    };
    const context = activated();
    expect({
      shapes: context.shapes.map((s) => s.type),
      attributes: context.handlers.map((h) => h.name),
      decorators: context.decorators.map((d) => d.name),
    }).toEqual(contributes);
    expect(context.commands).toEqual([]);
  });

  it('options.fill sets the frame colour; a bad option fails activation', () => {
    const context = activated({ fill: '#f5a623' });
    context.shapes[0]?.create('n1', ['0', '0', '10', '10', 'x']);
    expect(context.created[0]).toEqual(['rect', 'n1-rect', ['0', '0', '10', '10', '#f5a623']]);
    expect(() => activated({ fill: 7 })).toThrow('options.fill must be a non-empty string');
  });
});

describe('BoxProvider', () => {
  it('builds the two parts through the context with derived ids and the label at (x + 20, y + h/2 + 5)', () => {
    const context = new StubContext();
    const box = new BoxProvider(context, '#4a90d9').create('n1', ['120', '100', '160', '60', '开始']);
    expect(context.created).toEqual([
      ['rect', 'n1-rect', ['120', '100', '160', '60', '#4a90d9']],
      ['text', 'n1-label', ['140', '135', '开始']],
    ]);
    expect(box).toBeInstanceOf(Box);
    expect(box.children().map((c) => c.id)).toEqual(['n1-rect', 'n1-label']);
    expect(box.compositionNote()).toBe('(g#n1 + rect#n1-rect + text#n1-label)');
    expect([box.kind, box.tag, box.label(), box.canUngroup()]).toEqual(['box', 'g', 'box#n1', false]);
  });

  it('fractional geometry is formatted the way the kernel formats numbers', () => {
    const context = new StubContext();
    new BoxProvider(context, 'red').create('b', ['0.5', '1', '2', '3', 'x']);
    expect(context.created[1]).toEqual(['text', 'b-label', ['20.5', '7.5', 'x']]);
  });

  it('wrong argument count is a usage error and creates nothing', () => {
    const context = new StubContext();
    expect(() => new BoxProvider(context, 'red').create('n1', ['1', '2', '3', '4'])).toThrow(
      'usage: create box <id> <x> <y> <w> <h> "<label>"',
    );
    expect(context.created).toEqual([]);
  });

  it('readback check: both parts present with the right types, otherwise a problem description', () => {
    const provider = new BoxProvider(new StubContext(), 'red');
    const box = provider.fromElement('n1') as Box;
    expect(provider.checkReadback(box)).toBe('box n1 is missing part n1-rect');
    box.insertChild(new Group('n1-rect'));
    expect(provider.checkReadback(box)).toBe('box n1 part n1-rect is a g, expected rect');
    expect(provider.checkReadback(new Group('g1'))).toBe('box g1 was not read as a box');
  });
});

describe('BoxTypeLabel', () => {
  it('labels box nodes only', () => {
    const label = new BoxTypeLabel();
    expect(label.decorate(new Box('n1'))).toBe('(box)');
    expect(label.decorate(new Group('g1'))).toBeUndefined();
  });
});
