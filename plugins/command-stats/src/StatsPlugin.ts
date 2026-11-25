import type { Plugin, PluginContext } from '../../../src/core/index.js';
import { StatsCommand } from './StatsCommand.js';

/** 命令插件：只注册一条 `stats`。 */
export class StatsPlugin implements Plugin {
  readonly name = '@svgframe/plugin-command-stats';

  activate(context: PluginContext): void {
    context.registerCommand(new StatsCommand());
  }
}
