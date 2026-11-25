import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Application } from '../../src/host/Application.js';
import { PluginLoader } from '../../src/host/PluginLoader.js';
import { Interpreter } from '../../src/core/cli/Interpreter.js';
import { InMemoryFileSystem } from '../support/InMemoryFileSystem.js';

/**
 * 配置加载器（方式 B）。每个用例在临时目录里写出 plugins.config.json 和若干插件包（纯 JS，不依赖内核源码），
 * 所以加载器面对的完全是"它不认识的"模块。
 */
let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'svg-loader-'));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

function write(path: string, content: string): void {
  const full = join(root, path);
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, content);
}

/** 一条只回显固定文本的命令；`echo` 为命令名。 */
const command = (name: string, reply = name) =>
  `{ name: '${name}', usage: '${name}', description: 'say ${reply}', run: () => ['${reply}'] }`;

/** 一个插件包：package.json（含 contributes）+ index.mjs。 */
function pluginPackage(dir: string, { name = dir, contributes, body }: { name?: string; contributes?: object; body: string }): void {
  write(`${dir}/package.json`, JSON.stringify({ name, type: 'module', main: 'index.mjs', ...(contributes ? { contributes } : {}) }));
  write(`${dir}/index.mjs`, body);
}

/** 激活时注册一条命令的普通插件。 */
function commandPlugin(dir: string, commandName: string, extra: { name?: string } = {}): void {
  pluginPackage(dir, {
    ...extra,
    contributes: { commands: [commandName] },
    body: `export default class { name = '${extra.name ?? dir}'; activate(ctx) { ctx.registerCommand(${command(commandName)}); } }`,
  });
}

function config(plugins: unknown): string {
  const path = join(root, 'plugins.config.json');
  writeFileSync(path, typeof plugins === 'string' ? plugins : JSON.stringify({ plugins }));
  return path;
}

async function load(configPath: string) {
  const app = new Application(new InMemoryFileSystem());
  const messages = await new PluginLoader(app).loadConfig(configPath);
  const interpreter = new Interpreter(app.createEditor(), app.host.extensions);
  return { messages, app, run: (line: string) => interpreter.run(line) };
}

describe('loading in order', () => {
  it('relative paths (from the config directory) and package names; options are passed through; order is kept', async () => {
    commandPlugin('plugins/hello', 'hello');
    pluginPackage('node_modules/@acme/opt', {
      contributes: { commands: ['opt'] },
      body: `export default { name: '@acme/opt', activate(ctx) { const v = ctx.options.greeting; ctx.registerCommand({ name: 'opt', usage: 'opt', description: 'd', run: () => [String(v)] }); } };`,
    });
    const { messages, app, run } = await load(
      config([{ module: './plugins/hello' }, { module: '@acme/opt', options: { greeting: 'hi' } }]),
    );
    expect(messages).toEqual([]);
    expect(app.host.installedPlugins().slice(-2)).toEqual(['plugins/hello', '@acme/opt']);
    expect(run('hello')).toEqual(['hello']);
    expect(run('opt')).toEqual(['hi']);
    expect(run('help').slice(-2).map((l) => l.trim().split(/\s+/)[0])).toEqual(['hello', 'opt']);
  });

  it('enabled: false skips the entry entirely (it is not even resolved)', async () => {
    commandPlugin('plugins/a', 'a');
    const { messages, run } = await load(config([{ module: './missing', enabled: false }, { module: './plugins/a', enabled: true }]));
    expect(messages).toEqual([]);
    expect(run('a')).toEqual(['a']);
  });

  it('a missing config file means no optional plugins and no message', async () => {
    const { messages, app } = await load(join(root, 'nope.json'));
    expect(messages).toEqual([]);
    expect(app.host.installedPlugins()).toEqual(['builtin-shapes', 'builtin-commands']);
  });
});

describe('the four failure paths: one error line each, startup continues with the next plugin', () => {
  beforeEach(() => commandPlugin('plugins/ok', 'ok'));

  it('module not found (relative path and package name)', async () => {
    const { messages, run } = await load(config([{ module: './plugins/nope' }, { module: '@acme/nope' }, { module: './plugins/ok' }]));
    expect(messages).toEqual(['error: plugin not found: ./plugins/nope', 'error: plugin not found: @acme/nope']);
    expect(run('ok')).toEqual(['ok']);
  });

  it('no default export', async () => {
    pluginPackage('plugins/named', { body: `export const plugin = { name: 'named', activate() {} };` });
    const { messages, run } = await load(config([{ module: './plugins/named' }, { module: './plugins/ok' }]));
    expect(messages).toEqual(['error: plugin has no default export: ./plugins/named']);
    expect(run('ok')).toEqual(['ok']);
  });

  it('contributes does not match what was registered; nothing of that plugin is kept', async () => {
    pluginPackage('plugins/liar', {
      name: 'liar',
      contributes: { commands: ['one'], decorators: ['star'] },
      body: `export default { name: 'liar', activate(ctx) { ctx.registerCommand(${command('one')}); ctx.registerCommand(${command('two')}); } };`,
    });
    const { messages, run, app } = await load(config([{ module: './plugins/liar' }, { module: './plugins/ok' }]));
    expect(messages).toEqual([
      'error: plugin manifest mismatch: liar (declared: commands=[one] decorators=[star], registered: commands=[one, two])',
    ]);
    expect(run('one')).toEqual(["error: unknown command: one (type 'help' for commands)"]);
    expect(app.host.installedPlugins()).not.toContain('liar');
    expect(run('ok')).toEqual(['ok']);
  });

  it('a package without contributes declares nothing, so any registration is a mismatch', async () => {
    pluginPackage('plugins/silent', {
      body: `export default { name: 'silent', activate(ctx) { ctx.registerCommand(${command('s')}); } };`,
    });
    const { messages } = await load(config([{ module: './plugins/silent' }]));
    expect(messages).toEqual(['error: plugin manifest mismatch: silent (declared: none, registered: commands=[s])']);
  });

  it('activate throws after registering something; that registration is rolled back', async () => {
    pluginPackage('plugins/boom', {
      contributes: { commands: ['half'] },
      body: `export default { name: 'boom', activate(ctx) { ctx.registerCommand(${command('half')}); throw new Error('kaput'); } };`,
    });
    const { messages, run } = await load(config([{ module: './plugins/boom' }, { module: './plugins/ok' }]));
    expect(messages).toEqual(['error: plugin failed to activate: boom (kaput)']);
    expect(run('half')).toEqual(["error: unknown command: half (type 'help' for commands)"]);
    expect(run('ok')).toEqual(['ok']);
  });
});

describe('other load failures', () => {
  it('duplicate registration rejects the later plugin and keeps the earlier one', async () => {
    commandPlugin('plugins/first', 'same', { name: 'first' });
    pluginPackage('plugins/second', {
      contributes: { commands: ['same'] },
      body: `export default { name: 'second', activate(ctx) { ctx.registerCommand(${command('same', 'second')}); } };`,
    });
    const { messages, run } = await load(config([{ module: './plugins/first' }, { module: './plugins/second' }]));
    expect(messages).toEqual(['error: duplicate registration: commands/same']);
    expect(run('same')).toEqual(['same']);
  });

  it('a plugin clashing with a builtin is rejected the same way', async () => {
    commandPlugin('plugins/tree', 'tree');
    const { messages } = await load(config([{ module: './plugins/tree' }]));
    expect(messages).toEqual(['error: duplicate registration: commands/tree']);
  });

  it('a module that exists but fails to evaluate, or whose dependency is missing, is a load failure, not "not found"', async () => {
    pluginPackage('plugins/throws', { body: `throw new Error('bad top level');` });
    pluginPackage('plugins/deps', { body: `import 'left-pad-that-does-not-exist'; export default {};` });
    const { messages } = await load(config([{ module: './plugins/throws' }, { module: './plugins/deps' }]));
    expect(messages).toHaveLength(2);
    expect(messages[0]).toBe('error: plugin failed to load: ./plugins/throws (bad top level)');
    expect(messages[1]).toMatch(/^error: plugin failed to load: \.\/plugins\/deps \(.*left-pad-that-does-not-exist/);
  });

  it('a default export that is not a plugin', async () => {
    pluginPackage('plugins/num', { body: `export default 42;` });
    const { messages } = await load(config([{ module: './plugins/num' }]));
    expect(messages).toEqual(['error: plugin failed to load: ./plugins/num (default export is not a plugin)']);
  });

  it('malformed contributes in package.json', async () => {
    pluginPackage('plugins/bad', { contributes: { commands: 'x' }, body: `export default { name: 'bad', activate() {} };` });
    const { messages } = await load(config([{ module: './plugins/bad' }]));
    expect(messages).toHaveLength(1);
    expect(messages[0]).toMatch(/^error: plugin failed to load: \.\/plugins\/bad \(invalid "contributes" in .*package\.json\)$/);
  });
});

describe('invalid plugin config: one error line, start with the builtins only', () => {
  it.each([
    ['not JSON', '{ plugins: ['],
    ['no plugins array', '{"plugin": []}'],
    ['top level is an array', '[]'],
    ['an entry without module', '{"plugins": [{"options": {}}]}'],
    ['module is empty', '{"plugins": [{"module": " "}]}'],
    ['options is not an object', '{"plugins": [{"module": "./a", "options": [1]}]}'],
    ['enabled is not a boolean', '{"plugins": [{"module": "./a", "enabled": "no"}]}'],
  ])('%s', async (_case, text) => {
    commandPlugin('a', 'a');
    const { messages, app, run } = await load(config(`${text}`));
    expect(messages).toEqual(['error: invalid plugin config']);
    expect(app.host.installedPlugins()).toEqual(['builtin-shapes', 'builtin-commands']);
    expect(run('init 10 10')).toEqual(['canvas 10x10 created']);
  });

  it('a later bad entry rejects the whole config (no half-loaded state)', async () => {
    commandPlugin('plugins/a', 'a');
    const { messages, run } = await load(config([{ module: './plugins/a' }, { module: 7 }]));
    expect(messages).toEqual(['error: invalid plugin config']);
    expect(run('a')).toEqual(["error: unknown command: a (type 'help' for commands)"]);
  });
});
