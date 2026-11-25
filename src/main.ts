import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import DirPlugin from '../plugins/command-dir/src/index.js';
import StatsPlugin from '../plugins/command-stats/src/index.js';
import BoxPlugin from '../plugins/shape-box/src/index.js';
import TreeStarPlugin from '../plugins/tree-star/src/index.js';
import { NodeFileSystem } from './core/io/NodeFileSystem.js';
import type { Plugin } from './core/plugin/Plugin.js';
import { PluginInstallError } from './core/plugin/PluginInstallError.js';
import { Application } from './host/Application.js';
import { PluginLoader } from './host/PluginLoader.js';

/**
 * 组合根。可选插件有两种装法，经过同一条 PluginHost.install 路径：
 *   方式 A（--assembly=code）：本文件的 CODE_PLUGINS，新增插件只改这一处；
 *   方式 B（--assembly=config，缺省）：仓库根的 plugins.config.json，新增插件只改配置。
 *
 *   npm run cli                          交互式
 *   npm run cli -- script.txt            回放脚本文件（每行一条命令，# 开头为注释）
 *   <命令> | npm run cli                 管道输入
 *   npm run cli -- --assembly=code …     代码装配
 *   npm run cli -- --config=<path> …     换一份配置文件（方式 B）
 *   npm run cli -- --builtin-only …      只装内置插件（与 Phase 1 对照）
 */
const CODE_PLUGINS: ReadonlyArray<{ plugin: Plugin; options?: Record<string, unknown> }> = [
  { plugin: new StatsPlugin() },
  { plugin: new DirPlugin() },
  { plugin: new BoxPlugin() },
  { plugin: new TreeStarPlugin() },
];

const DEFAULT_CONFIG = fileURLToPath(new URL('../plugins.config.json', import.meta.url));

function installCodePlugins(app: Application): string[] {
  const messages: string[] = [];
  for (const { plugin, options } of CODE_PLUGINS) {
    try {
      app.install(plugin, { options });
    } catch (error) {
      if (!(error instanceof PluginInstallError)) {
        throw error;
      }
      messages.push(`error: ${error.message}`);
    }
  }
  return messages;
}

function flag(args: readonly string[], name: string): string | undefined {
  const prefix = `--${name}=`;
  return args.find((arg) => arg.startsWith(prefix))?.slice(prefix.length);
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const scriptPath = args.find((arg) => !arg.startsWith('--'));
  const assembly = args.includes('--builtin-only') ? 'none' : (flag(args, 'assembly') ?? 'config');
  if (!['none', 'code', 'config'].includes(assembly)) {
    throw new Error(`unknown assembly: ${assembly} (use code or config)`);
  }

  const fileSystem = new NodeFileSystem();
  const app = new Application(fileSystem);
  const messages =
    assembly === 'code'
      ? installCodePlugins(app)
      : assembly === 'config'
        ? await new PluginLoader(app).loadConfig(flag(args, 'config') ?? DEFAULT_CONFIG)
        : [];
  messages.forEach((line) => console.log(line));

  // 脚本文件经由与 `read` 相同的文件系统读入：读不到时得到统一的 `cannot read file`，而不是流错误的堆栈
  const input = scriptPath === undefined ? process.stdin : Readable.from([fileSystem.readText(scriptPath)]);
  const interactive = scriptPath === undefined && process.stdin.isTTY === true;
  await app.createRepl(input, process.stdout, { echoInput: !interactive, interactive }).run();
}

main().catch((error: unknown) => {
  console.error(`error: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
