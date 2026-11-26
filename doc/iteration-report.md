# 迭代报告：Phase 1 → Phase 2

对比对象是 tag `final`（Phase 1 交付）和本次 Phase 2 的交付（tag `p2`）。文中的图和数字都由脚本从 git 历史生成：
- 依赖图：`node scripts/dependency-graph.mjs`，输出到 [doc/diagrams/](diagrams/)。
- 指标：`npm run metrics`，输出到 [docs/metrics/](../docs/metrics/)。

## 1. 架构对比

| | Phase 1（`final`） | Phase 2（`p2`） |
|---|---|---|
| 顶层划分 | `src/{model,commands,io,app,cli}` + `main.ts`，不分内核与插件 | **内核** `src/core`、**插件**（`src/builtin`、`plugins/*`）、**装配处**（`src/main.ts`、`src/host`） |
| 命令从哪来 | `CommandTable.standard()` 按名字列出 20 个处理器 | `CommandRegistry` 一开始为空；20 条内置命令由 `BuiltinCommandsPlugin` 注册，`stats`、`dir` 由各自的插件包注册 |
| 图形类型从哪来 | `ShapeFactory.withBuiltIns()` 里的 6 种 | `ShapeRegistry` 一开始为空；6 种内置图形由 `BuiltinShapesPlugin` 注册，`box` 由 `plugins/shape-box` 注册 |
| `set` 的语义 | 每种图形的白名单 | 先按特异性查 `AttributeHandler`，没有命中再用白名单；快照事务（[ADR 0001](adr/0001-attribute-handler-contract.md)） |
| 树的行尾 | 无 | `TreeDecorator`：`(box)`、`modified-star`，按装配顺序拼接 |
| 读回 | 只认 SVG 元素名 | 再按 `data-kind` 选 provider；不完整则降级，重复 id 则拒绝（[ADR 0002](adr/0002-readback-degradation.md)） |
| 装配 | `main.ts` 直接构造 | 方式 A：`CODE_PLUGINS`；方式 B：`plugins.config.json` + 加载器。两者共用 `PluginHost.install` 这一条路径（[ADR 0004](adr/0004-manifest-check-at-install.md)） |
| 依赖规则 | model ← commands / io ← app ← cli | 原有分层保留并移入 `src/core`；另加三条规则：插件只能用 `src/core/index.ts`、插件之间互不依赖、内核不依赖插件和装配处 |

### 模块依赖图

两张图都由同一个脚本从 import 关系生成。PlantUML 源文件是 [modules-phase1.puml](diagrams/modules-phase1.puml) 和 [modules-phase2.puml](diagrams/modules-phase2.puml)，下面的图片由它们渲染而来。

| Phase 1 | Phase 2 |
|---|---|
| ![Phase 1](diagrams/modules-phase1.png) | ![Phase 2](diagrams/modules-phase2.png) |

从图上能读出的变化：
- **命令表与界面层之间的环没有了。** Phase 1 里 `cli` 和 `cli/handlers` 互相依赖，22 对和 20 对文件级依赖，图中的红色回边就是它。原因是界面层要按名字认识每一个命令处理器。Phase 2 里，这些处理器变成了 `builtin/commands`，只依赖 `core/index`；`core/cli` 只认识 `Command` 接口。
- **插件只连到一个点。** 所有绿色的边（6 个插件包）都只指向 `core/index`，彼此之间没有边。
- **内核不知道外面有什么。** 内核模块没有任何边指向插件或装配处；脚本输出的 `kernel→non-kernel edges: 0` 就是这个检查。同样的约束也由 `npm run deps`（dependency-cruiser）在每次 `npm run check` 时检查。
- **一处没有变的地方。** `model` 和 `model/shape` 之间在模块级仍有一对回边：`NumberCodec` 放在 `model` 根目录，而 `Document` 依赖 `shape`。这在文件级没有环（dependency-cruiser 的 `no-circular` 通过），两个阶段都有，本次没有调整。

## 2. 指标

以下数字来自 [docs/metrics/README.md](../docs/metrics/README.md)，比较的是 `final` 与 `p2`；最终数字以打 tag 时重新生成的版本为准。

| 类别 | 代码行 final → p2 | 圈复杂度总和 final → p2 |
|---|---|---|
| 内核 | 2505 → 2407（−98） | 560 → 552（−8） |
| 装配处 | 16 → 269 | 5 → 81 |
| 插件 | 0 → 1057 | 0 → 234 |

- **内核变小了。** 两张名字清单（命令表、图形工厂）和 6 种图形、20 条命令都移出了内核。新增的插件机制（`PluginHost`、暂存区、四个注册表、`AttributeTarget`）基本抵消了移出的部分。
- **装配处的增量主要是配置加载器**：`PluginLoader` 的圈复杂度为 41，`PluginConfig` 为 17。它们集中处理四类失败、模块解析和配置校验，这些逻辑都没有放进内核。
- **插件的函数平均圈复杂度是 1.31**，内核是 1.62。插件大多是"注册 + 翻译"，没有复杂的分支。
- **测试**：从 228 条增加到 362 条。Phase 1 的 228 条全部保留，只改了 import 路径和装配方式，并且全部通过。

## 3. 节点记录

| 节点 | 主要提交 | 交付 |
|---|---|---|
| VSCode 实践 | `2c2b565`、`9e303b8`、`6979a62` | `[]` 文件标记、原生大纲、A.3 分析 |
| 框架可扩展 | `7fcf3c1`（纯移动）、`cd106a0`、`875801d`、`bec8f2d`、`89c383f` | 四个扩展点、`PluginHost`、内置插件化、Phase 1 会话逐字节回放、首次指标 |
| 命令插件完成 | `d3369ea`、`cc505ba`、`5fc31f2` | `stats`；`dir` 及其目录访问适配器、测试替身测试和真实临时目录测试 |
| 配置装配 | `fafb0a6`、`1f3f8dc`、`4dda382` | 加载器、`plugins.config.json`、`--assembly` 开关、双装配回放 |
| `box` 接入 | `def6d0b`（内核钩子）、`0cf8a69`（方式 A）、`e0064ea`（方式 B）、两次 merge、`d525385`、`4fe8512` | box 图形、`fill` / `label` 处理器、`(box)` 标签；两种装配方式各演示一次 |
| 标签完成 | `6d472a2`、`2685a67`、`b47af57` | `modified-star` 与 `(box)` 并存 |
| 收尾 | 本报告所在的提交 | ADR、依赖图、迭代报告，tag `p2` |

每个节点在提交前都跑过 `npm run check`（类型检查、依赖规则、全部测试）和会话回放，并单独核对过"内核与既有插件差异为 0"的判据。

## 4. 过程中发现并修正的问题

- **测试替身掩盖了内核缺口。** 测试替身 `fbox` 直接导入内置的 `Rect` / `Text` 来搭子部件，所以框架节点的测试都通过了。直到写真正的 `box` 才发现：插件既不能导入内核内部，也不能依赖别的插件，因此没有合法的办法创建子部件。补救是在接入 box 之前，单独提交 `PluginContext.createShape`（`def6d0b`），并让 `fbox` 也改用它，见 [ADR 0005](adr/0005-composite-parts.md)。教训：测试替身应当和真实插件遵守同样的依赖规则。
- **dirty 语义改过一次。** 最初选了"执行过编辑命令"。分析发现这需要内核新增"每次编辑"的通知，而且和"保存会不会改变文件"这个直觉不符，于是改为按内容比较，内核改动为 0。见 [ADR 0003](adr/0003-modified-star-semantics.md)。
- **两个演示提交单独检出时，有一条测试失败。** 方式 A 和方式 B 的提交各自只改一份插件清单，所以单独检出时，两份清单不一致，"双装配一致性"的 e2e 用例会失败。这是"一次只改一边"的演示本身带来的，合并后恢复。已在 README B.6 节说明。
- **一条状态机测试用例写错了。** 原本想测"撤销越过保存点"，但 Phase 1 在 `save` 时会清空 undo 历史，这条路径根本走不到。用例已改为验证"不能越过"。
- **测试环境的问题。** 从 Git Bash 运行时，盘符是大写的 `D:`，导致 vitest 加载了两份自身，全部用例都失败；改从 PowerShell 运行即可。会话回放和 e2e 测试都在临时工作目录中进行，日志写在该目录之外，避免日志文件改变 `dir` 的输出。

## 5. 已知局限

- `front` / `back` 只改变兄弟顺序，`modified-star` 只在标题行体现，看不出是哪个节点（ADR 0003）。
- 插件的 `activate` 必须是同步的（ADR 0004）。
- 插件包的 `main` 直接指向 TypeScript 源码，所以运行依赖 `tsx`。`npm run build` 产出的 `dist` 不能直接按包名加载插件。
- 依赖图的 PNG 由 PlantUML 源文件渲染而来，不是脚本自动产出的。源文件的内容一旦变化，就需要重新渲染；`doc/diagrams/` 里的 SVG 预览由脚本直接生成，可以作为备用。
