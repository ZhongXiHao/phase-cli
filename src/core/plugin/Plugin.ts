import type { PluginContext } from './PluginContext.js';

/**
 * 一个插件：在 `activate` 中通过 PluginContext 注册自己提供的扩展。
 * 两种装配方式（组合根直接 install / 配置文件加载）都把插件对象交给 PluginHost.install，
 * 走同一条注册、校验与回滚路径。
 */
export interface Plugin {
  /** 插件名；按包加载时应与 package.json 的 name 一致。用于错误信息。 */
  readonly name: string;
  /** 只注册，不做别的事；抛错即视为激活失败，已暂存的注册全部撤销。 */
  activate(context: PluginContext): void;
}
