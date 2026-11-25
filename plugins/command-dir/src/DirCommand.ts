import { ArgCountCommand } from '../../../src/core/index.js';
import type { DirectoryEntry } from './DirectoryEntry.js';
import type { DirectoryReader } from './DirectoryReader.js';

/**
 * 适配器模式中的 Client：`dir` 只认识 DirectoryReader，不知道背后是 Node 的 fs 还是测试替身。
 *
 * 列出当前工作目录的直接子项：目录 → 文件 → 符号链接 → 其他，各组内按名称的 UTF-16 码元升序
 * （与区域设置无关，同一输入输出稳定）。不使用 CommandContext：不依赖文档，不改变文档、dirty 状态与 undo/redo 历史。
 */
export class DirCommand extends ArgCountCommand {
  private static readonly GROUPS: ReadonlyArray<readonly [DirectoryEntry['kind'], string]> = [
    ['directory', '[DIR]'],
    ['file', '[FILE]'],
    ['symlink', '[LINK]'],
    ['other', '[OTHER]'],
  ];

  constructor(
    private readonly reader: DirectoryReader,
    private readonly workingDirectory: () => string,
  ) {
    super('dir', 'dir', 'list files and subdirectories of the working directory', 0);
  }

  protected execute(): string[] {
    const entries = this.reader.list(this.workingDirectory());
    if (entries.length === 0) {
      return ['(empty directory)'];
    }
    return DirCommand.GROUPS.flatMap(([kind, marker]) =>
      entries
        .filter((entry) => entry.kind === kind)
        .map((entry) => entry.name)
        .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
        .map((name) => `${marker.padEnd(6)} ${name}`),
    );
  }
}
