import type { Readable, Writable } from 'node:stream';
import { BuiltinCommandsPlugin } from '../../src/builtin/commands/BuiltinCommandsPlugin.js';
import { BuiltinShapesPlugin } from '../../src/builtin/shapes/BuiltinShapesPlugin.js';
import { Editor } from '../../src/core/app/Editor.js';
import { Interpreter } from '../../src/core/cli/Interpreter.js';
import { Repl } from '../../src/core/cli/Repl.js';
import type { ReplOptions } from '../../src/core/cli/ReplOptions.js';
import type { FileSystem } from '../../src/core/io/FileSystem.js';
import type { ShapeRegistry } from '../../src/core/model/extension/ShapeRegistry.js';
import type { Extensions } from '../../src/core/plugin/Extensions.js';
import type { Plugin } from '../../src/core/plugin/Plugin.js';
import { PluginHost } from '../../src/core/plugin/PluginHost.js';

/**
 * 测试用的装配：只装内置插件，等价于 Phase 1。每次调用都是一套全新的注册表。
 * 需要可选插件的测试直接用 PluginHost / Application 自己装配。
 */
export class TestKernel {
  static extensions(): Extensions {
    const host = new PluginHost();
    host.install(new BuiltinShapesPlugin());
    host.install(new BuiltinCommandsPlugin());
    return host.extensions;
  }

  static shapes(): ShapeRegistry {
    return TestKernel.extensions().shapes;
  }

  static editor(fileSystem: FileSystem): Editor {
    return new Editor(fileSystem, TestKernel.extensions());
  }

  static interpreter(editor: Editor, onExit?: () => void): Interpreter {
    return new Interpreter(editor, TestKernel.extensions(), onExit);
  }

  static repl(editor: Editor, input: Readable, output: Writable, options?: ReplOptions): Repl {
    return new Repl(editor, TestKernel.extensions(), input, output, options);
  }

  /** 内置插件 + 给定插件装在同一个 PluginHost 上，返回共享这套注册表的 Editor 与 Interpreter。 */
  static session(fileSystem: FileSystem, ...plugins: Plugin[]): { host: PluginHost; editor: Editor; run: (line: string) => string[] } {
    const host = new PluginHost();
    host.install(new BuiltinShapesPlugin());
    host.install(new BuiltinCommandsPlugin());
    plugins.forEach((plugin) => host.install(plugin));
    const editor = new Editor(fileSystem, host.extensions);
    const interpreter = new Interpreter(editor, host.extensions);
    return { host, editor, run: (line) => interpreter.run(line) };
  }
}
