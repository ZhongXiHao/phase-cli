# ADR 0001：属性扩展点契约——按特异性选一个处理器，快照事务

- 状态：已采纳
- 相关代码：
  - [AttributeHandler](../../src/core/model/extension/AttributeHandler.ts)、[AttributeScope](../../src/core/model/extension/AttributeScope.ts)（`TypeScope` / `CategoryScope` / `AnyShapeScope`）
  - [AttributeTarget](../../src/core/model/extension/AttributeTarget.ts)、[AttributeHandlerRegistry](../../src/core/model/extension/AttributeHandlerRegistry.ts)
  - [SetAttributeEdit](../../src/core/edits/SetAttributeEdit.ts)

## 背景

规范 §3.3 给出的初始接口 `handles(shapeId, attr)` / `apply(shapeId, attr, value)` 有四个问题没有回答：
1. 处理器怎么拿到目标图形、怎么改子部件；
2. 多个处理器同时命中时怎么办；
3. 改了多个子部件时，一次 `set` 如何仍是一个 undo 单元；
4. 改到一半抛错时如何恢复。

## 决策

**1. 处理器通过受限门面访问图形。** `apply(target: AttributeTarget, attr, value): AttributeChange`。
- `AttributeTarget` 只暴露三样东西：
  - `view`：目标的只读视图；
  - `part(id)`：读子树内的图形；
  - `set(id, attr, value)`：设置子树内图形的属性。
- 子部件按它自己的白名单和校验规则接收新值。
- 处理器无法增删节点、改父节点，也无法碰到子树之外的图形：越界会报 `no such shape`。
- 这样，处理器能造成的全部变化都落在"目标子树的属性值"之内。

**2. 作用范围用类似 CSS 选择器的特异性表示。**
- 每个处理器声明 `scope` 和它负责的 `attributes`。
- 特异性从高到低：`TypeScope('box')` 为 3（相当于"行内"），`CategoryScope.containers()/leaves()` 为 2（"文件内"），`AnyShapeScope` 为 1（"全局"）。

**3. 多个处理器命中时，只执行一个。** 对某个图形和属性，`resolve()` 选出覆盖它的、特异性最高的那个处理器执行；更低的不执行，也不组合。
- 同一属性、同一特异性、范围重叠的两个处理器，在**安装时**就被拒绝：`attribute handler conflict: b and a both handle 'x' on type rect`。因此运行时不存在"同级二选一"，结果也与注册顺序无关。

**4. 没有处理器命中时，按 Phase 1 白名单处理。** 允许的属性照常修改，未定义的报 `unknown attribute: <attr>`。

**5. 事务用快照（Memento）实现。** `SetAttributeEdit` 在调用处理器前，对目标子树执行 `captureState()`。
- 处理器正常返回：`AttributeChange { applied, reverted }` 提供执行和撤销时的反馈文本。
- `undo`：`restoreState(before)` 把整棵子树一次恢复。
- `redo`：重新执行同一条编辑。
- 改了几个子部件，都是一个 undo 单元。
- 处理器抛错：先恢复快照，再把错误抛给上层。这次 `set` 不进入 undo 栈，redo 栈不变，也**不会**转去走白名单规则，免得掩盖错误或重复修改。

## 备选方案

- **所有命中的处理器按顺序组合执行**：同一属性被改多次，结果依赖注册顺序，难以推理。放弃。
- **按注册顺序先到先得**：换一下装配顺序，语义就变了，而且冲突悄无声息。放弃。
- **给处理器传 `Shape` 本身**：处理器就能做结构修改，快照的前提（"只改属性"）不再成立。放弃。
- **为每个处理器写成对的 undo 逻辑**：实现者容易漏，部分失败时更难保证。用内核统一的快照代替。

## 后果

- 同类处理器之间的冲突在启动时就暴露，不会到运行时才出现。
- 处理器实现很薄，不必关心撤销和回滚。
- 快照粒度是目标子树。容器很大时成本略高，但 `set` 是低频操作，可以接受。
- 处理器不能做结构修改。真有需要时应该作为新命令实现，而不是属性。

## 验证

- [tests/core/AttributeHandlers.test.ts](../../tests/core/AttributeHandlers.test.ts) 逐条覆盖：
  - 没有处理器时走白名单规则；
  - 类型 > 类别 > 任意，且与注册顺序无关；
  - 改两个部件只算一个 undo 单元；
  - 部分修改后抛错时，文档和 undo/redo 历史都保持原样；
  - 失败后不转去走白名单规则；
  - 越界访问；
  - 子部件拒绝新值。
- [tests/core/PluginHost.test.ts](../../tests/core/PluginHost.test.ts)：同级冲突在安装时被拒绝，并且回滚。
- [plugins/shape-box/tests/BoxSession.test.ts](../../plugins/shape-box/tests/BoxSession.test.ts)：box 的 `fill` 与 `label`，各自的 undo/redo，以及失败回滚。
