import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { EXTENSION_CATEGORIES, type Contributes } from '../core/plugin/Contributes.js';
import type { Plugin } from '../core/plugin/Plugin.js';
import { PluginInstallError } from '../core/plugin/PluginInstallError.js';
import type { InstallOptions } from '../core/plugin/PluginHost.js';
import { InvalidPluginConfigError, PluginConfig, type PluginConfigEntry } from './PluginConfig.js';

/** 加载器把插件交给谁：Application / PluginHost 的 install（与代码装配同一条注册与校验路径）。 */
export interface PluginInstaller {
  install(plugin: Plugin, options?: InstallOptions): void;
}

/** 单个插件加载失败；message 即 `error:` 之后的文本。 */
class PluginLoadError extends Error {}

/**
 * 配置装配（方式 B）：读 `plugins.config.json`，按数组顺序逐项
 * 解析模块 → 动态导入 → 取默认导出 → 读包的 `contributes` → `install(plugin, { options, manifest })`。
 *
 * 加载器只认字符串形式的模块名，不认识任何具体插件。每项失败都只打印一行 `error: …` 并继续下一项：
 *   找不到模块          plugin not found: <module>
 *   模块求值或其依赖失败  plugin failed to load: <module> (<reason>)
 *   没有默认导出         plugin has no default export: <module>
 *   清单不一致 / 激活失败 / 重复注册 / 处理器冲突   由 PluginHost.install 报出，并已撤销该插件的全部暂存注册
 * 配置文件不存在视为没有可选插件；语法或结构不合法时打印 `error: invalid plugin config`，一个插件也不加载。
 */
export class PluginLoader {
  constructor(private readonly installer: PluginInstaller) {}

  /** 返回要打印的行（都以 `error: ` 开头）；成功时为空。 */
  async loadConfig(configPath: string): Promise<string[]> {
    if (!existsSync(configPath)) {
      return [];
    }
    let entries: PluginConfigEntry[];
    try {
      entries = PluginConfig.parse(readFileSync(configPath, 'utf8'));
    } catch (error) {
      if (error instanceof InvalidPluginConfigError) {
        return [`error: ${error.message}`];
      }
      throw error;
    }

    const messages: string[] = [];
    for (const entry of entries.filter((e) => e.enabled)) {
      try {
        await this.load(entry, resolve(configPath));
      } catch (error) {
        if (!(error instanceof PluginLoadError || error instanceof PluginInstallError)) {
          throw error;
        }
        messages.push(`error: ${error.message}`);
      }
    }
    return messages;
  }

  private async load({ module, options }: PluginConfigEntry, configPath: string): Promise<void> {
    const file = PluginLoader.resolveModule(module, configPath);
    let exports: Record<string, unknown>;
    try {
      exports = (await import(pathToFileURL(file).href)) as Record<string, unknown>;
    } catch (error) {
      throw new PluginLoadError(`plugin failed to load: ${module} (${PluginLoader.reason(error)})`);
    }
    const plugin = PluginLoader.instantiate(module, exports['default']);
    const manifest = PluginLoader.readManifest(module, file);
    this.installer.install(plugin, { options, manifest });
  }

  /** 相对路径与包名都交给 Node 的解析规则，以配置文件为起点（与当前工作目录无关）。 */
  private static resolveModule(module: string, configPath: string): string {
    try {
      return createRequire(configPath).resolve(module);
    } catch {
      throw new PluginLoadError(`plugin not found: ${module}`);
    }
  }

  /** 默认导出可以是插件类（以无参构造实例化）或插件对象。 */
  private static instantiate(module: string, exported: unknown): Plugin {
    if (exported === undefined) {
      throw new PluginLoadError(`plugin has no default export: ${module}`);
    }
    let candidate: unknown = exported;
    if (typeof exported === 'function') {
      try {
        candidate = new (exported as new () => unknown)();
      } catch (error) {
        throw new PluginLoadError(`plugin failed to load: ${module} (${PluginLoader.reason(error)})`);
      }
    }
    const plugin = candidate as Partial<Plugin> | null;
    if (typeof plugin !== 'object' || plugin === null || typeof plugin.name !== 'string' || typeof plugin.activate !== 'function') {
      throw new PluginLoadError(`plugin failed to load: ${module} (default export is not a plugin)`);
    }
    return plugin as Plugin;
  }

  /** 插件包的清单：模块文件向上最近的 package.json 中的 `contributes`（缺省为空）。 */
  private static readManifest(module: string, file: string): Contributes {
    const packageJson = PluginLoader.nearestPackageJson(dirname(file));
    if (packageJson === undefined) {
      return {};
    }
    let contributes: unknown;
    try {
      contributes = (JSON.parse(readFileSync(packageJson, 'utf8')) as { contributes?: unknown }).contributes ?? {};
    } catch (error) {
      throw new PluginLoadError(`plugin failed to load: ${module} (${PluginLoader.reason(error)})`);
    }
    const valid =
      typeof contributes === 'object' &&
      contributes !== null &&
      !Array.isArray(contributes) &&
      Object.entries(contributes).every(
        ([key, names]) =>
          (EXTENSION_CATEGORIES as readonly string[]).includes(key) &&
          Array.isArray(names) &&
          names.every((name) => typeof name === 'string'),
      );
    if (!valid) {
      throw new PluginLoadError(`plugin failed to load: ${module} (invalid "contributes" in ${packageJson})`);
    }
    return contributes as Contributes;
  }

  private static nearestPackageJson(directory: string): string | undefined {
    for (let current = directory; ; current = dirname(current)) {
      const candidate = join(current, 'package.json');
      if (existsSync(candidate)) {
        return candidate;
      }
      if (dirname(current) === current) {
        return undefined;
      }
    }
  }

  private static reason(error: unknown): string {
    const message = error instanceof Error ? error.message : String(error);
    return message.split('\n')[0] ?? message;
  }
}
