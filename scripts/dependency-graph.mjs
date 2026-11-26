#!/usr/bin/env node
/**
 * 从 git 历史生成重构前后的模块依赖图：doc/diagrams/modules-<label>.puml（PlantUML 源）与同名 .svg（预览）。
 * 与 scripts/metrics.mjs 相同，所有内容读自指定的 git 版本，与工作区无关。
 *
 *   node scripts/dependency-graph.mjs                     # final → phase1，p2（不存在时 HEAD）→ phase2
 *   node scripts/dependency-graph.mjs --base final --head HEAD
 *
 * 模块 = 源文件所在目录（src/core/index.ts 单列为"公开 API"）；测试、脚本、VSCode 扩展不计。
 * 边 = 模块间的相对 import（含 `import type`），标注为文件级依赖对的个数。第三方包只画 @xmldom。
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, posix, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'doc', 'diagrams');

const argument = (name, fallback) => {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 ? process.argv[index + 1] : fallback;
};
const git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
const exists = (rev) => {
  try {
    git('rev-parse', '--verify', '--quiet', `${rev}^{commit}`);
    return true;
  } catch {
    return false;
  }
};

// ---------------------------------------------------------------------------
// 模块与分区
// ---------------------------------------------------------------------------
const ZONES = {
  kernel: { title: '内核', color: '#dbe8f7', stroke: '#4a78b0' },
  plugin: { title: '插件', color: '#dff2dc', stroke: '#4f9a45' },
  host: { title: '装配处', color: '#fbe7cf', stroke: '#c07a28' },
  external: { title: '第三方', color: '#eeeeee', stroke: '#888888' },
};

function isSource(path) {
  return /\.ts$/.test(path) && !/\.d\.ts$/.test(path) && !/\/tests?\//.test(path) && !/\.test\.ts$/.test(path);
}

/** 文件 → 模块名。 */
function moduleOf(path) {
  if (path === 'src/core/index.ts') {
    return 'core/index';
  }
  if (path === 'src/main.ts') {
    return 'main';
  }
  const pluginPackage = /^plugins\/([^/]+)\//.exec(path);
  if (pluginPackage) {
    return `plugins/${pluginPackage[1]}`;
  }
  return posix.dirname(path).replace(/^src\//, '');
}

/** 模块 → 分区。Phase 1 没有插件化：除 main 外都属于内核。 */
function zoneOf(module, phase2) {
  if (module === '@xmldom/xmldom') {
    return 'external';
  }
  if (module === 'main' || module.startsWith('host')) {
    return 'host';
  }
  if (phase2 && (module.startsWith('builtin/') || module.startsWith('plugins/'))) {
    return 'plugin';
  }
  return 'kernel';
}

// ---------------------------------------------------------------------------
// 读取某个版本的依赖
// ---------------------------------------------------------------------------
function graphAt(rev) {
  const files = git('ls-tree', '-r', '--name-only', rev, '--', 'src', 'plugins')
    .split('\n')
    .filter((p) => p !== '' && isSource(p));
  const known = new Set(files);
  const phase2 = files.some((f) => f.startsWith('src/core/'));
  const modules = new Set(files.map(moduleOf));
  const pairs = new Map(); // "from|to" → 文件级依赖对集合

  for (const file of files) {
    const text = git('show', `${rev}:${file}`);
    const specifiers = [...text.matchAll(/(?:import|export)\s[^;]*?from\s+'([^']+)'|import\s+'([^']+)'/g)].map((m) => m[1] ?? m[2]);
    for (const spec of specifiers) {
      let target;
      if (spec.startsWith('.')) {
        const resolved = posix.normalize(posix.join(posix.dirname(file), spec)).replace(/\.js$/, '.ts');
        if (!known.has(resolved)) {
          continue;
        }
        target = moduleOf(resolved);
      } else if (spec.startsWith('@xmldom/')) {
        target = '@xmldom/xmldom';
        modules.add(target);
      } else {
        continue;
      }
      const from = moduleOf(file);
      if (from === target) {
        continue;
      }
      const key = `${from}|${target}`;
      if (!pairs.has(key)) {
        pairs.set(key, new Set());
      }
      pairs.get(key).add(`${file}>${spec}`);
    }
  }

  const edges = [...pairs].map(([key, set]) => {
    const [from, to] = key.split('|');
    return { from, to, count: set.size };
  });
  return { phase2, modules: [...modules].sort(), edges };
}

// ---------------------------------------------------------------------------
// PlantUML
// ---------------------------------------------------------------------------
const alias = (module) => module.replace(/[^A-Za-z0-9]/g, '_');

function plantuml({ phase2, modules, edges }, title, source) {
  const lines = [
    '@startuml',
    `' 由 scripts/dependency-graph.mjs 从 ${source} 生成，请勿手改（注释不出现在图上，换提交号不影响渲染结果）`,
    `title ${title}`,
    'skinparam componentStyle rectangle',
    'skinparam shadowing false',
    '',
  ];
  for (const zone of Object.keys(ZONES)) {
    const members = modules.filter((m) => zoneOf(m, phase2) === zone);
    if (members.length === 0) {
      continue;
    }
    lines.push(`package "${ZONES[zone].title}" ${ZONES[zone].color} {`);
    members.forEach((m) => lines.push(`  [${m}] as ${alias(m)}`));
    lines.push('}', '');
  }
  edges
    .sort((a, b) => a.from.localeCompare(b.from) || a.to.localeCompare(b.to))
    .forEach((e) => lines.push(`${alias(e.from)} --> ${alias(e.to)} : ${e.count}`));
  lines.push('@enduml', '');
  return lines.join('\n');
}

// ---------------------------------------------------------------------------
// SVG 预览：分层布局（依赖方在上，被依赖方在下），层号 = 到汇点的最长路径
// ---------------------------------------------------------------------------
function svg({ phase2, modules, edges }, title) {
  const out = new Map(modules.map((m) => [m, edges.filter((e) => e.from === m).map((e) => e.to)]));
  const depth = new Map();
  const visiting = new Set();
  const rank = (m) => {
    if (depth.has(m)) {
      return depth.get(m);
    }
    if (visiting.has(m)) {
      return 0; // 模块级环（文件级无环）：忽略回边
    }
    visiting.add(m);
    const d = Math.max(0, ...out.get(m).map((t) => rank(t) + 1));
    visiting.delete(m);
    depth.set(m, d);
    return d;
  };
  modules.forEach(rank);
  const maxRank = Math.max(...depth.values());
  const zoneOrder = ['host', 'plugin', 'kernel', 'external'];
  const rows = [];
  for (let r = maxRank; r >= 0; r -= 1) {
    rows.push(
      modules
        .filter((m) => depth.get(m) === r)
        .sort((a, b) => zoneOrder.indexOf(zoneOf(a, phase2)) - zoneOrder.indexOf(zoneOf(b, phase2)) || a.localeCompare(b)),
    );
  }

  const boxW = 150;
  const boxH = 30;
  const gapX = 18;
  const gapY = 62;
  const top = 84;
  const width = Math.max(680, Math.max(...rows.map((row) => row.length)) * (boxW + gapX) + gapX + 40);
  const height = top + rows.length * (boxH + gapY) + 20;
  const pos = new Map();
  rows.forEach((row, i) => {
    const rowWidth = row.length * (boxW + gapX) - gapX;
    row.forEach((m, j) => pos.set(m, { x: (width - rowWidth) / 2 + j * (boxW + gapX), y: top + i * (boxH + gapY) }));
  });

  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const parts = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="Segoe UI, Microsoft YaHei, sans-serif" font-size="12">`,
    '<defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="#555"/></marker></defs>',
    `<rect width="${width}" height="${height}" fill="#ffffff"/>`,
    `<text x="20" y="26" font-size="15" font-weight="bold" fill="#222">${esc(title)}</text>`,
  ];
  let legendX = 20;
  for (const zone of ['kernel', 'plugin', 'host', 'external']) {
    if (!modules.some((m) => zoneOf(m, phase2) === zone)) {
      continue;
    }
    parts.push(`<rect x="${legendX}" y="38" width="12" height="12" fill="${ZONES[zone].color}" stroke="${ZONES[zone].stroke}"/>`);
    parts.push(`<text x="${legendX + 17}" y="48" fill="#333">${ZONES[zone].title}</text>`);
    legendX += 70;
  }
  parts.push(`<text x="20" y="68" fill="#666">箭头：依赖方 → 被依赖方；数字为文件级依赖对个数；彩色 = 跨分区，红色 = 向上的边（模块级环）</text>`);
  // 端点沿方框上下边均匀分布（按另一端的横坐标排序），曲线连接，减少重叠
  const ports = new Map();
  const spread = (node, list, other) => {
    const sorted = [...list].sort((e1, e2) => pos.get(other(e1)).x - pos.get(other(e2)).x);
    sorted.forEach((e, i) => ports.set(`${node}|${e.from}|${e.to}`, pos.get(node).x + (boxW * (i + 1)) / (sorted.length + 1)));
  };
  for (const m of modules) {
    spread(m, edges.filter((e) => e.from === m), (e) => e.to);
    const incoming = edges.filter((e) => e.to === m);
    incoming.forEach((e) => ports.set(`in|${m}|${e.from}|${e.to}`, 0));
    const sortedIn = [...incoming].sort((e1, e2) => pos.get(e1.from).x - pos.get(e2.from).x);
    sortedIn.forEach((e, i) => ports.set(`in|${m}|${e.from}|${e.to}`, pos.get(m).x + (boxW * (i + 1)) / (sortedIn.length + 1)));
  }
  for (const e of edges) {
    const a = pos.get(e.from);
    const b = pos.get(e.to);
    const upward = b.y < a.y;
    const x1 = ports.get(`${e.from}|${e.from}|${e.to}`);
    const y1 = upward ? a.y : a.y + boxH;
    const x2 = ports.get(`in|${e.to}|${e.from}|${e.to}`);
    const y2 = upward ? b.y + boxH : b.y;
    const span = Math.abs(y2 - y1);
    // 跨多层的边向外弯，绕开中间的方框
    const amount = Math.min(0.3 * span, 80);
    const bend = span > boxH + gapY ? ((x1 + x2) / 2 > width / 2 ? amount : -amount) : 0;
    const dir = upward ? -1 : 1;
    const c1x = x1 + bend;
    const c2x = x2 + bend;
    const c1y = y1 + (dir * span) / 3;
    const c2y = y2 - (dir * span) / 3;
    // 同一分区内的边淡化；跨分区的边按依赖方分区着色、加粗；回边（向上）标红
    const crossing = zoneOf(e.from, phase2) !== zoneOf(e.to, phase2);
    const color = upward ? '#c0392b' : crossing ? ZONES[zoneOf(e.from, phase2)].stroke : '#888';
    const opacity = upward || crossing ? 0.9 : 0.35;
    const strokeWidth = crossing ? 1.4 : 1;
    parts.push(
      `<path d="M${x1},${y1} C${c1x},${c1y} ${c2x},${c2y} ${x2},${y2}" fill="none" stroke="${color}" stroke-width="${strokeWidth}" stroke-opacity="${opacity}" marker-end="url(#arrow)"/>`,
    );
    parts.push(`<text x="${x2 + 3}" y="${y2 - dir * 6}" font-size="10" fill="${color}">${e.count}</text>`);
  }
  for (const [m, p] of pos) {
    const z = ZONES[zoneOf(m, phase2)];
    parts.push(`<rect x="${p.x}" y="${p.y}" width="${boxW}" height="${boxH}" rx="4" fill="${z.color}" stroke="${z.stroke}"/>`);
    parts.push(`<text x="${p.x + boxW / 2}" y="${p.y + 19}" text-anchor="middle" fill="#222">${esc(m)}</text>`);
  }
  parts.push('</svg>', '');
  return parts.join('\n');
}

// ---------------------------------------------------------------------------
const base = argument('base', 'final');
const head = argument('head', exists('p2') ? 'p2' : 'HEAD');
const short = (rev) => git('rev-parse', '--short', `${rev}^{commit}`).trim();
mkdirSync(OUT, { recursive: true });

// 标题只写阶段与 tag 名（固定），具体提交号写进 .puml 的注释行：
// 打 tag 前后只有文档提交时，图的内容与标题都不变，渲染出的图片无需重做。
for (const [rev, label, name, tag] of [
  [base, 'phase1', 'Phase 1', 'final'],
  [head, 'phase2', 'Phase 2', 'p2'],
]) {
  const graph = graphAt(rev);
  const title = `${name} 模块依赖（${tag}）`;
  writeFileSync(join(OUT, `modules-${label}.puml`), plantuml(graph, title, `${rev} (${short(rev)})`));
  writeFileSync(join(OUT, `modules-${label}.svg`), svg(graph, title));
  const backward = graph.edges.filter((e) => zoneOf(e.from, graph.phase2) === 'kernel' && zoneOf(e.to, graph.phase2) !== 'kernel' && e.to !== '@xmldom/xmldom');
  console.log(`${label}: ${graph.modules.length} modules, ${graph.edges.length} edges, kernel→non-kernel edges: ${backward.length}`);
}
