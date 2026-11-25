/** `plugins.config.json` 中的一项。 */
export interface PluginConfigEntry {
  /** 包名（按 Node 模块解析规则，从配置文件所在目录查找），或以 `./`、`../` 开头、相对配置文件目录的路径。 */
  readonly module: string;
  /** 原样交给插件：PluginContext.options。缺省为空对象。 */
  readonly options: Readonly<Record<string, unknown>>;
  /** `false` 时完全跳过（不解析、不加载）。缺省为 true。 */
  readonly enabled: boolean;
}

/** 配置文本语法或结构不合法。 */
export class InvalidPluginConfigError extends Error {
  constructor(readonly detail: string) {
    super(`invalid plugin config`);
    this.name = 'InvalidPluginConfigError';
  }
}

/**
 * 解析并校验配置：`{ "plugins": [ { "module": string, "options"?: object, "enabled"?: boolean }, … ] }`。
 * 整份配置先全部校验，任何一处不合法就整体拒绝（不会只加载前半部分）。未知键忽略，便于以后扩充。
 */
export class PluginConfig {
  static parse(text: string): PluginConfigEntry[] {
    let json: unknown;
    try {
      json = JSON.parse(text);
    } catch (error) {
      throw new InvalidPluginConfigError(error instanceof Error ? error.message : String(error));
    }
    if (!PluginConfig.isObject(json) || !Array.isArray(json['plugins'])) {
      throw new InvalidPluginConfigError('top level must be an object with a "plugins" array');
    }
    return json['plugins'].map((entry: unknown, index: number) => PluginConfig.entry(entry, index));
  }

  private static entry(entry: unknown, index: number): PluginConfigEntry {
    const fail = (detail: string): never => {
      throw new InvalidPluginConfigError(`plugins[${index}]: ${detail}`);
    };
    if (!PluginConfig.isObject(entry)) {
      return fail('must be an object');
    }
    const { module, options = {}, enabled = true } = entry;
    if (typeof module !== 'string' || module.trim() === '') {
      fail('"module" must be a non-empty string');
    }
    if (!PluginConfig.isObject(options)) {
      fail('"options" must be an object');
    }
    if (typeof enabled !== 'boolean') {
      fail('"enabled" must be a boolean');
    }
    return { module: module as string, options: options as Record<string, unknown>, enabled: enabled as boolean };
  }

  private static isObject(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
  }
}
