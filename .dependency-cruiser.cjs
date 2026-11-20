/**
 * 依赖方向规则（Phase 2）。三类代码：
 *   内核   src/core/**        —— 只依赖自己；对插件公开的 API 是 src/core/index.ts
 *   插件   src/builtin/**、plugins/**  —— 只能经由 src/core/index.ts 使用内核，插件之间互不依赖
 *   装配处 src/main.ts、src/host/**    —— 可以依赖一切（组合根）
 * 内核内部分层：model ← edits / io ← app ← cli ← plugin（单向）；model 内部 errors ← NumberCodec ← shape ← Document。
 */
const coreLayer = (from, forbidden) => ({
  name: `core-${from}-must-not-depend-on-${forbidden.join('-')}`,
  severity: 'error',
  comment: `src/core/${from} 不得依赖 ${forbidden.map((m) => `src/core/${m}`).join('、')}`,
  from: { path: `^src/core/${from}/` },
  to: { path: `^src/core/(${forbidden.join('|')})/` },
});

module.exports = {
  forbidden: [
    { name: 'no-circular', severity: 'error', comment: '禁止循环依赖', from: {}, to: { circular: true } },

    // ---- 内核 / 插件 / 装配处 ----
    {
      name: 'core-does-not-know-plugins-or-host',
      severity: 'error',
      comment: '内核只依赖扩展点接口，不依赖任何插件实现或宿主装配模块',
      from: { path: '^src/core/' },
      to: { path: '^(src/builtin/|src/host/|src/main\\.ts$|plugins/)' },
    },
    {
      name: 'plugins-use-only-public-core-api',
      severity: 'error',
      comment: '插件只能从 src/core/index.ts 导入内核，不得依赖内核内部文件',
      from: { path: '^(src/builtin/|plugins/)' },
      to: { path: '^src/core/', pathNot: '^src/core/index\\.ts$' },
    },
    {
      name: 'plugins-do-not-depend-on-host',
      severity: 'error',
      comment: '插件不得依赖宿主装配模块',
      from: { path: '^(src/builtin/|plugins/)' },
      to: { path: '^(src/host/|src/main\\.ts$)' },
    },
    {
      name: 'external-plugins-are-independent',
      severity: 'error',
      comment: 'plugins/* 之间、以及与内置插件之间互不依赖',
      from: { path: '^plugins/([^/]+)/' },
      to: { path: '^(plugins/|src/builtin/)', pathNot: '^plugins/$1/' },
    },
    {
      name: 'builtin-does-not-depend-on-external-plugins',
      severity: 'error',
      comment: '内置插件不依赖 plugins/*',
      from: { path: '^src/builtin/' },
      to: { path: '^plugins/' },
    },

    // ---- 内核内部分层 ----
    coreLayer('model', ['edits', 'io', 'app', 'cli', 'plugin']),
    coreLayer('edits', ['io', 'app', 'cli', 'plugin']),
    coreLayer('io', ['edits', 'app', 'cli', 'plugin']),
    coreLayer('app', ['cli', 'plugin']),
    coreLayer('cli', ['edits', 'io', 'plugin']),
    {
      name: 'core-cli-reads-model-through-views',
      severity: 'error',
      comment: 'cli 只能使用 model 的只读视图、错误类型与 NumberCodec',
      from: { path: '^src/core/cli/' },
      to: {
        path: '^src/core/model/',
        pathNot: '^src/core/model/(shape/ShapeView|DocumentView|NumberCodec|errors/)',
      },
    },
    {
      name: 'model-errors-are-leaf',
      severity: 'error',
      comment: 'model/errors 不得依赖 model 里 errors 之外的任何东西',
      from: { path: '^src/core/model/errors/' },
      to: { path: '^src/core/model/', pathNot: '^src/core/model/errors/' },
    },
    {
      name: 'model-numbercodec-below-shape',
      severity: 'error',
      comment: 'NumberCodec 只能依赖 model/errors',
      from: { path: '^src/core/model/NumberCodec\\.ts$' },
      to: { path: '^src/core/model/(shape/|extension/|Document)' },
    },
    {
      name: 'model-shape-below-extension-and-document',
      severity: 'error',
      comment: 'model/shape 不得依赖 Document 或 model/extension（图形不知道自己如何被注册）',
      from: { path: '^src/core/model/shape/' },
      to: { path: '^src/core/model/(Document|extension/)' },
    },
    {
      name: 'model-no-third-party',
      severity: 'error',
      comment: 'model 仅依赖语言标准库',
      from: { path: '^src/core/model/' },
      to: { dependencyTypes: ['npm', 'npm-dev', 'npm-optional', 'npm-peer', 'npm-no-pkg', 'npm-unknown'] },
    },
    {
      name: 'only-io-uses-xml-lib',
      severity: 'error',
      comment: 'XML 库细节关在 core/io 内',
      from: { pathNot: '^src/core/io/' },
      to: { path: 'node_modules/@xmldom' },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    exclude: { path: '^(\\.worktrees|vscode-svg)/' },
    tsConfig: { fileName: 'tsconfig.json' },
    tsPreCompilationDeps: true,
  },
};
