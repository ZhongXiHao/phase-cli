/**
 * 插件安装失败。message 即 `error:` 之后的文本，例如
 * `plugin failed to activate: shape-box (boom)`、`duplicate registration: shapes/box`。
 * 抛出时该插件的全部暂存注册已经撤销，已成功安装的插件不受影响。
 */
export class PluginInstallError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PluginInstallError';
  }
}
