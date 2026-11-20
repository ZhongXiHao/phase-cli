import { describe, expect, it } from 'vitest';
import { BuiltinCommandsPlugin } from '../../src/builtin/commands/BuiltinCommandsPlugin.js';
import { BuiltinShapesPlugin } from '../../src/builtin/shapes/BuiltinShapesPlugin.js';
import { Editor } from '../../src/core/app/Editor.js';
import { Interpreter } from '../../src/core/cli/Interpreter.js';
import {
  AnyShapeScope,
  ArgCountCommand,
  CategoryScope,
  TypeScope,
  type AttributeHandler,
  type AttributeScope,
  type Plugin,
  type PluginContext,
  type TreeDecorator,
} from '../../src/core/index.js';
import { PluginHost } from '../../src/core/plugin/PluginHost.js';
import { PluginInstallError } from '../../src/core/plugin/PluginInstallError.js';
import { FakeBoxPlugin } from '../support/FakeBoxPlugin.js';
import { InMemoryFileSystem } from '../support/InMemoryFileSystem.js';

class EchoCommand extends ArgCountCommand {
  constructor(name: string) {
    super(name, name, `test command ${name}`, 0);
  }

  protected execute(): string[] {
    return [`${this.name} ran`];
  }
}

class NamedDecorator implements TreeDecorator {
  constructor(readonly name: string) {}

  decorate(): undefined {
    return undefined;
  }
}

class NoopHandler implements AttributeHandler {
  constructor(
    readonly name: string,
    readonly scope: AttributeScope,
    readonly attributes: readonly string[],
  ) {}

  apply(): never {
    throw new Error('not used');
  }
}

/** 用一个回调描述 activate 做什么的测试插件。 */
class ScriptedPlugin implements Plugin {
  constructor(
    readonly name: string,
    private readonly body: (context: PluginContext) => void,
  ) {}

  activate(context: PluginContext): void {
    this.body(context);
  }
}

function installError(host: PluginHost, plugin: Plugin, manifest?: Parameters<PluginHost['install']>[1]): string {
  try {
    host.install(plugin, manifest);
  } catch (error) {
    expect(error).toBeInstanceOf(PluginInstallError);
    return (error as Error).message;
  }
  throw new Error('expected install to fail');
}

/** 当前已生效的全部注册名，用于断言"失败的插件什么都没留下"。 */
function registered(host: PluginHost): string[] {
  const e = host.extensions;
  return [
    ...e.shapes.types().map((n) => `shapes/${n}`),
    ...e.commands.all().map((c) => `commands/${c.name}`),
    ...e.decorators.all().map((d) => `decorators/${d.name}`),
  ];
}

describe('kernel without plugins', () => {
  it('has no shapes and no commands: everything comes from plugins', () => {
    const host = new PluginHost();
    expect(host.extensions.shapes.types()).toEqual([]);
    expect(host.extensions.commands.all()).toEqual([]);
    const run = new Interpreter(new Editor(new InMemoryFileSystem(), host.extensions), host.extensions);
    expect(run.run('init')).toEqual(["error: unknown command: init (type 'help' for commands)"]);
  });

  it('the two built-in plugins provide the Phase 1 commands and six shape types, in Phase 1 order', () => {
    const host = new PluginHost();
    host.install(new BuiltinShapesPlugin());
    host.install(new BuiltinCommandsPlugin());
    expect(host.extensions.shapes.types()).toEqual(['rect', 'circle', 'ellipse', 'line', 'text', 'g']);
    expect(host.extensions.commands.all().map((c) => c.name)).toEqual([
      'init', 'read', 'save', 'canvas', 'create', 'delete', 'move', 'scale', 'set', 'group',
      'ungroup', 'addto', 'front', 'back', 'tree', 'show', 'undo', 'redo', 'help', 'exit',
    ]);
    expect(host.installedPlugins()).toEqual(['builtin-shapes', 'builtin-commands']);
  });
});

describe('PluginHost.install', () => {
  it('commits all four kinds of registration together, and passes options to the plugin', () => {
    const host = new PluginHost();
    let seen: unknown;
    host.install(
      new ScriptedPlugin('all-four', (ctx) => {
        seen = ctx.options;
        ctx.registerCommand(new EchoCommand('hello'));
        ctx.registerTreeDecorator(new NamedDecorator('star'));
        ctx.registerAttributeHandler(new NoopHandler('h', new AnyShapeScope(), ['title']));
      }),
      { options: { fill: '#f5a623' } },
    );
    host.install(new FakeBoxPlugin());
    expect(seen).toEqual({ fill: '#f5a623' });
    expect(registered(host)).toEqual(['shapes/fbox', 'commands/hello', 'decorators/star', 'decorators/fbox-type-label']);
    expect(host.extensions.attributes.has('h')).toBe(true);
  });

  it('activate throwing: reports the plugin and reason, keeps nothing it staged, keeps earlier plugins', () => {
    const host = new PluginHost();
    host.install(new ScriptedPlugin('good', (ctx) => ctx.registerCommand(new EchoCommand('good'))));
    const message = installError(
      host,
      new ScriptedPlugin('bad', (ctx) => {
        ctx.registerCommand(new EchoCommand('half'));
        ctx.registerTreeDecorator(new NamedDecorator('half'));
        throw new Error('boom');
      }),
    );
    expect(message).toBe('plugin failed to activate: bad (boom)');
    expect(registered(host)).toEqual(['commands/good']);
    // 之后的插件照常安装
    host.install(new ScriptedPlugin('later', (ctx) => ctx.registerCommand(new EchoCommand('half'))));
    expect(registered(host)).toEqual(['commands/good', 'commands/half']);
    expect(host.installedPlugins()).toEqual(['good', 'later']);
  });

  it('duplicate against an installed plugin: whole plugin rejected', () => {
    const host = new PluginHost();
    host.install(new BuiltinCommandsPlugin());
    const before = registered(host);
    const message = installError(
      host,
      new ScriptedPlugin('dup', (ctx) => {
        ctx.registerTreeDecorator(new NamedDecorator('fine'));
        ctx.registerCommand(new EchoCommand('help'));
      }),
    );
    expect(message).toBe('duplicate registration: commands/help');
    expect(registered(host)).toEqual(before);
  });

  it('duplicate inside one plugin is rejected too', () => {
    const host = new PluginHost();
    const message = installError(
      host,
      new ScriptedPlugin('twice', (ctx) => {
        ctx.registerTreeDecorator(new NamedDecorator('x'));
        ctx.registerTreeDecorator(new NamedDecorator('x'));
      }),
    );
    expect(message).toBe('duplicate registration: decorators/x');
    expect(registered(host)).toEqual([]);
  });

  it('a plugin installed twice is a duplicate registration', () => {
    const host = new PluginHost();
    host.install(new FakeBoxPlugin());
    expect(installError(host, new FakeBoxPlugin())).toBe('duplicate registration: shapes/fbox');
  });

  it('registering after activate returned is a contract violation', () => {
    const host = new PluginHost();
    let saved: PluginContext | undefined;
    host.install(new ScriptedPlugin('leaky', (ctx) => (saved = ctx)));
    expect(() => saved?.registerCommand(new EchoCommand('late'))).toThrow('after activate() returned');
    expect(host.extensions.commands.has('late')).toBe(false);
  });
});

describe('manifest (contributes) check', () => {
  const plugin = (): Plugin => new FakeBoxPlugin();

  it('passes when declared names equal registered names (order does not matter)', () => {
    const host = new PluginHost();
    host.install(plugin(), {
      manifest: { decorators: ['fbox-type-label'], shapes: ['fbox'], attributes: ['fbox-attributes'] },
    });
    expect(host.installedPlugins()).toEqual(['fake-box']);
  });

  it('mismatch is reported with both sides and nothing is kept', () => {
    const host = new PluginHost();
    const message = installError(host, plugin(), { manifest: { shapes: ['fbox', 'diamond'], commands: [] } });
    expect(message).toBe(
      'plugin manifest mismatch: fake-box (declared: shapes=[diamond, fbox], ' +
        'registered: shapes=[fbox] decorators=[fbox-type-label] attributes=[fbox-attributes])',
    );
    expect(registered(host)).toEqual([]);
    expect(host.extensions.attributes.has('fbox-attributes')).toBe(false);
  });

  it('an empty manifest against an empty plugin is `none` on both sides', () => {
    const host = new PluginHost();
    host.install(new ScriptedPlugin('empty', () => {}), { manifest: {} });
    const message = installError(host, new ScriptedPlugin('one', (c) => c.registerCommand(new EchoCommand('a'))), {
      manifest: {},
    });
    expect(message).toBe('plugin manifest mismatch: one (declared: none, registered: commands=[a])');
  });
});

describe('attribute handler conflicts are decided at registration', () => {
  it('same attribute + same specificity + same scope key → rejected', () => {
    const host = new PluginHost();
    host.install(new ScriptedPlugin('a', (c) => c.registerAttributeHandler(new NoopHandler('a', new TypeScope('rect'), ['fill', 'x']))));
    const message = installError(
      host,
      new ScriptedPlugin('b', (c) => c.registerAttributeHandler(new NoopHandler('b', new TypeScope('rect'), ['x']))),
    );
    expect(message).toBe("attribute handler conflict: b and a both handle 'x' on type rect");
    expect(host.extensions.attributes.has('b')).toBe(false);
  });

  it('inside one plugin as well', () => {
    const host = new PluginHost();
    const message = installError(
      host,
      new ScriptedPlugin('p', (c) => {
        c.registerAttributeHandler(new NoopHandler('one', new AnyShapeScope(), ['title']));
        c.registerAttributeHandler(new NoopHandler('two', new AnyShapeScope(), ['title']));
      }),
    );
    expect(message).toBe("attribute handler conflict: two and one both handle 'title' on any shape");
  });

  it('different specificity, different type, disjoint category or different attribute → all allowed', () => {
    const host = new PluginHost();
    host.install(
      new ScriptedPlugin('p', (c) => {
        c.registerAttributeHandler(new NoopHandler('any', new AnyShapeScope(), ['fill']));
        c.registerAttributeHandler(new NoopHandler('containers', CategoryScope.containers(), ['fill']));
        c.registerAttributeHandler(new NoopHandler('leaves', CategoryScope.leaves(), ['fill']));
        c.registerAttributeHandler(new NoopHandler('rect', new TypeScope('rect'), ['fill']));
        c.registerAttributeHandler(new NoopHandler('circle', new TypeScope('circle'), ['fill']));
        c.registerAttributeHandler(new NoopHandler('rect-x', new TypeScope('rect'), ['x']));
      }),
    );
    expect(['any', 'containers', 'leaves', 'rect', 'circle', 'rect-x'].every((n) => host.extensions.attributes.has(n))).toBe(true);
  });
});
