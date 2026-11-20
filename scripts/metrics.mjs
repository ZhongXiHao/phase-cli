#!/usr/bin/env node
/**
 * 从 git 历史生成 docs/metrics/：文件清单与职责、行数（内核 / 装配处 / 插件）、圈复杂度及其增量。
 * 所有数字都读自指定的 git 版本（`git show <rev>:<path>`），与工作区是否有未提交修改无关。
 *
 *   node scripts/metrics.mjs                    # base = final，head = p2（不存在时用 HEAD）
 *   node scripts/metrics.mjs --base final --head HEAD
 *
 * 范围：CLI 的 TypeScript 源码（src/**、plugins/**）。VSCode 扩展（vscode-svg/**）单独列出，不计入 CLI 增量。
 * 排除：测试、脚本、依赖包（node_modules）、构建产物（dist、out）与 .d.ts。
 *
 * 口径：
 * - 代码行：至少含一个非注释记号的行（空行、纯注释行不计）；同时给出物理行数。
 * - 圈复杂度（McCabe）：每个函数/方法/访问器/构造器/箭头函数 1 + 判定点个数；
 *   判定点 = if、?:、for/for-in/for-of/while/do、非 default 的 case、catch、&&、||、??。
 *   嵌套函数单独计算，不计入外层函数。文件/类别的复杂度为其中各函数之和。
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'docs', 'metrics');

// ---------------------------------------------------------------------------
// 参数与 git
// ---------------------------------------------------------------------------
function argument(name, fallback) {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 ? process.argv[index + 1] : fallback;
}

function git(...args) {
  return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
}

function revisionExists(rev) {
  try {
    git('rev-parse', '--verify', '--quiet', `${rev}^{commit}`);
    return true;
  } catch {
    return false;
  }
}

const base = argument('base', 'final');
const head = argument('head', revisionExists('p2') ? 'p2' : 'HEAD');
const describeRev = (rev) => `${rev} (${git('rev-parse', '--short', `${rev}^{commit}`).trim()})`;

// ---------------------------------------------------------------------------
// 分类
// ---------------------------------------------------------------------------
const CATEGORIES = ['内核', '装配处', '插件'];

/** 路径 → 类别；不在统计范围内返回 null。Phase 1（final）没有插件化，src 下除 main.ts 外都算内核。 */
function categoryOf(path) {
  if (!/\.ts$/.test(path) || /\.d\.ts$/.test(path) || /(^|\/)(node_modules|dist|out)\//.test(path)) {
    return null;
  }
  if (path.startsWith('vscode-svg/')) {
    return /\/src\/test\//.test(path) ? null : 'VSCode 扩展';
  }
  if (path === 'src/main.ts' || path.startsWith('src/host/')) {
    return '装配处';
  }
  if (path.startsWith('src/builtin/') || path.startsWith('plugins/')) {
    return /\/(test|tests)\//.test(path) || /\.test\.ts$/.test(path) ? null : '插件';
  }
  if (path.startsWith('src/')) {
    return '内核';
  }
  return null;
}

// ---------------------------------------------------------------------------
// 分析单个文件
// ---------------------------------------------------------------------------
const FUNCTION_KINDS = new Set([
  ts.SyntaxKind.FunctionDeclaration,
  ts.SyntaxKind.FunctionExpression,
  ts.SyntaxKind.ArrowFunction,
  ts.SyntaxKind.MethodDeclaration,
  ts.SyntaxKind.Constructor,
  ts.SyntaxKind.GetAccessor,
  ts.SyntaxKind.SetAccessor,
]);

const DECISION_KINDS = new Set([
  ts.SyntaxKind.IfStatement,
  ts.SyntaxKind.ConditionalExpression,
  ts.SyntaxKind.ForStatement,
  ts.SyntaxKind.ForInStatement,
  ts.SyntaxKind.ForOfStatement,
  ts.SyntaxKind.WhileStatement,
  ts.SyntaxKind.DoStatement,
  ts.SyntaxKind.CaseClause,
  ts.SyntaxKind.CatchClause,
]);

const LOGICAL_OPERATORS = new Set([
  ts.SyntaxKind.AmpersandAmpersandToken,
  ts.SyntaxKind.BarBarToken,
  ts.SyntaxKind.QuestionQuestionToken,
]);

function isDecision(node) {
  return (
    DECISION_KINDS.has(node.kind) ||
    (node.kind === ts.SyntaxKind.BinaryExpression && LOGICAL_OPERATORS.has(node.operatorToken.kind))
  );
}

function functionName(node, source) {
  if (node.name !== undefined) {
    return node.name.getText(source);
  }
  if (node.kind === ts.SyntaxKind.Constructor) {
    return 'constructor';
  }
  return '(anonymous)';
}

function analyzeComplexity(source) {
  const functions = [];
  const visit = (node, current) => {
    if (FUNCTION_KINDS.has(node.kind)) {
      const entry = { name: functionName(node, source), complexity: 1 };
      functions.push(entry);
      ts.forEachChild(node, (child) => visit(child, entry));
      return;
    }
    if (current !== null && isDecision(node)) {
      current.complexity += 1;
    }
    ts.forEachChild(node, (child) => visit(child, current));
  };
  visit(source, null);
  return functions;
}

function codeLines(text) {
  const scanner = ts.createScanner(ts.ScriptTarget.Latest, false, ts.LanguageVariant.Standard, text);
  const lineStarts = ts.computeLineStarts(text);
  const lineOf = (pos) => {
    let lo = 0;
    let hi = lineStarts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (lineStarts[mid] <= pos) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  };
  const lines = new Set();
  for (let token = scanner.scan(); token !== ts.SyntaxKind.EndOfFileToken; token = scanner.scan()) {
    if (
      token === ts.SyntaxKind.WhitespaceTrivia ||
      token === ts.SyntaxKind.NewLineTrivia ||
      token === ts.SyntaxKind.SingleLineCommentTrivia ||
      token === ts.SyntaxKind.MultiLineCommentTrivia
    ) {
      continue;
    }
    const first = lineOf(scanner.getTokenStart());
    const last = lineOf(Math.max(scanner.getTokenStart(), scanner.getTokenEnd() - 1));
    for (let line = first; line <= last; line += 1) {
      lines.add(line);
    }
  }
  return lines.size;
}

/** 职责：第一个导出声明上 JSDoc 的第一句；没有文档注释时退而描述该声明本身（如 `class X extends DomainError`）。 */
function responsibility(source) {
  const exported = source.statements.filter(
    (s) => ts.canHaveModifiers(s) && ts.getModifiers(s)?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword),
  );
  for (const statement of exported) {
    if (statement.jsDoc === undefined || statement.jsDoc.length === 0) {
      continue;
    }
    const comment = ts.getTextOfJSDocComment(statement.jsDoc[0].comment) ?? '';
    const flat = comment.replace(/\s+/g, ' ').trim();
    const sentence = flat.split(/(?<=[。．])|(?<=\.)\s/)[0] ?? flat;
    return sentence.replace(/\|/g, '\\|');
  }
  const first = exported[0];
  if (first === undefined) {
    return '—';
  }
  const kind = ts.SyntaxKind[first.kind].replace(/Declaration$|Statement$/, '').replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase();
  const name = first.name?.getText(source) ?? '';
  const heritage = (first.heritageClauses ?? []).map((h) => h.getText(source)).join(' ');
  return `\`${[kind, name, heritage].filter((part) => part !== '').join(' ')}\``.replace(/\|/g, '\\|');
}

function analyzeFile(rev, path) {
  const text = git('show', `${rev}:${path}`);
  const source = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const functions = analyzeComplexity(source);
  return {
    path,
    category: categoryOf(path),
    physical: text.length === 0 ? 0 : text.split('\n').length - (text.endsWith('\n') ? 1 : 0),
    code: codeLines(text),
    functions: functions.length,
    complexity: functions.reduce((sum, f) => sum + f.complexity, 0),
    maxComplexity: functions.reduce((max, f) => Math.max(max, f.complexity), 0),
    responsibility: responsibility(source),
  };
}

function analyzeRevision(rev) {
  const paths = git('ls-tree', '-r', '--name-only', rev)
    .split('\n')
    .filter((p) => p !== '' && categoryOf(p) !== null);
  return paths.map((path) => analyzeFile(rev, path));
}

// ---------------------------------------------------------------------------
// 汇总与输出
// ---------------------------------------------------------------------------
function totals(files, category) {
  const selected = files.filter((f) => f.category === category);
  return {
    files: selected.length,
    physical: selected.reduce((s, f) => s + f.physical, 0),
    code: selected.reduce((s, f) => s + f.code, 0),
    functions: selected.reduce((s, f) => s + f.functions, 0),
    complexity: selected.reduce((s, f) => s + f.complexity, 0),
    maxComplexity: selected.reduce((m, f) => Math.max(m, f.maxComplexity), 0),
  };
}

const sumOf = (rows) =>
  rows.reduce(
    (acc, r) => ({
      files: acc.files + r.files,
      physical: acc.physical + r.physical,
      code: acc.code + r.code,
      functions: acc.functions + r.functions,
      complexity: acc.complexity + r.complexity,
      maxComplexity: Math.max(acc.maxComplexity, r.maxComplexity),
    }),
    { files: 0, physical: 0, code: 0, functions: 0, complexity: 0, maxComplexity: 0 },
  );

const signed = (n) => (n > 0 ? `+${n}` : String(n));
const mean = (t) => (t.functions === 0 ? '—' : (t.complexity / t.functions).toFixed(2));

const baseFiles = analyzeRevision(base);
const headFiles = analyzeRevision(head);
const baseTotals = Object.fromEntries(CATEGORIES.map((c) => [c, totals(baseFiles, c)]));
const headTotals = Object.fromEntries(CATEGORIES.map((c) => [c, totals(headFiles, c)]));
const baseCli = sumOf(Object.values(baseTotals));
const headCli = sumOf(Object.values(headTotals));
const vscode = totals(headFiles, 'VSCode 扩展');

const header = [
  `> 由 \`node scripts/metrics.mjs --base ${base} --head ${head}\` 生成，请勿手改。`,
  `> base = ${describeRev(base)}，head = ${describeRev(head)}。口径见脚本头部注释。`,
  '',
];

const locRows = CATEGORIES.map((c) => {
  const b = baseTotals[c];
  const h = headTotals[c];
  return `| ${c} | ${b.files} | ${h.files} | ${b.code} | ${h.code} | ${signed(h.code - b.code)} | ${h.physical} |`;
});
const ccRows = CATEGORIES.map((c) => {
  const b = baseTotals[c];
  const h = headTotals[c];
  return `| ${c} | ${b.complexity} | ${h.complexity} | ${signed(h.complexity - b.complexity)} | ${h.functions} | ${mean(h)} | ${h.maxComplexity} |`;
});

/** base → head 的重命名（git 重命名检测，相似度 ≥ 30%），用于把移动过的文件对齐到新路径。 */
const renames = new Map(
  git('diff', '--name-status', '-M30%', base, head)
    .split('\n')
    .filter((line) => line.startsWith('R'))
    .map((line) => line.split('\t'))
    .map(([, from, to]) => [from, to]),
);

/** 圈复杂度变化最大的文件（移动/改名的文件按 git 重命名检测对齐到新路径）。 */
const baseByPath = new Map(
  baseFiles.filter((f) => CATEGORIES.includes(f.category)).map((f) => [renames.get(f.path) ?? f.path, f]),
);
const headByPath = new Map(headFiles.filter((f) => CATEGORIES.includes(f.category)).map((f) => [f.path, f]));
const changes = [...new Set([...baseByPath.keys(), ...headByPath.keys()])]
  .map((path) => ({
    path,
    from: baseByPath.get(path)?.path,
    removed: !headByPath.has(path),
    before: baseByPath.get(path)?.complexity ?? 0,
    after: headByPath.get(path)?.complexity ?? 0,
  }))
  .filter((c) => c.before !== c.after)
  .sort((a, b) => Math.abs(b.after - b.before) - Math.abs(a.after - a.before) || a.path.localeCompare(b.path))
  .slice(0, 15);

const summary = [
  '# 代码度量',
  '',
  ...header,
  '## 行数（CLI，按 内核 / 装配处 / 插件）',
  '',
  `| 类别 | 文件数 ${base} | 文件数 ${head} | 代码行 ${base} | 代码行 ${head} | 增量 | 物理行 ${head} |`,
  '|---|---:|---:|---:|---:|---:|---:|',
  ...locRows,
  `| **合计** | ${baseCli.files} | ${headCli.files} | ${baseCli.code} | ${headCli.code} | ${signed(headCli.code - baseCli.code)} | ${headCli.physical} |`,
  '',
  `${base} 没有插件化：除 \`src/main.ts\`（装配处）外全部计为内核。${head} 中内核 = \`src/core\`，装配处 = \`src/main.ts\`、\`src/host\`，插件 = \`src/builtin\`、\`plugins\`。`,
  '',
  '## 圈复杂度（CLI）',
  '',
  `| 类别 | 总和 ${base} | 总和 ${head} | 增量 | 函数数 ${head} | 平均 ${head} | 最大 ${head} |`,
  '|---|---:|---:|---:|---:|---:|---:|',
  ...ccRows,
  `| **合计** | ${baseCli.complexity} | ${headCli.complexity} | ${signed(headCli.complexity - baseCli.complexity)} | ${headCli.functions} | ${mean(headCli)} | ${headCli.maxComplexity} |`,
  '',
  '### 圈复杂度变化最大的 15 个文件',
  '',
  '移动或改名的文件按 git 的重命名检测（相似度 ≥ 30%）对齐；检测不到的表现为一删一增。',
  '',
  `| 文件（${head}） | 原路径（${base}） | ${base} | ${head} | 增量 |`,
  '|---|---|---:|---:|---:|',
  ...changes.map(
    (c) =>
      `| \`${c.path}\` | ${c.from === undefined ? '（新增）' : c.removed ? '（已删除）' : c.from === c.path ? '同左' : `\`${c.from}\``} | ${c.before} | ${c.after} | ${signed(c.after - c.before)} |`,
  ),
  '',
  '## VSCode 扩展（单独统计，不计入 CLI）',
  '',
  `| 版本 | 文件数 | 代码行 | 物理行 | 圈复杂度总和 | 函数数 | 最大 |`,
  '|---|---:|---:|---:|---:|---:|---:|',
  `| ${head} | ${vscode.files} | ${vscode.code} | ${vscode.physical} | ${vscode.complexity} | ${vscode.functions} | ${vscode.maxComplexity} |`,
  '',
  '文件清单与职责见 [files.md](files.md)；原始数据见 [metrics.json](metrics.json)。',
  '',
];

const inventory = [
  '# 文件清单与职责',
  '',
  ...header,
  '职责取自每个文件第一个导出声明的文档注释首句。',
  '',
  ...[...CATEGORIES, 'VSCode 扩展'].flatMap((category) => {
    const rows = headFiles.filter((f) => f.category === category).sort((a, b) => a.path.localeCompare(b.path));
    return [
      `## ${category}（${rows.length} 个文件）`,
      '',
      '| 文件 | 代码行 | 圈复杂度 | 职责 |',
      '|---|---:|---:|---|',
      ...rows.map((f) => `| \`${f.path}\` | ${f.code} | ${f.complexity} | ${f.responsibility} |`),
      '',
    ];
  }),
];

mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, 'README.md'), summary.join('\n'));
writeFileSync(join(OUT, 'files.md'), inventory.join('\n'));
writeFileSync(
  join(OUT, 'metrics.json'),
  `${JSON.stringify({ base: describeRev(base), head: describeRev(head), baseTotals, headTotals, vscode, files: { base: baseFiles, head: headFiles } }, null, 2)}\n`,
);
console.log(`docs/metrics written (base ${describeRev(base)}, head ${describeRev(head)})`);
