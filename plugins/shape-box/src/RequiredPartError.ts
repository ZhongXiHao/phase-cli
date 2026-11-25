import { DomainError } from '../../../src/core/index.js';

/** delete / addto / group 试图把必要子部件从 box 中摘走。 */
export class RequiredPartError extends DomainError {
  constructor(part: string, owner: string) {
    super(`cannot detach ${part}: required part of box ${owner}`);
  }
}
