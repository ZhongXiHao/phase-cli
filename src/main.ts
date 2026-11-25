import { Readable } from 'node:stream';
import DirPlugin from '../plugins/command-dir/src/index.js';
import StatsPlugin from '../plugins/command-stats/src/index.js';
import { NodeFileSystem } from './core/io/NodeFileSystem.js';
import type { Plugin } from './core/plugin/Plugin.js';
import { PluginInstallError } from './core/plugin/PluginInstallError.js';
import { Application } from './host/Application.js';

/**
 * 组合根（方式 A：改代码）。可选插件在 CODE_PLUGINS 中按顺序列出，新增插件只改这一处。
 *
 *   npm run cli                          交互式
 *   npm run cli -- script.txt            回放脚本文件（每行一条命令，# 开头为注释）
 *   <命令> | npm run cli                 管道输入
 *   npm run cli -- --builtin-only …      只装内置插件（与 Phase 1 对照）
 */
const CODE_PLUGINS: ReadonlyArray<{ plugin: Plugin; options?: Record<string, unknown> }> = [
  { plugin: new StatsPlugin() },
  { plugin: new DirPlugin() },
];

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const builtinOnly = args.includes('--builtin-only');
  const scriptPath = args.find((arg) => !arg.startsWith('--'));

  const fileSystem = new NodeFileSystem();
  const app = new Application(fileSystem);
  if (!builtinOnly) {
    for (const { plugin, options } of CODE_PLUGINS) {
      try {
        app.install(plugin, { options });
      } catch (error) {
        if (!(error instanceof PluginInstallError)) {
          throw error;
        }
        console.log(`error: ${error.message}`);
      }
    }
  }

  // 脚本文件经由与 `read` 相同的文件系统读入：读不到时得到统一的 `cannot read file`，而不是流错误的堆栈
  const input = scriptPath === undefined ? process.stdin : Readable.from([fileSystem.readText(scriptPath)]);
  const interactive = scriptPath === undefined && process.stdin.isTTY === true;
  await app.createRepl(input, process.stdout, { echoInput: !interactive, interactive }).run();
}

main().catch((error: unknown) => {
  console.error(`error: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
