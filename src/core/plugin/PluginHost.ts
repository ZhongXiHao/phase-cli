import { AttributeHandlerRegistry } from '../model/extension/AttributeHandlerRegistry.js';
import { EXTENSION_CATEGORIES, type Contributes, type ExtensionCategory } from './Contributes.js';
import { Extensions } from './Extensions.js';
import type { Plugin } from './Plugin.js';
import { PluginInstallError } from './PluginInstallError.js';
import { StagedRegistrations } from './StagedRegistrations.js';

export interface InstallOptions {
  /** 传给插件的 options（PluginContext.options）。 */
  readonly options?: Readonly<Record<string, unknown>>;
  /** 插件包声明的 contributes；给出时与实际注册逐类比较。代码装配可省略。 */
  readonly manifest?: Contributes;
}

/**
 * 插件的唯一注册路径：暂存 → 激活 → 校验 → 整体提交。任何一步失败都抛 PluginInstallError，
 * 且该插件的暂存注册全部丢弃（Extensions 中从未出现过它的任何东西），已安装的插件不受影响。
 *
 * 校验顺序：activate 不抛错 → 注册名不与已安装或本插件内其他注册重复 →
 * 属性处理器不与已安装处理器同级重叠 → 清单（若给出）与实际注册一致。
 */
export class PluginHost {
  readonly extensions = new Extensions();
  private readonly installed: string[] = [];

  install(plugin: Plugin, { options = {}, manifest }: InstallOptions = {}): void {
    const staged = new StagedRegistrations(
      options,
      () => this.extensions.shapes.types(),
      (type, id, args) => this.extensions.shapes.create(type, id, args),
    );
    try {
      plugin.activate(staged);
    } catch (error) {
      throw new PluginInstallError(`plugin failed to activate: ${plugin.name} (${PluginHost.reason(error)})`);
    } finally {
      staged.close();
    }

    const registered = staged.names();
    this.rejectDuplicates(registered);
    this.rejectHandlerConflicts(staged);
    if (manifest !== undefined) {
      PluginHost.compareManifest(plugin.name, manifest, registered);
    }
    this.commit(staged);
    this.installed.push(plugin.name);
  }

  /** 已成功安装的插件名，按安装顺序。 */
  installedPlugins(): readonly string[] {
    return [...this.installed];
  }

  private rejectDuplicates(registered: Record<ExtensionCategory, string[]>): void {
    const committed: Record<ExtensionCategory, (name: string) => boolean> = {
      shapes: (name) => this.extensions.shapes.has(name),
      commands: (name) => this.extensions.commands.has(name),
      decorators: (name) => this.extensions.decorators.has(name),
      attributes: (name) => this.extensions.attributes.has(name),
    };
    for (const category of EXTENSION_CATEGORIES) {
      const seen = new Set<string>();
      for (const name of registered[category]) {
        if (seen.has(name) || committed[category](name)) {
          throw new PluginInstallError(`duplicate registration: ${category}/${name}`);
        }
        seen.add(name);
      }
    }
  }

  /** 同一属性、同一特异性、范围重叠：既查已安装的，也查本插件内部的。 */
  private rejectHandlerConflicts(staged: StagedRegistrations): void {
    staged.attributeHandlers.forEach((handler, index) => {
      const conflict =
        this.extensions.attributes.conflictWith(handler) ??
        AttributeHandlerRegistry.conflictAmong(staged.attributeHandlers.slice(0, index), handler);
      if (conflict !== undefined) {
        throw new PluginInstallError(
          `attribute handler conflict: ${handler.name} and ${conflict.handler.name} both handle ` +
            `'${conflict.attribute}' on ${handler.scope.describe()}`,
        );
      }
    });
  }

  private static compareManifest(
    name: string,
    manifest: Contributes,
    registered: Record<ExtensionCategory, string[]>,
  ): void {
    const declared = PluginHost.summary((category) => [...(manifest[category] ?? [])]);
    const actual = PluginHost.summary((category) => registered[category]);
    if (declared !== actual) {
      throw new PluginInstallError(`plugin manifest mismatch: ${name} (declared: ${declared}, registered: ${actual})`);
    }
  }

  /** 按类别排序去重后的集合文本，如 `shapes=[box] attributes=[box-attributes]`；全空为 `none`。 */
  private static summary(namesOf: (category: ExtensionCategory) => string[]): string {
    const parts = EXTENSION_CATEGORIES.map((category) => [category, [...new Set(namesOf(category))].sort()] as const)
      .filter(([, names]) => names.length > 0)
      .map(([category, names]) => `${category}=[${names.join(', ')}]`);
    return parts.length === 0 ? 'none' : parts.join(' ');
  }

  private commit(staged: StagedRegistrations): void {
    staged.shapes.forEach((provider) => this.extensions.shapes.register(provider));
    staged.commands.forEach((command) => this.extensions.commands.register(command));
    staged.decorators.forEach((decorator) => this.extensions.decorators.register(decorator));
    staged.attributeHandlers.forEach((handler) => this.extensions.attributes.register(handler));
    staged.documentListeners.forEach((listener) => this.extensions.documentListeners.add(listener));
  }

  private static reason(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
  }
}
