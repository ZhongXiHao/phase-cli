import type { AttributeChange } from './AttributeChange.js';
import type { AttributeScope } from './AttributeScope.js';
import type { AttributeTarget } from './AttributeTarget.js';

/**
 * 扩展点：某些属性在某类图形上的领域语义（例如 box 的 `fill` 改内部矩形、`label` 改内部文字）。
 *
 * 契约（见 ADR「属性扩展点契约」）：
 * - 选择：`set <id> <attr> <value>` 时，内核在声明了该属性、且 scope 覆盖目标图形的处理器中
 *   选特异性最高的一个执行；没有处理器时走 Phase 1 的白名单规则。
 * - 访问：只能经由 AttributeTarget 读取与修改目标子树，不能改结构。
 * - 事务：内核在调用前对目标子树拍快照。一次 set 是一个 undo 单元；`apply` 抛错时内核
 *   恢复快照并报告错误，不转入白名单规则，也不进入 undo 栈。
 * - 幂等：redo 会以相同参数再次调用 `apply`，结果须与第一次一致。
 */
export interface AttributeHandler {
  /** 稳定的注册名（`contributes.attributes` 中的名字），全局唯一。 */
  readonly name: string;
  readonly scope: AttributeScope;
  /** 负责的属性名。 */
  readonly attributes: readonly string[];
  apply(target: AttributeTarget, attribute: string, value: string): AttributeChange;
}
