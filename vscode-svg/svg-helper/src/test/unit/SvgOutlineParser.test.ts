// 纯解析器测试：不依赖 vscode，可用 `npm run test:unit` 直接在 Node 中运行
import * as assert from 'assert';
import type { OutlineNode } from '../../outline/OutlineNode';
import { SvgOutlineParser, type OutlineResult } from '../../outline/SvgOutlineParser';

const parser = new SvgOutlineParser();

function rootsOf(text: string): readonly OutlineNode[] {
  const result = parser.parse(text);
  assert.ok(result.ok, `expected ok, got: ${result.ok ? '' : result.reason}`);
  return result.roots;
}

/** 把树压成缩进文本，便于整体比较层级 */
function dump(nodes: readonly OutlineNode[], depth = 0): string[] {
  return nodes.flatMap((n) => [`${'  '.repeat(depth)}${n.label}`, ...dump(n.children, depth + 1)]);
}

function assertMalformed(text: string): Extract<OutlineResult, { ok: false }> {
  const result = parser.parse(text);
  assert.strictEqual(result.ok, false, `expected malformed: ${JSON.stringify(text)}`);
  return result as Extract<OutlineResult, { ok: false }>;
}

suite('SvgOutlineParser: 层级', () => {
  test('嵌套分组：根、容器、叶子按源码顺序嵌套', () => {
    const svg = [
      '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="200">',
      '  <g id="flow">',
      '    <rect id="start" x="20" y="20" width="120" height="50"/>',
      '    <g id="arrows">',
      '      <line id="arrow1" x1="0" y1="0" x2="1" y2="1"/>',
      '    </g>',
      '  </g>',
      '  <circle id="dot" cx="1" cy="1" r="1"></circle>',
      '</svg>',
    ].join('\n');
    assert.deepStrictEqual(dump(rootsOf(svg)), [
      'svg',
      '  g#flow',
      '    rect#start',
      '    g#arrows',
      '      line#arrow1',
      '  circle#dot',
    ]);
  });

  test('无 id 元素只显示标签名；id="" 视为无 id', () => {
    const roots = rootsOf('<svg><text x="1">hi</text><rect id=""/><g id=\'single\'/></svg>');
    assert.deepStrictEqual(dump(roots), ['svg', '  text', '  rect', '  g#single']);
    assert.strictEqual(roots[0]!.children[0]!.id, undefined);
  });

  test('跳过 XML 声明、注释、DOCTYPE、CDATA 与文本中的 >', () => {
    const svg = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "x.dtd" [ <!ENTITY a "b"> ]>',
      '<!-- <rect id="commented"/> -->',
      '<svg>',
      '  <style><![CDATA[ rect > circle { fill: red } ]]></style>',
      '  <text>a > b</text>',
      '</svg>',
    ].join('\n');
    assert.deepStrictEqual(dump(rootsOf(svg)), ['svg', '  style', '  text']);
  });

  test('带命名空间前缀的标签与属性原样保留', () => {
    const roots = rootsOf('<svg xmlns:xlink="x"><use xlink:href="#a" id="u"/></svg>');
    assert.deepStrictEqual(dump(roots), ['svg', '  use#u']);
  });
});

suite('SvgOutlineParser: 源码位置', () => {
  test('span 覆盖整个元素，nameSpan 指向开始标签中的标签名', () => {
    const svg = '<svg>\n  <rect id="start"/>\n  <g id="x"><text/></g>\n</svg>';
    const [root] = rootsOf(svg);
    const [rect, group] = root!.children;
    assert.strictEqual(svg.slice(rect!.span.start, rect!.span.end), '<rect id="start"/>');
    assert.strictEqual(svg.slice(rect!.nameSpan.start, rect!.nameSpan.end), 'rect');
    assert.strictEqual(svg.slice(group!.span.start, group!.span.end), '<g id="x"><text/></g>');
    assert.strictEqual(svg.slice(root!.span.start, root!.span.end), svg);
  });

  test('多字节字符不影响偏移（按 UTF-16 计）', () => {
    const svg = '<svg><text>开始😀</text><rect id="r"/></svg>';
    const rect = rootsOf(svg)[0]!.children[1]!;
    assert.strictEqual(svg.slice(rect.span.start, rect.span.end), '<rect id="r"/>');
  });
});

suite('SvgOutlineParser: 编辑更新', () => {
  test('同一文档编辑前后分别解析，结果反映最新内容', () => {
    const before = '<svg>\n  <rect id="a"/>\n</svg>';
    const after = '<svg>\n  <g id="wrap">\n    <rect id="b"/>\n  </g>\n  <text/>\n</svg>';
    assert.deepStrictEqual(dump(rootsOf(before)), ['svg', '  rect#a']);
    assert.deepStrictEqual(dump(rootsOf(after)), ['svg', '  g#wrap', '    rect#b', '  text']);
    // 解析器无状态：再次解析旧文本结果不受影响
    assert.deepStrictEqual(dump(rootsOf(before)), ['svg', '  rect#a']);
  });

  test('从不完整恢复到完整后，大纲重新出现', () => {
    assertMalformed('<svg>\n  <rect id="a"\n</svg>');
    assert.deepStrictEqual(dump(rootsOf('<svg>\n  <rect id="a"/>\n</svg>')), ['svg', '  rect#a']);
  });
});

suite('SvgOutlineParser: 不完整/不合法 XML 不抛异常', () => {
  const cases: Record<string, string> = {
    空文本: '',
    只有空白和注释: '  <!-- nothing -->  ',
    根元素未闭合: '<svg><rect/>',
    子元素未闭合: '<svg><g id="a"><rect/></svg>',
    开始标签写了一半: '<svg><rect id="a" x="1"',
    属性只有名字: '<svg><rect id/></svg>',
    属性值缺引号: '<svg><rect id=a/></svg>',
    属性值引号未闭合: '<svg>\n  <rect id="a/>\n  <circle id="c"/>\n</svg>',
    结束标签不匹配: '<svg><g></rect></svg>',
    多余的结束标签: '<svg></svg></g>',
    孤立的小于号: '<svg> < </svg>',
    刚输入一个小于号: '<svg><</svg>',
    注释未闭合: '<svg><!-- </svg>',
    CDATA未闭合: '<svg><![CDATA[ </svg>',
    多个根元素: '<svg/><svg/>',
    结束标签写了一半: '<svg></sv',
  };
  for (const [name, text] of Object.entries(cases)) {
    test(name, () => {
      const result = assertMalformed(text);
      assert.ok(result.reason.length > 0);
      assert.ok(result.offset >= 0 && result.offset <= text.length);
    });
  }

  test('逐字符截断一个合法文档，每个前缀都不抛异常', () => {
    const svg = '<?xml version="1.0"?>\n<svg width="10">\n  <!-- c -->\n  <g id="a"><rect id="r"/><text>t</text></g>\n</svg>\n';
    for (let i = 0; i <= svg.length; i++) {
      assert.doesNotThrow(() => parser.parse(svg.slice(0, i)), `prefix length ${i}`);
    }
    assert.ok(parser.parse(svg).ok);
  });
});
