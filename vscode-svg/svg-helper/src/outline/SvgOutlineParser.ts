import { OutlineNode, type TextSpan } from './OutlineNode';

/** 解析结果：成功时给出根元素列表；XML 不完整/不合法时给出原因与出错位置，而不是抛异常。 */
export type OutlineResult =
  | { readonly ok: true; readonly roots: readonly OutlineNode[] }
  | { readonly ok: false; readonly reason: string; readonly offset: number };

/**
 * 把 SVG（XML）源码扫描成带位置信息的元素树，供大纲使用。
 *
 * 只做大纲所需的最小 XML 语法识别：元素的嵌套、id 属性和源码位置；
 * 跳过注释、处理指令、CDATA、DOCTYPE 和文本内容，不校验 SVG 规范。
 * 编辑过程中常见的半截内容（标签未闭合、引号未闭合、结束标签不匹配……）
 * 一律返回 `{ ok: false }`，由调用方决定如何处理（大纲暂时清空）。
 */
export class SvgOutlineParser {
  parse(text: string): OutlineResult {
    try {
      return { ok: true, roots: new Scanner(text).run() };
    } catch (error) {
      if (error instanceof MalformedXmlError) {
        return { ok: false, reason: error.message, offset: error.offset };
      }
      throw error;
    }
  }
}

class MalformedXmlError extends Error {
  constructor(message: string, readonly offset: number) {
    super(message);
    this.name = 'MalformedXmlError';
  }
}

/** 尚未遇到结束标签的元素 */
interface OpenElement {
  readonly tag: string;
  readonly id: string | undefined;
  readonly start: number;
  readonly nameSpan: TextSpan;
  readonly children: OutlineNode[];
}

/** 一次扫描的状态；每次 parse 新建一个，因此 SvgOutlineParser 本身无状态、可复用。 */
class Scanner {
  private static readonly NAME = /[A-Za-z_:][\w.:-]*/y;

  private pos = 0;
  private readonly stack: OpenElement[] = [];
  private readonly roots: OutlineNode[] = [];

  constructor(private readonly text: string) {}

  run(): OutlineNode[] {
    while (this.pos < this.text.length) {
      const lt = this.text.indexOf('<', this.pos);
      if (lt < 0) {
        break; // 余下都是文本
      }
      this.pos = lt;
      if (this.startsWith('<!--')) {
        this.skipPast('-->', 'comment is not closed');
      } else if (this.startsWith('<![CDATA[')) {
        this.skipPast(']]>', 'CDATA section is not closed');
      } else if (this.startsWith('<?')) {
        this.skipPast('?>', 'processing instruction is not closed');
      } else if (this.startsWith('<!')) {
        this.skipDeclaration();
      } else if (this.startsWith('</')) {
        this.readEndTag();
      } else {
        this.readStartTag();
      }
    }

    const unclosed = this.stack[this.stack.length - 1];
    if (unclosed !== undefined) {
      throw new MalformedXmlError(`<${unclosed.tag}> is not closed`, unclosed.start);
    }
    if (this.roots.length === 0) {
      throw new MalformedXmlError('no root element', this.text.length);
    }
    return this.roots;
  }

  private readStartTag(): void {
    const start = this.pos;
    this.pos++; // '<'
    const tag = this.readName();
    if (tag === undefined) {
      throw new MalformedXmlError("'<' is not followed by an element name", start);
    }
    const nameSpan: TextSpan = { start: start + 1, end: this.pos };
    let id: string | undefined;

    for (;;) {
      this.skipWhitespace();
      if (this.pos >= this.text.length) {
        throw new MalformedXmlError(`start tag <${tag}> is not closed`, start);
      }
      if (this.startsWith('/>')) {
        this.pos += 2;
        this.attach(new OutlineNode(tag, id, { start, end: this.pos }, nameSpan, []));
        return;
      }
      if (this.text[this.pos] === '>') {
        this.pos++;
        this.stack.push({ tag, id, start, nameSpan, children: [] });
        return;
      }
      const [name, value] = this.readAttribute(tag);
      if (name === 'id' && value !== '') {
        id = value;
      }
    }
  }

  private readAttribute(tag: string): [string, string] {
    const at = this.pos;
    const name = this.readName();
    if (name === undefined) {
      throw new MalformedXmlError(`unexpected '${this.text[at]}' in <${tag}>`, at);
    }
    this.skipWhitespace();
    if (this.text[this.pos] !== '=') {
      throw new MalformedXmlError(`attribute '${name}' in <${tag}> has no value`, at);
    }
    this.pos++;
    this.skipWhitespace();
    const quote = this.text[this.pos];
    if (quote !== '"' && quote !== "'") {
      throw new MalformedXmlError(`value of attribute '${name}' is not quoted`, this.pos);
    }
    const close = this.text.indexOf(quote, this.pos + 1);
    const value = close < 0 ? undefined : this.text.slice(this.pos + 1, close);
    // XML 属性值里不允许出现 '<'；出现说明引号没闭合，后面的配对引号属于别的标签
    if (value === undefined || value.includes('<')) {
      throw new MalformedXmlError(`value of attribute '${name}' is not closed`, this.pos);
    }
    this.pos = close + 1;
    return [name, value];
  }

  private readEndTag(): void {
    const start = this.pos;
    this.pos += 2; // '</'
    const tag = this.readName();
    this.skipWhitespace();
    if (tag === undefined || this.text[this.pos] !== '>') {
      throw new MalformedXmlError('end tag is not well-formed', start);
    }
    this.pos++;
    const open = this.stack.pop();
    if (open === undefined) {
      throw new MalformedXmlError(`unexpected end tag </${tag}>`, start);
    }
    if (open.tag !== tag) {
      throw new MalformedXmlError(`</${tag}> does not match <${open.tag}>`, start);
    }
    this.attach(
      new OutlineNode(open.tag, open.id, { start: open.start, end: this.pos }, open.nameSpan, open.children),
    );
  }

  /** 已完成的元素挂到父元素下；没有父元素时就是根元素（XML 只允许一个）。 */
  private attach(node: OutlineNode): void {
    const parent = this.stack[this.stack.length - 1];
    if (parent !== undefined) {
      parent.children.push(node);
    } else if (this.roots.length > 0) {
      throw new MalformedXmlError('more than one root element', node.span.start);
    } else {
      this.roots.push(node);
    }
  }

  /** `<!DOCTYPE ...>`，可能带 `[...]` 内部子集，其中的 `>` 不算结束。 */
  private skipDeclaration(): void {
    const start = this.pos;
    let depth = 0;
    for (let i = this.pos + 2; i < this.text.length; i++) {
      const ch = this.text[i];
      if (ch === '[') {
        depth++;
      } else if (ch === ']') {
        depth--;
      } else if (ch === '>' && depth <= 0) {
        this.pos = i + 1;
        return;
      }
    }
    throw new MalformedXmlError('declaration is not closed', start);
  }

  private skipPast(terminator: string, reason: string): void {
    const end = this.text.indexOf(terminator, this.pos);
    if (end < 0) {
      throw new MalformedXmlError(reason, this.pos);
    }
    this.pos = end + terminator.length;
  }

  private readName(): string | undefined {
    Scanner.NAME.lastIndex = this.pos;
    const match = Scanner.NAME.exec(this.text);
    if (match === null) {
      return undefined;
    }
    this.pos += match[0].length;
    return match[0];
  }

  private skipWhitespace(): void {
    while (this.pos < this.text.length && /\s/.test(this.text[this.pos]!)) {
      this.pos++;
    }
  }

  private startsWith(s: string): boolean {
    return this.text.startsWith(s, this.pos);
  }
}
