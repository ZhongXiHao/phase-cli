import * as vscode from 'vscode';
import { SvgBadgeProvider } from './SvgBadgeProvider';
import { SvgOutlineProvider } from './SvgOutlineProvider';

/**
 * 扩展入口。VSCode 按 package.json 的 activationEvents（onStartupFinished）调用 activate；
 * 插件在这里把两个 provider 注册给 VSCode，之后何时调用它们完全由 VSCode 决定。
 * 注册返回的 Disposable 放进 subscriptions，扩展停用时由 VSCode 统一注销。
 */
export function activate(context: vscode.ExtensionContext): void {
  context.subscriptions.push(
    vscode.window.registerFileDecorationProvider(new SvgBadgeProvider()),
    vscode.languages.registerDocumentSymbolProvider(
      { pattern: '**/*.svg' }, // 按文件名匹配，不依赖 .svg 被识别成 xml 还是 svg 语言
      new SvgOutlineProvider(),
      { label: 'SVG' },
    ),
  );
}

export function deactivate(): void {}
