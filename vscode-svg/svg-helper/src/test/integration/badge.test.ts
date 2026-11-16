// 集成测试：在真实的 VSCode 扩展宿主中运行（`npm test`，由 @vscode/test-cli 启动）
import * as assert from 'assert';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import * as vscode from 'vscode';
import { SvgBadgeProvider } from '../../SvgBadgeProvider';

suite('SVG 文件标记', () => {
  const provider = new SvgBadgeProvider();
  let tmp: string;

  suiteSetup(() => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'svg-badge-'));
  });

  suiteTeardown(() => {
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  function writeTemp(name: string, content: string): vscode.Uri {
    const file = path.join(tmp, name);
    fs.writeFileSync(file, content);
    return vscode.Uri.file(file);
  }

  test('.svg 文件（不区分大小写）显示 []', async () => {
    for (const name of ['a.svg', 'B.SVG']) {
      const decoration = await provider.provideFileDecoration(writeTemp(name, '<svg/>'));
      assert.strictEqual(decoration?.badge, '[]', name);
    }
  });

  test('非 SVG 文件、名字以 .svg 结尾的目录、不存在的路径不加标记', async () => {
    const dir = path.join(tmp, 'icons.svg');
    fs.mkdirSync(dir, { recursive: true });
    assert.strictEqual(await provider.provideFileDecoration(writeTemp('notes.txt', 'x')), undefined);
    assert.strictEqual(await provider.provideFileDecoration(writeTemp('svg', 'x')), undefined);
    assert.strictEqual(await provider.provideFileDecoration(vscode.Uri.file(dir)), undefined);
    assert.strictEqual(await provider.provideFileDecoration(vscode.Uri.file(path.join(tmp, 'gone.svg'))), undefined);
  });

  test('标记不修改文件名和文件内容', async () => {
    const uri = writeTemp('keep.svg', '<svg id="k"/>');
    await provider.provideFileDecoration(uri);
    assert.strictEqual(fs.readFileSync(uri.fsPath, 'utf8'), '<svg id="k"/>');
    assert.ok(fs.existsSync(path.join(tmp, 'keep.svg')));
  });
});
