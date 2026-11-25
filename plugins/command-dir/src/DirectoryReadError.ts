import { DomainError } from '../../../src/core/index.js';

/** 目录读取失败（不存在、无权限、不是目录……）；内核打印为 `error: cannot read directory: <path>`。 */
export class DirectoryReadError extends DomainError {
  constructor(readonly path: string) {
    super(`cannot read directory: ${path}`);
  }
}
