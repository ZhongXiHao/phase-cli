import * as vscode from 'vscode';

/**
 * 为 Explorer 中的 .svg 文件附加 `[]` 标记。
 *
 * 标记只是 VSCode 渲染时叠加的界面信息：不改文件名，也不读写文件内容。
 * VSCode 对 Explorer 中每个可见条目（文件和目录）调用 provideFileDecoration，
 * 返回 undefined 表示不加装饰。
 */
export class SvgBadgeProvider implements vscode.FileDecorationProvider {
  private static readonly BADGE = new vscode.FileDecoration('[]', 'SVG file');

  constructor(private readonly fs: vscode.FileSystem = vscode.workspace.fs) {}

  async provideFileDecoration(uri: vscode.Uri): Promise<vscode.FileDecoration | undefined> {
    if (!uri.path.toLowerCase().endsWith('.svg')) {
      return undefined;
    }
    try {
      // 名字以 .svg 结尾的目录不加标记；FileType 是位标志，指向文件的符号链接 = File | SymbolicLink
      const stat = await this.fs.stat(uri);
      return (stat.type & vscode.FileType.File) !== 0 ? SvgBadgeProvider.BADGE : undefined;
    } catch {
      return undefined; // 已被删除等情况：不加标记
    }
  }
}
