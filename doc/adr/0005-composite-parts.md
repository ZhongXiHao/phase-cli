# ADR 0005：box 子部件——id 派生、经已注册类型创建、必要部件不可摘走

- 状态：已采纳
- 相关代码：[Box](../../plugins/shape-box/src/Box.ts)、[BoxProvider](../../plugins/shape-box/src/BoxProvider.ts)、[PluginContext.createShape](../../src/core/plugin/PluginContext.ts)、`Shape.assertDetachable`、`Document.assertSubtreeIdsFree`

## 背景

box 由一个容器和两个必要子部件组成。需要决定四件事：
1. 子部件的 id 怎么来；
2. 插件怎么创建 rect 和 text：插件只能用 `src/core/index.ts`，也不能依赖提供这两种类型的内置插件；
3. 新子树的 id 冲突怎么处理；
4. 普通命令能不能把必要部件摘走。

## 决策

**1. id 派生**：子部件为 `<id>-rect` 和 `<id>-label`，这沿用 Phase 1 §4.4 的约定。规则集中在 `Box.partIds(id)` 这一处。

**2. 经已注册类型创建**：`PluginContext.createShape(type, id, args)` 走与 `create` 命令相同的 provider 路径和参数校验。
- box 只知道类型名 `rect` 和 `text`，不知道它们的实现类。
- 这个钩子是在接入 box 之前，单独一次内核提交补上的。原来的测试替身 `fbox` 直接导入了内置的 `Rect` / `Text` 类，所以缺口没被测出来；补上之后，`fbox` 也改用这个钩子。

**3. 整棵子树预检**：创建前由内核 `assertSubtreeIdsFree` 检查新子树的全部 id。任何一个冲突，整条命令就失败，不留下容器，也不留下部件。

**4. 必要部件不可摘走**：
- `Box.assertDetachable(child)` 对两个必要部件抛出 `cannot detach <part>: required part of box <id>`。
- 内核在 `delete`、`addto`、`group` 执行前调用它。
- 以下操作仍然允许：
  - 直接编辑部件（`set n1-rect stroke red`、`move n1-label …`）；
  - 往 box 里加、删额外的子节点；
  - 整体删除 box。
- `ungroup` 一律拒绝（`canUngroup() = false`）。

## 备选方案

- **id 用随机后缀，或由用户指定**：随机后缀不可预测，用户没法直接 `set n1-rect …`；让用户指定又会让 `create` 的参数变长。放弃。
- **box 自己实现矩形和文字**：会复制内置图形的几何、序列化和显示规则，两边容易漂移。放弃。
- **部件被删除后自动重建，或者让 box 随之退化成 `g`**：都会让一条普通命令产生规范之外的副作用。直接拒绝最清楚。
- **允许摘走，读回时再降级**：内存里会存在不完整的 box。这违反"不得生成不完整的 box"。

## 后果

- 任何时刻，内存中的 box 都满足"两个必要部件存在、类型正确"。读回这条路径由 [ADR 0002](0002-readback-degradation.md) 保证。
- box 依赖 `rect` 和 `text` 类型已注册（缺省装配一定有）。未注册时，`create box` 报 `unknown shape type`。
- `set` 在 box 上的语义由 [ADR 0001](0001-attribute-handler-contract.md) 的处理器提供；处理器不覆盖的属性，仍按普通 `g` 的规则处理。

## 验证

- [plugins/shape-box/tests/BoxPlugin.test.ts](../../plugins/shape-box/tests/BoxPlugin.test.ts)：用测试替身代替上下文，验证子部件的创建参数、id 派生、不变量检查。
- [plugins/shape-box/tests/BoxSession.test.ts](../../plugins/shape-box/tests/BoxSession.test.ts)：id 冲突不留痕迹；`delete`、`addto`、`group` 拒绝摘走部件；可以编辑部件、增删额外子节点；`ungroup` 被拒绝。
- [tests/core/CompositeHooks.test.ts](../../tests/core/CompositeHooks.test.ts)：`createShape` 在 `activate` 之后仍可用，能看到之后注册的类型，参数校验与 `create` 一致。
