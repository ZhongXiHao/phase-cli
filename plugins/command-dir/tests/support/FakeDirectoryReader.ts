import { DirectoryReadError, type DirectoryEntry, type DirectoryReader } from '../../src/index.js';

/** 测试替身：内存中的目录表；未登记的路径按读取失败处理，并记录每次被读的路径。 */
export class FakeDirectoryReader implements DirectoryReader {
  readonly reads: string[] = [];

  constructor(private readonly directories: Record<string, DirectoryEntry[]>) {}

  list(path: string): DirectoryEntry[] {
    this.reads.push(path);
    const entries = this.directories[path];
    if (entries === undefined) {
      throw new DirectoryReadError(path);
    }
    return [...entries];
  }
}

export const dirEntry = (name: string): DirectoryEntry => ({ name, kind: 'directory' });
export const fileEntry = (name: string): DirectoryEntry => ({ name, kind: 'file' });
