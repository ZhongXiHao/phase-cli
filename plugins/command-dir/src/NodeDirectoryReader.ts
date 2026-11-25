import { readdirSync, type Dirent } from 'node:fs';
import type { DirectoryEntry } from './DirectoryEntry.js';
import { DirectoryReadError } from './DirectoryReadError.js';
import type { DirectoryReader } from './DirectoryReader.js';

/**
 * 适配器模式中的 Adapter：把 Node 的 `fs.readdirSync(path, { withFileTypes: true })`（Adaptee）
 * 转成 DirectoryReader（Target）。转换内容：Dirent → DirectoryEntry（只用 lstat 语义，不跟随符号链接），
 * Node 的 ENOENT / EACCES / ENOTDIR 等系统错误 → DirectoryReadError。
 */
export class NodeDirectoryReader implements DirectoryReader {
  list(path: string): DirectoryEntry[] {
    let entries: Dirent[];
    try {
      entries = readdirSync(path, { withFileTypes: true });
    } catch {
      throw new DirectoryReadError(path);
    }
    return entries.map((entry) => ({ name: entry.name, kind: NodeDirectoryReader.kindOf(entry) }));
  }

  private static kindOf(entry: Dirent): DirectoryEntry['kind'] {
    if (entry.isSymbolicLink()) {
      return 'symlink';
    }
    if (entry.isDirectory()) {
      return 'directory';
    }
    return entry.isFile() ? 'file' : 'other';
  }
}
