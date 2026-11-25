/** 目录中的一个直接子项。`symlink` 不跟随其目标；`other` 是 FIFO、套接字、设备文件等。 */
export interface DirectoryEntry {
  readonly name: string;
  readonly kind: 'directory' | 'file' | 'symlink' | 'other';
}
