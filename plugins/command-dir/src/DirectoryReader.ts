import type { DirectoryEntry } from './DirectoryEntry.js';

/**
 * 适配器模式中的 Target：`dir` 命令所需要的、最小的目录访问接口。
 * 返回直接子项（不含 `.` 与 `..`），顺序不作保证；读取失败时抛出 DirectoryReadError。
 */
export interface DirectoryReader {
  list(path: string): DirectoryEntry[];
}
