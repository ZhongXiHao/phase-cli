import * as vscode from 'vscode';
import { SvgBadgeProvider } from './SvgBadgeProvider';

/**
 * 扩展入口。VSCode 按 package.json 的 activationEvents（onStartupFinished）调用 activate；
 * 插件在这里把 provider 注册给 VSCode，之后何时调用它们完全由 VSCode 决定。
 * 注册返回的 Disposable 放进 subscriptions，扩展停用时由 VSCode 统一注销。
 */
export function activate(context: vscode.ExtensionContext): void {
  context.subscriptions.push(vscode.window.registerFileDecorationProvider(new SvgBadgeProvider()));
}

export function deactivate(): void {}
