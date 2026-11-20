import type { Readable, Writable } from 'node:stream';
import { BuiltinCommandsPlugin } from '../builtin/commands/BuiltinCommandsPlugin.js';
import { BuiltinShapesPlugin } from '../builtin/shapes/BuiltinShapesPlugin.js';
import { Editor } from '../core/app/Editor.js';
import { Repl } from '../core/cli/Repl.js';
import type { ReplOptions } from '../core/cli/ReplOptions.js';
import type { FileSystem } from '../core/io/FileSystem.js';
import type { Plugin } from '../core/plugin/Plugin.js';
import { PluginHost, type InstallOptions } from '../core/plugin/PluginHost.js';

/**
 * 装配处：一个 PluginHost，先装内置插件（Phase 1 的 20 条命令与 6 种图形），
 * 再由组合根（代码装配）或配置加载器（配置装配）追加可选插件，最后建出 Editor 与 Repl。
 * 不装任何可选插件时，行为与 Phase 1 完全相同。
 */
export class Application {
  readonly host = new PluginHost();

  constructor(private readonly fileSystem: FileSystem) {
    this.host.install(new BuiltinShapesPlugin());
    this.host.install(new BuiltinCommandsPlugin());
  }

  /** 安装一个可选插件；失败抛 PluginInstallError，且不留下该插件的任何注册。 */
  install(plugin: Plugin, options?: InstallOptions): void {
    this.host.install(plugin, options);
  }

  createEditor(): Editor {
    return new Editor(this.fileSystem, this.host.extensions);
  }

  createRepl(input: Readable, output: Writable, options: ReplOptions): Repl {
    return new Repl(this.createEditor(), this.host.extensions, input, output, options);
  }
}
