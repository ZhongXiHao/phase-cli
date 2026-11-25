import type { Plugin, PluginContext } from '../../../src/core/index.js';
import { DirCommand } from './DirCommand.js';
import type { DirectoryReader } from './DirectoryReader.js';
import { NodeDirectoryReader } from './NodeDirectoryReader.js';

/**
 * 命令插件：注册 `dir`。缺省用真实文件系统适配器与进程当前工作目录；
 * 两个参数只给测试替身用，代码装配与配置装配都以无参方式构造，得到同一实现。
 */
export class DirPlugin implements Plugin {
  readonly name = '@svgframe/plugin-command-dir';

  constructor(
    private readonly reader: DirectoryReader = new NodeDirectoryReader(),
    private readonly workingDirectory: () => string = () => process.cwd(),
  ) {}

  activate(context: PluginContext): void {
    context.registerCommand(new DirCommand(this.reader, this.workingDirectory));
  }
}
