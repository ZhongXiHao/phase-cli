# ADR 0002：复合图形的读回——不完整则降级，重复 id 则拒绝

- 状态：已采纳
- 相关代码：
  - [SvgParser](../../src/core/io/SvgParser.ts)：`build()`、`degrade()`
  - [ShapeRegistry.readerFor](../../src/core/model/extension/ShapeRegistry.ts)
  - `ShapeProvider.checkReadback`，box 中的实现为 [Box.problem](../../plugins/shape-box/src/Box.ts)

## 背景

box 序列化为 `<g id="n1" data-kind="box">` + `<rect id="n1-rect">` + `<text id="n1-label">`。读回时有三种异常：
1. 没有装 box 插件；
2. 装了插件，但必要子部件缺失或类型不对（文件被手工改过）；
3. 文件里有重复 id。

规范要求：不得生成不完整的 box；读入失败时保留原文档；重复 id 必须拒绝整个读入。

## 决策

| 情况 | 处理 | 输出 |
|---|---|---|
| 有 `data-kind`，但没有插件提供该类型 | 按普通 `<g>` 读入 | `warning: no plugin for data-kind="box" on <g id="n1">; read as plain <g>` |
| 有插件，但 `checkReadback` 报告问题（缺部件、类型不对） | 按普通 `<g>` 读入，子元素照常保留 | `warning: box n1 is missing part n1-label; read <g id="n1"> as plain <g>`，或 `… part n1-rect is a circle, expected rect …` |
| 任意位置出现重复 id | **拒绝整个读入**，当前文档不变 | `error: id already exists: <id>` |

- 选哪个 provider 由内核决定（`readerFor(elementName, dataKind)`）：
  - 某个 provider 的类型名等于 `data-kind`，且元素名匹配，就用它；
  - 否则用类型名等于元素名的普通 provider。
- 内核里没有任何"box"字样。
- 降级只把这一个节点换成普通 `g`，它的子元素和文档的其余部分不受影响。

## 备选方案

- **缺部件时拒绝整个读入**：一个被手改坏的节点就会让整份文件打不开，而这份文件作为普通 SVG 完全合法。按"功能不损、语义降级"的思路，降级更有用。放弃。
- **缺部件时自动补齐**：会凭空改变用户的文件内容，而且补什么（颜色、标题）没有依据。放弃。
- **重复 id 也降级处理（比如重命名）**：id 是全局唯一的，所有命令都按 id 寻址。重命名会让命令作用到错误的节点。规范也明确要求拒绝。

## 后果

- 读回结果里永远不会有不变量被破坏的 box，所以后续命令可以放心依赖"box 一定有两个部件"。
- 降级后的 `g` 是普通容器：可以 `ungroup`，`set label` 报 unknown attribute。用户可以通过警告知道发生了什么。
- 同一份文件，装不装插件读出的类型不同。这是插件化本身的性质。

## 验证

- [tests/core/CompositeHooks.test.ts](../../tests/core/CompositeHooks.test.ts)：用测试替身 `fbox` 验证内核行为。
- [plugins/shape-box/tests/BoxSession.test.ts](../../plugins/shape-box/tests/BoxSession.test.ts) 的 "serialization and read-back" 一组：
  - 读回还原为 box；
  - 没装插件时降级；
  - 缺部件；
  - 部件类型错误；
  - 重复 id 拒绝读入并保留原文档。
