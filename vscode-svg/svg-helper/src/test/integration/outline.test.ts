// 集成测试：在真实的 VSCode 扩展宿主中运行（`npm test`，由 @vscode/test-cli 启动）
import * as assert from 'assert';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import * as vscode from 'vscode';

const EXTENSION_ID = 'svg-lab.svg-helper';

let tmp: string;

suiteSetup(async () => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'svg-outline-'));
  await vscode.extensions.getExtension(EXTENSION_ID)?.activate();
});

suiteTeardown(() => {
  fs.rmSync(tmp, { recursive: true, force: true });
});

function writeTemp(name: string, content: string): vscode.Uri {
  const file = path.join(tmp, name);
  fs.writeFileSync(file, content);
  return vscode.Uri.file(file);
}

async function outlineOf(uri: vscode.Uri): Promise<vscode.DocumentSymbol[]> {
  const symbols = await vscode.commands.executeCommand<vscode.DocumentSymbol[] | undefined>(
    'vscode.executeDocumentSymbolProvider',
    uri,
  );
  return symbols ?? [];
}

function dump(symbols: readonly vscode.DocumentSymbol[], depth = 0): string[] {
  return symbols.flatMap((s) => [`${'  '.repeat(depth)}${s.name}`, ...dump(s.children, depth + 1)]);
}

suite('SVG 大纲（经 VSCode 调用）', () => {
  const svg = [
    '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="200">',
    '  <g id="flow">',
    '    <rect id="start" x="20" y="20" width="120" height="50"/>',
    '    <text x="40" y="50">开始</text>',
    '  </g>',
    '</svg>',
  ].join('\n');

  test('展示嵌套层级，无 id 元素显示标签名', async () => {
    const uri = writeTemp('outline.svg', svg);
    await vscode.workspace.openTextDocument(uri);
    assert.deepStrictEqual(dump(await outlineOf(uri)), ['svg', '  g#flow', '    rect#start', '    text']);
  });

  test('节点的 selectionRange 定位到源码中的元素（rect#start 在第 3 行）', async () => {
    const uri = writeTemp('locate.svg', svg);
    await vscode.workspace.openTextDocument(uri);
    const rect = (await outlineOf(uri))[0]!.children[0]!.children[0]!;
    assert.strictEqual(rect.name, 'rect#start');
    assert.strictEqual(rect.selectionRange.start.line, 2);
    assert.strictEqual(rect.range.start.line, 2);
  });

  test('编辑内容后大纲更新；XML 不完整时为空，恢复后重新出现', async () => {
    const uri = writeTemp('edit.svg', svg);
    const doc = await vscode.workspace.openTextDocument(uri);

    const rename = new vscode.WorkspaceEdit();
    rename.replace(uri, doc.lineAt(2).range, '    <circle id="begin" cx="1" cy="1" r="1"/>');
    assert.ok(await vscode.workspace.applyEdit(rename));
    assert.deepStrictEqual(dump(await outlineOf(uri)), ['svg', '  g#flow', '    circle#begin', '    text']);

    const breakIt = new vscode.WorkspaceEdit();
    breakIt.replace(uri, doc.lineAt(4).range, '  <g'); // 把 </g> 改坏
    assert.ok(await vscode.workspace.applyEdit(breakIt));
    assert.deepStrictEqual(await outlineOf(uri), []);

    const fix = new vscode.WorkspaceEdit();
    fix.replace(uri, doc.lineAt(4).range, '  </g>');
    assert.ok(await vscode.workspace.applyEdit(fix));
    assert.deepStrictEqual(dump(await outlineOf(uri)), ['svg', '  g#flow', '    circle#begin', '    text']);
  });
});
