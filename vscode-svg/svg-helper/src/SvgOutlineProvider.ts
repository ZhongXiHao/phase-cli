import * as vscode from 'vscode';
import type { OutlineNode } from './outline/OutlineNode';
import { SvgOutlineParser } from './outline/SvgOutlineParser';

/**
 * 把 SvgOutlineParser 产出的 OutlineNode 树适配成 VSCode 的 DocumentSymbol 树。
 *
 * VSCode 在打开文档、文档内容变化后自动调用 provideDocumentSymbols，
 * 并负责大纲的渲染、点击跳转和跟随光标；这里只负责“文本 → 符号树”。
 */
export class SvgOutlineProvider implements vscode.DocumentSymbolProvider {
  private static readonly CONTAINERS = new Set([
    'g', 'defs', 'symbol', 'a', 'switch', 'clipPath', 'mask', 'pattern', 'marker',
    'linearGradient', 'radialGradient', 'filter',
  ]);

  constructor(private readonly parser: SvgOutlineParser = new SvgOutlineParser()) {}

  provideDocumentSymbols(document: vscode.TextDocument): vscode.DocumentSymbol[] {
    try {
      const result = this.parser.parse(document.getText());
      // 编辑中 XML 不完整：暂时清空大纲，等内容恢复合法后 VSCode 会再次调用
      return result.ok ? result.roots.map((node) => this.toSymbol(document, node)) : [];
    } catch {
      // 兜底：任何意外都不能让扩展崩溃，最坏情况只是大纲为空
      return [];
    }
  }

  private toSymbol(document: vscode.TextDocument, node: OutlineNode): vscode.DocumentSymbol {
    const range = new vscode.Range(document.positionAt(node.span.start), document.positionAt(node.span.end));
    const selection = new vscode.Range(
      document.positionAt(node.nameSpan.start),
      document.positionAt(node.nameSpan.end),
    );
    const symbol = new vscode.DocumentSymbol(node.label, '', SvgOutlineProvider.kindOf(node), range, selection);
    symbol.children = node.children.map((child) => this.toSymbol(document, child));
    return symbol;
  }

  /** 只影响大纲里的小图标 */
  private static kindOf(node: OutlineNode): vscode.SymbolKind {
    if (node.tag === 'svg') {
      return vscode.SymbolKind.File;
    }
    if (SvgOutlineProvider.CONTAINERS.has(node.tag)) {
      return vscode.SymbolKind.Namespace;
    }
    if (node.tag === 'text' || node.tag === 'tspan') {
      return vscode.SymbolKind.String;
    }
    return vscode.SymbolKind.Object;
  }
}
