/** 插件 package.json 中的 `contributes`：四类扩展的注册名列表，缺省为空。 */
export interface Contributes {
  readonly shapes?: readonly string[];
  readonly commands?: readonly string[];
  readonly decorators?: readonly string[];
  readonly attributes?: readonly string[];
}

/** 扩展类别名，与 `contributes` 的键、`duplicate registration: <category>/<name>` 中的 category 一致。 */
export type ExtensionCategory = 'shapes' | 'commands' | 'decorators' | 'attributes';

export const EXTENSION_CATEGORIES: readonly ExtensionCategory[] = ['shapes', 'commands', 'decorators', 'attributes'];
