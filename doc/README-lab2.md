# SVG Editor — Lab1 Phase 2

> 本文档先覆盖第一部分（VSCode 插件实践，A.1–A.3）；第二部分（CLI 插件式重构）完成后补充。

## 第一部分：VSCode 插件实践

扩展位于 [`vscode-svg/svg-helper/`](../vscode-svg/svg-helper/)，与 CLI 源码分开存放，有自己的 `package.json`、构建和测试。根目录的 `vitest.config.ts` 排除了这个目录，CLI 的 `npm test` 不会运行扩展的测试。

### A.0 安装与启动

**环境：**VSCode ≥ 1.146（`package.json` 的 `engines.vscode`）；开发时使用 Node 24。

```bash
cd vscode-svg/svg-helper
npm install
npm run compile        # tsc → out/
```

**启动演示**：用 VSCode 打开 `vscode-svg/svg-helper/` 文件夹，按 F5（配置见 [`.vscode/launch.json`](../vscode-svg/svg-helper/.vscode/launch.json)）。VSCode 会编译扩展，然后打开一个"扩展开发宿主"窗口，窗口中直接打开示例目录 [`examples/`](../vscode-svg/svg-helper/examples/)：

| 示例 | 用途 |
|---|---|
| `demo.svg` | 嵌套分组、有 id 和无 id 的元素；其中 `rect#start` 在第 3 行 |
| `broken.svg` | 第 3 行 `<rect` 没有闭合，属于不完整 XML |
| `notes.txt` | 普通文件，不应出现标记 |
| `assets.svg/` | 名字以 `.svg` 结尾的目录，不应出现标记 |
| `.vscode/settings.json` | 把 `*.svg` 设为默认用文本编辑器打开。不加这项时，本机 VSCode 会用图片预览打开 `.svg`，大纲提示"活动编辑器无法提供大纲信息" |

**运行测试**：

```bash
npm run test:unit      # 只跑解析器单元测试（纯 Node + mocha，不需要 VSCode）
npm test               # 在 VSCode 扩展宿主中跑全部测试（会下载一份测试用 VSCode）
# 下载不了时，用本机已安装的 VSCode：
VSCODE_EXE="<VSCode 安装目录>/Code.exe" npm test
```

### A.1 / A.2 效果

![SVG 文件标记与大纲定位](assets/svg-outline.png)

*图 1：Explorer 中 `broken.svg`、`demo.svg` 右侧显示 `[]`；目录 `assets.svg`、文件 `notes.txt` 和 `README.md` 没有标记，文件名不变。左下方大纲展示 `demo.svg` 的嵌套层级；无 id 的元素显示为 `text`、`circle`。选中大纲节点 `g#arrows` 后，编辑器定位到第 5–8 行对应的源码。*

![不完整 XML 时大纲为空](assets/broken-svg.png)

*图 2：`broken.svg` 第 3 行 `<rect` 没有闭合，大纲显示"在文档中找不到符号"；扩展没有报错，状态栏也没有异常。补上 `/>` 后大纲恢复。*

### A.3.1 VSCode 与插件的职责，以及注册与调用的过程

| | VSCode（宿主 / 框架） | 插件 |
|---|---|---|
| 生命周期 | 读取 `package.json` 清单，在 `activationEvents` 发生时加载插件并调用 `activate`；停用时释放 `subscriptions` 中的对象 | 在 `activate` 中注册能力，把返回的 `Disposable` 交给 `context.subscriptions` |
| 文件标记 | 渲染 Explorer；对每个可见条目（文件和目录）询问所有已注册的 `FileDecorationProvider`；合并结果后显示（图 1 中 git 的 `U` 与本插件的 `[]` 合并显示为 `U, []`） | `SvgBadgeProvider.provideFileDecoration(uri)`：判断是否为 `.svg` **文件**，是则返回 `FileDecoration('[]')`，否则返回 `undefined` |
| 大纲 | 维护文本文档；打开或编辑后调用匹配选择器的 `DocumentSymbolProvider`；渲染大纲、处理点击跳转、跟随光标、刷新 | `SvgOutlineProvider.provideDocumentSymbols(document)`：把源码解析成 `DocumentSymbol` 树；不完整时返回 `[]` |
| 插件不做的事 | — | 不监听编辑事件、不操作界面、不改文件名，也不读写文件内容 |

调用过程（代码见 [`extension.ts`](../vscode-svg/svg-helper/src/extension.ts)）：

![插件激活、注册与回调的时序图](assets/vscode-activation-sequence.svg)

*图 3：实线箭头是调用，虚线箭头是返回值；黄色便签是 VSCode 或插件内部的处理。阶段 ① 是插件调用 VSCode 的注册 API；从阶段 ② 开始，所有调用都由 VSCode 发起。*

这是典型的控制反转：插件把实现了约定接口的对象交给框架，何时调用、调用几次、结果如何呈现都由框架决定。插件依赖的是 VSCode 公开的接口（`vscode.d.ts`），不依赖 VSCode 的内部实现。

### A.3.2 文件装饰与 Decorator、Adapter 模式

#### 涉及的接口、对象与调用关系

![插件的接口、对象与调用关系](assets/vscode-extension-classes.svg)

*图 4：上半部分是 VSCode 提供的接口与数据类型，下半部分是插件的类。两个 provider 各自实现一个 VSCode 接口；`SvgOutlineProvider` 通过组合持有不依赖 vscode 的 `SvgOutlineParser`。紫色标注是下文 Adapter 模式中的角色。*

#### 与经典 Decorator 的对应和差异

经典 Decorator 的结构是：`Decorator` 与被装饰的 `Component` 实现同一接口，装饰器持有被装饰对象，并转发调用，在转发前后附加职责；多个装饰器可以层层嵌套。

| 角色 | 经典 Decorator | VSCode 文件装饰 |
|---|---|---|
| Component | 被装饰对象的接口 | Explorer 中的一个条目（资源标签）。插件看不到它的类型，只拿到 `Uri` |
| ConcreteComponent | 被装饰的对象 | 某个文件条目，例如 `demo.svg` |
| Decorator | 实现 Component 接口、持有并包装它 | `SvgBadgeProvider` 不实现条目的接口，不持有条目，也不转发任何调用；它只根据 `Uri` 返回一个值对象 `FileDecoration` |
| 叠加方式 | 对象嵌套：`new A(new B(component))`，顺序由组装者决定 | 由 VSCode 的装饰服务收集所有 provider 的结果并合并（图 1 中的 `U, []`）；顺序和冲突处理由框架决定，插件之间互不感知 |

**一致之处在于意图**：不修改原对象（文件名、文件内容都没变），在外部为它附加信息，并且可以叠加多个；去掉插件后原对象不受影响。

**差异在于结构**：
1. 没有共同接口，也没有包装链。"被装饰对象"与"装饰"之间的组合不是插件做的，而是由框架在渲染时完成。
2. 装饰器提供的是数据（`badge`、`tooltip`、`color`），不是行为：插件只能附加信息，不能改变条目本身的行为。经典 Decorator 可以在转发前后改写行为，甚至拦截调用。
3. 刷新由 `onDidChangeFileDecorations` 事件驱动，这一点更接近 Observer。本插件的标记只取决于文件名和类型，所以没有实现这个事件。

#### 与 Adapter 模式的对应

| Adapter 角色 | 文件标记 | 大纲 |
|---|---|---|
| Client | VSCode 的 Explorer | VSCode 的大纲视图 |
| Target（客户期望的接口） | `vscode.FileDecorationProvider` | `vscode.DocumentSymbolProvider` |
| Adaptee（已有的、接口不兼容的功能） | 是不是 SVG 文件的判断，加上 `vscode.FileSystem.stat` | [`SvgOutlineParser`](../vscode-svg/svg-helper/src/outline/SvgOutlineParser.ts)：输入字符串，输出 `OutlineResult` / `OutlineNode`，使用 UTF-16 偏移，不认识 vscode |
| Adapter | `SvgBadgeProvider` | [`SvgOutlineProvider`](../vscode-svg/svg-helper/src/SvgOutlineProvider.ts)（对象适配器：通过组合持有 parser，构造时注入） |

`SvgOutlineProvider` 做的都是"接口转换"：

- `TextDocument` → `getText()` 得到字符串；
- 字符偏移 → `document.positionAt()` 得到 `Position` / `Range`；
- `OutlineNode` → `DocumentSymbol`，`label` 对应 `name`，标签名对应 `SymbolKind`；
- `{ ok: false }` → `[]`。

它自己不做 XML 解析。

**与经典 Adapter 的差异**：经典场景里，Adaptee 是事先存在、无法修改的类。这里的 `SvgOutlineParser` 是有意写成不依赖 vscode 的，好让核心逻辑可以在纯 Node 中单测（25 条单元测试不需要启动 VSCode），也能被别的宿主复用。因此适配器在这里是一种刻意的分层（端口与适配器），而不是事后的补救。文件标记一侧要转换的东西很少，`SvgBadgeProvider` 更像是对 Target 接口的直接实现，适配器的意味较弱。第二部分 `dir` 命令通过目录访问接口使用文件系统，也是同一思路：命令依赖自己定义的接口，由适配器对接 Node 的 `fs`。

### A.3.3 Phase 1 解析、模型、遍历代码的复用评估

结论：Phase 1 的解析与模型不能直接复用于大纲；遍历方式和命名约定可以借鉴；文件系统抽象这次用不上。 根本原因是两者的目标不同：Phase 1 的 `SvgParser` 和 `Document` 服务于**编辑模型**，读入后要规范化成可编辑的图形对象；大纲服务于**源码视图**，要如实反映源码，并且保留位置。

| Phase 1 模块 | 能否复用 | 理由 |
|---|---|---|
| [`SvgParser`](../src/core/io/SvgParser.ts) | 否 | ① 产出的 `Document` / `Shape` 不保留源码位置，大纲没法定位；② 不认识的元素（`defs`、`path`、`style` 等）在 `build()` 里整棵子树跳过，大纲会缺节点；③ 缺 id 的元素会被 `freshId()` 自动补 id（如 `text1`），大纲会显示源码里根本不存在的 `text#text1`，而题目要求这种情况只显示 `text`；④ XML 不合法时 `parseXml()` 抛出 `InvalidSvgError`。这一点虽然与大纲"不完整就清空"的策略相容，但它还会检查重复 id、只接受六种图形，对大纲来说过严 |
| `@xmldom/xmldom`（Phase 1 的依赖） | 部分 | 开启 locator 后，元素能带上 `lineNumber` / `columnNumber`，但只有开始位置，没有结束位置，大纲的 `range` 需要另外计算；它的错误恢复行为也不容易精确控制。所以 A.2 改为自写约 200 行的扫描器 |
| [`Document`](../src/core/model/Document.ts)、`Shape` 层次、`ShapeFactory` | 否 | 只覆盖六种图形；`Shape` 不记录源码区间；构造时就校验几何参数，半截内容建不出对象 |
| [`ShapeView.label()`](../src/core/model/shape/ShapeView.ts) 的命名约定 | 借鉴 | Phase 1 就用 `rect#r1` 表示有 id 的节点，`OutlineNode.label` 沿用了"`标签名#id`"的格式。但 Phase 1 每个图形都有 id，没有"无 id 只显示标签名"这个分支 |
| [`TreeRenderer.walk()`](../src/core/cli/TreeRenderer.ts) 的深度优先递归 | 借鉴 | 遍历方式相同（按子节点顺序递归）。`SvgOutlineProvider.toSymbol()` 也是同样的递归，只是输出由"带前缀的文本行"换成了 `DocumentSymbol.children` |
| `FileSystem` / `NodeFileSystem` | 不需要 | 文本由 VSCode 的 `TextDocument` 提供，判断文件类型用的是 VSCode 自己的 `workspace.fs` |

## 第二部分：CLI 插件式重构

> 进度：节点「标签完成」。ADR、依赖图与迭代报告在收尾节点补充。

### B.0 目录与三类代码

```text
src/
├── core/        内核：只依赖自己；对插件公开的 API 只有 src/core/index.ts
│   ├── model/     领域模型；model/extension/ 是 ShapeProvider、AttributeHandler 两个扩展点及其注册表
│   ├── edits/     可撤销的编辑（EditCommand + History；Phase 1 的 commands/ 改名而来）
│   ├── io/        SVG 序列化 / 读回（读回经 ShapeRegistry 选 provider）
│   ├── app/       Editor 门面、DocumentListener
│   ├── cli/       Command、TreeDecorator 两个扩展点及其注册表；Interpreter、Repl、TreeRenderer
│   └── plugin/    Plugin、PluginContext、PluginHost（唯一的注册与校验路径）
├── builtin/     内置插件：shapes/（rect circle ellipse line text g）、commands/（Phase 1 的 20 条命令）
├── host/        装配处：Application（PluginHost + 内置插件 + Editor/Repl）、PluginLoader 与 PluginConfig（方式 B）
└── main.ts      组合根：方式 A 的插件清单 CODE_PLUGINS，以及选择装配方式的启动参数
plugins.config.json  方式 B 的插件清单
plugins/         可选插件包，每个包有自己的 package.json（含 contributes）、src/、tests/
├── command-stats/   stats 命令
├── command-dir/     dir 命令与目录访问适配器
├── shape-box/       box 图形、box 的 fill / label 处理器、(box) 标签
└── tree-star/       modified-star 标签
```

依赖规则由 `npm run deps`（dependency-cruiser）检查：内核不得依赖 `src/builtin`、`src/host`、`plugins`；插件只能导入 `src/core/index.ts`，彼此之间互不依赖；内核内部仍按 model ← edits / io ← app ← cli ← plugin 单向分层。

**内核不按名字枚举**：Phase 1 的两处名字分派（`CommandTable.standard()` 里的命令清单、`ShapeFactory.withBuiltIns()` 里的图形清单）都已删除。`CommandRegistry` 与 `ShapeRegistry` 新建时为空，内容全部由插件经 `PluginHost.install` 注册，内置的 20 条命令与 6 种图形也不例外（`BuiltinCommandsPlugin`、`BuiltinShapesPlugin`）。

### B.1 扩展点清单

| | `ShapeProvider` | `Command` | `TreeDecorator` | `AttributeHandler` |
|---|---|---|---|---|
| 定义 | [model/extension/ShapeProvider.ts](../src/core/model/extension/ShapeProvider.ts) | [cli/Command.ts](../src/core/cli/Command.ts) | [cli/TreeDecorator.ts](../src/core/cli/TreeDecorator.ts) | [model/extension/AttributeHandler.ts](../src/core/model/extension/AttributeHandler.ts) |
| 职责 | 一种图形类型：`create` 的参数解析与构造（`create`）、读回（`fromElement`）、读回后的不变量校验（`checkReadback`） | 一条命令：命令名、用法、help 文案、执行（`run`） | 结构树每行行尾的一个标签（`decorate`） | 某些属性在某类图形上的领域语义（`apply`），带作用范围 `scope` |
| 注册表 | `ShapeRegistry` | `CommandRegistry` | `TreeDecoratorRegistry` | `AttributeHandlerRegistry` |
| 内核调用处 | `ShapeRegistry.create()` ← `CreateShapeEdit.execute()`；`ShapeRegistry.readerFor()`、`provider.fromElement()`、`provider.checkReadback()` ← `SvgParser.build()` | `CommandRegistry.dispatch()` ← `Interpreter.run()` | `TreeRenderer.labelsFor()` ← `renderDocument()` / `renderSubtree()` / `walk()` | `AttributeHandlerRegistry.resolve()` 与 `handler.apply()` ← `SetAttributeEdit.execute()` |
| 已有实现 | `ShapeSpec`（便捷实现）× 6：`BuiltinShapesPlugin` 中的 rect circle ellipse line text g；可选：`BoxProvider`（`plugins/shape-box`） | `ArgCountCommand`（便捷基类）× 20：`BuiltinCommandsPlugin`；可选：`StatsCommand`（`plugins/command-stats`）、`DirCommand`（`plugins/command-dir`） | `BoxTypeLabel`（`(box)`，`plugins/shape-box`）、`ModifiedStar`（`*`，`plugins/tree-star`） | `BoxAttributes`（box 的 `fill` / `label`，`plugins/shape-box`） |
| 不装可选扩展时 | 只有六种图形；`create box` 报 `unknown shape type: box (is the plugin loaded?)`；读到 `data-kind="box"` 降级为普通 `g` 并警告 | 只有 Phase 1 的 20 条命令；`stats` / `dir` 报 unknown command | 没有标签，`tree` 输出与 Phase 1 逐字节相同 | `set` 完全按 Phase 1 白名单规则 |
| 违反契约时 | 类型名重复：安装时 `duplicate registration: shapes/<type>`；`create` 抛领域错误 → `error: <message>`，其他异常 → `error: internal: …`，文档不变；新子树内任一 id 冲突 → `id already exists`，整条命令不留痕迹；`checkReadback` 不通过 → 降级为普通元素并 `warning:` | 命令名重复：`duplicate registration: commands/<name>`；`run` 抛领域错误 → `error: <message>`，其他异常 → `error: internal: …`，会话继续 | 名字重复：`duplicate registration: decorators/<name>`；`decorate` 抛异常 → 本次 `tree` 输出 `error: internal: …`，文档不变 | 名字重复：`duplicate registration: attributes/<name>`；与已注册处理器同属性、同特异性、范围重叠 → 安装时 `attribute handler conflict: …`；`apply` 抛错或越出目标子树 → 恢复快照、报错、不入 undo 栈、不转入白名单规则 |

插件机制本身（[plugin/](../src/core/plugin/)）：

| | 说明 |
|---|---|
| `Plugin` | `name` + `activate(context)`；只做注册 |
| `PluginContext` | 四个 `register*` + `addDocumentListener` + `options` + `shapeTypes()` + `createShape(type, id, args)` |
| `PluginHost.install(plugin, { options, manifest })` | 两种装配方式共用的唯一路径：暂存 → `activate` → 查重 → 处理器冲突 → 清单比较（给出时）→ 整体提交。任何一步失败抛 `PluginInstallError`，该插件的暂存注册全部丢弃，已安装插件不受影响 |
| 失败信息 | `plugin failed to activate: <name> (<reason>)`、`duplicate registration: <category>/<name>`、`attribute handler conflict: …`、`plugin manifest mismatch: <name> (declared: …, registered: …)` |

### B.2 为复合图形预留的内核钩子

`box` 接入时内核改动必须为 0，因此本节点就把它需要的钩子全部放进内核，并用测试替身 `fbox`（[tests/support/FakeBoxPlugin.ts](../tests/support/FakeBoxPlugin.ts)，只使用 `src/core/index.ts`）逐项验证（[tests/core/CompositeHooks.test.ts](../tests/core/CompositeHooks.test.ts)）。

其中 `createShape` 是在接入 `box` 之前、单独一次内核提交里补上的。原先 `fbox` 直接导入内置插件的 `Rect`、`Text` 类来搭子部件，测试能通过；但真正的插件既不能导入内核内部文件，也不能依赖别的插件，所以这个缺口在动手写 `box` 时才暴露。补上之后，`fbox` 也改为经由 `createShape` 创建子部件，不再导入任何内置插件。

| 需要 | 内核钩子 |
|---|---|
| 树显示 `g#n1`，命令反馈显示 `box#n1` | `ShapeView.tag`（元素名）与 `kind`（类型名）分开；序列化与树按 `tag`，`label()` 按 `kind` |
| 创建反馈 `box#n1 created (g#n1 + rect#n1-rect + text#n1-label)` | `Shape.compositionNote()` |
| 用已注册的 rect / text 类型搭子部件，而不依赖提供它们的插件 | `PluginContext.createShape(type, id, args)` → `ShapeRegistry.create()` |
| 创建前检查整棵新子树的 id | `Document.assertSubtreeIdsFree()` ← `CreateShapeEdit` |
| `data-kind` 读回、未装插件时降级 | `ShapeProvider.type / elementName` + `ShapeRegistry.readerFor(elementName, dataKind)` |
| 缺子部件时不生成不完整的 box | `ShapeProvider.checkReadback()` + `SvgParser.degrade()` |
| 不能用 `delete` / `addto` / `group` 摘走必要子部件 | `Shape.assertDetachable(child)` ← `DeleteShapeEdit`、`AddToEdit`、`GroupEdit` |
| `ungroup` 拒绝 | Phase 1 已有的 `Shape.canUngroup()` |
| `fill` / `label` 的领域语义 | `AttributeHandler` + `AttributeTarget` |
| `(box)` 标签 | `TreeDecorator` |
| `modified-star` 需要知道"打开 / 保存" | `DocumentListener`（`PluginContext.addDocumentListener`） |

### B.3 兼容性验证

- Phase 1 的 228 条测试全部保留并通过（只改了 import 路径与构造方式：`tests/support/TestKernel.ts` 用内置插件装配）。
- 会话回放：`npm run transcripts -- final` 在 tag `final` 的工作树与当前版本（`--builtin-only`）上分别回放 [doc/transcript/cli-1.txt](transcript/cli-1.txt)（§6 会话 + help + 几条错误路径）与 [cli-1-flowchart.txt](transcript/cli-1-flowchart.txt)（§6.1 版本 A），两次输出逐字节相同。预期输出存于 [doc/transcript/expected/](transcript/expected/)。

### B.4 命令插件：`stats` 与 `dir`

两条命令各在一个独立的插件包里，只经 `src/core/index.ts` 使用内核，与内置命令表（`src/builtin/commands`）互不依赖。组合根 [src/main.ts](../src/main.ts) 的 `CODE_PLUGINS` 列出了二者（方式 A）；`--builtin-only` 不装它们，此时两条命令报 `error: unknown command: <name> (type 'help' for commands)`。装上后它们按注册顺序排在 `help` 末尾。

| 包 | 插件类（默认导出） | 注册 | 测试 |
|---|---|---|---|
| [plugins/command-stats](../plugins/command-stats/) | `StatsPlugin` | 命令 `stats` | [StatsCommand.test.ts](../plugins/command-stats/tests/StatsCommand.test.ts) |
| [plugins/command-dir](../plugins/command-dir/) | `DirPlugin` | 命令 `dir` | [DirCommand.test.ts](../plugins/command-dir/tests/DirCommand.test.ts)（测试替身）、[NodeDirectoryReader.test.ts](../plugins/command-dir/tests/NodeDirectoryReader.test.ts)（真实临时目录） |

**`stats`**：从画布子节点起深度优先遍历，按 `ShapeView.isContainer` 区分容器和叶子，不按类型名判断，所以 `box` 接入后无需修改就会计入 containers，内部叶子照常计数（已用测试替身 `fbox` 验证）。命令只读 `documentView()`，不经过 Editor 的编辑方法，因此不进入 undo 栈。没有文档时与 `tree` 一样报 `no document`。

**`dir`**：目录访问用适配器模式。

| 适配器模式角色 | 本实现 | 职责 |
|---|---|---|
| Target（客户需要的接口） | [`DirectoryReader`](../plugins/command-dir/src/DirectoryReader.ts) | `list(path): DirectoryEntry[]`，返回直接子项（不含 `.`、`..`），失败抛 `DirectoryReadError` |
| Client | [`DirCommand`](../plugins/command-dir/src/DirCommand.ts) | 只认识 `DirectoryReader`：分组、排序、格式化、空目录提示 |
| Adapter | [`NodeDirectoryReader`](../plugins/command-dir/src/NodeDirectoryReader.ts) | 把 Adaptee 的接口和数据转成 Target：`Dirent` → `DirectoryEntry`；`ENOENT` / `EACCES` / `ENOTDIR` 等系统错误 → `DirectoryReadError`（`error: cannot read directory: <path>`） |
| Adaptee | Node 的 `fs.readdirSync(path, { withFileTypes: true })` | 真实文件系统 |
| 测试替身 | [`FakeDirectoryReader`](../plugins/command-dir/tests/support/FakeDirectoryReader.ts) | 内存目录表，实现同一 Target 接口 |

`DirPlugin` 的构造参数（reader、工作目录）缺省为 `NodeDirectoryReader` 与 `process.cwd()`。代码装配和配置装配都用无参构造，因此得到同一个命令实现和同一个目录访问接口；只有测试会传入替身或临时目录。

约定：
- 工作目录取 `process.cwd()`，即启动 CLI 的目录。`read` / `save` 不改变它，`dir` 也不读当前 SVG 所在的目录（有测试）。
- 排序：先目录（`[DIR]`），后文件（`[FILE]`），然后是符号链接（`[LINK]`），最后是其他特殊项（`[OTHER]`，如 FIFO、设备文件）。组内按名称的 UTF-16 码元升序排列，与区域设置和 `readdir` 返回的顺序无关。
- 符号链接（Windows 上包括 junction）一律显示为 `[LINK]`，不跟随其目标，也不判断目标是目录还是文件。
- 标记统一补齐到 6 个字符再加一个空格，所以 `[DIR]` 后有两个空格，`[FILE]` 和 `[LINK]` 后有一个。
- `dir` 不接触 `CommandContext.editor`：没有文档时可用；成功或失败都不改变文档、dirty 状态和 undo/redo 历史，也不会解除 `save` 之后的撤销限制（均有测试）。

### B.5 两种装配方式与配置加载器

两种方式最后都调用同一个 `PluginHost.install(plugin, { options, manifest })`，暂存、激活、查重、冲突检查、清单比较和失败回滚都在这里完成（见 B.1）。两者的差别只在最外层：由谁实例化插件，由谁决定装哪些插件。

| | 方式 A：改代码 | 方式 B：改配置（缺省） |
|---|---|---|
| 插件清单 | [src/main.ts](../src/main.ts) 的 `CODE_PLUGINS` | 仓库根的 [plugins.config.json](../plugins.config.json) |
| 谁实例化 | 组合根 `new XxxPlugin()` | [`PluginLoader`](../src/host/PluginLoader.ts)：按模块名动态导入，取默认导出 |
| options | `CODE_PLUGINS` 项的 `options` | 配置项的 `options`，原样交给 `PluginContext.options` |
| 清单比较 | 不比较（`manifest` 省略，靠类型检查） | 用插件包 `package.json` 的 `contributes` 比较 |
| 启动 | `npm run cli -- --assembly=code` | `npm run cli`，或 `--assembly=config`、`--config=<path>` |

`--builtin-only` 两种都不装，只保留 Phase 1 的内置命令和图形。目前两份清单列的是同样的插件（stats、dir），因此两种方式启动后行为相同。

**配置格式**：

```json
{
  "plugins": [
    { "module": "@svgframe/plugin-command-stats" },
    { "module": "./plugins/command-dir", "options": {}, "enabled": true }
  ]
}
```

- `module`（必填，非空字符串）：
  - 以 `./`、`../` 开头的按配置文件所在目录解析，与当前工作目录无关。
  - 其余按 Node 的模块解析规则解析，起点同样是配置文件所在目录。
  - 两种写法都交给 `createRequire(<配置文件>).resolve()`，加载器里没有任何插件名。
  - 根 `package.json` 用 npm workspaces（`"workspaces": ["plugins/*"]`）把 `plugins/*` 链接为 `node_modules/@svgframe/*`，所以包名写法可以直接用。
- `options`（可选，对象，缺省 `{}`）：原样交给插件。
- `enabled`（可选，布尔，缺省 `true`）：为 `false` 时完全跳过，连模块也不解析。
- 未知键忽略。

**加载流程**：按数组顺序逐项处理：解析模块 → `import()` → 取默认导出（插件类以无参构造实例化，也可以直接导出插件对象）→ 从模块文件向上找最近的 `package.json`，读出其中的 `contributes`（缺省为空）→ `install`。

**失败处理**：每种失败都只打印一行 `error: …`，然后继续处理下一项，主程序不退出。

| 失败 | 输出 | 判断方式 |
|---|---|---|
| 模块找不到 | `error: plugin not found: <module>` | 只有模块解析失败才算这一类 |
| 没有默认导出 | `error: plugin has no default export: <module>` | 模块里 `default` 为 `undefined` |
| `contributes` 与实际注册不一致 | `error: plugin manifest mismatch: <name> (declared: …, registered: …)` | `PluginHost` 按类别比较名称集合 |
| `activate` 抛错 | `error: plugin failed to activate: <name> (<reason>)` | `PluginHost` 报出 |
| 注册名重复（与内置或之前的插件） | `error: duplicate registration: <category>/<name>` | `PluginHost` 报出 |
| 模块存在，但求值失败或它的依赖缺失 | `error: plugin failed to load: <module> (<reason>)` | 解析已经成功，所以不会误报为"找不到" |
| 默认导出不是插件，或 `contributes` 格式错误 | `error: plugin failed to load: <module> (…)` | |
| 配置语法或结构不合法 | `error: invalid plugin config` | 整份配置先全部校验，任何一处不合法就一个插件也不装，只用内置能力启动 |
| 配置文件不存在 | （无输出） | 视为没有可选插件 |

清单不一致、激活失败、重复注册这三种情况下，该插件的全部暂存注册都会撤销；已经装好的插件保留，后面的插件继续加载。这些错误行在横幅之前打印。

**测试**：
- [tests/host/PluginLoader.test.ts](../tests/host/PluginLoader.test.ts)（21 条）：在临时目录里写出配置和纯 JS 的插件包，逐条覆盖上表的每一行，以及顺序、`options` 传递、`enabled: false`、相对路径与包名两种写法、回滚。
- [tests/e2e/Cli.test.ts](../tests/e2e/Cli.test.ts)：真实启动进程，检查各个启动参数和配置错误时的输出。
- 双装配一致性有两处：
  - `npm run transcripts -- assembly`：在只含固定文件的临时目录里，用 `--assembly=code` 和 `--assembly=config` 分别回放 [doc/transcript/cli-2-commands.txt](transcript/cli-2-commands.txt)，日志写在该目录之外，比较结果逐字节相同。
  - e2e 测试在同一个固定目录里做同样的比较。

### B.6 图形插件 `box`

[plugins/shape-box](../plugins/shape-box/)（`@svgframe/plugin-shape-box`）只经 `src/core/index.ts` 使用内核，向三个扩展点各注册一项，与 `package.json` 的 `contributes` 一致：

| 扩展点 | 实现 | 作用 |
|---|---|---|
| `ShapeProvider` | [`BoxProvider`](../plugins/shape-box/src/BoxProvider.ts) → [`Box`](../plugins/shape-box/src/Box.ts)（继承 `Group`） | `create box <id> <x> <y> <w> <h> "<label>"`；读回 `<g data-kind="box">` |
| `AttributeHandler` | [`BoxAttributes`](../plugins/shape-box/src/BoxAttributes.ts)，作用范围 `TypeScope('box')` | `fill` 只改 `<id>-rect`；`label` 改写 `<id>-label` 的文本 |
| `TreeDecorator` | [`BoxTypeLabel`](../plugins/shape-box/src/BoxTypeLabel.ts) | box 行尾追加 `(box)`，无状态 |

`options.fill`（可选，非空字符串）是新建 box 的框体颜色，缺省为 `#4a90d9`；不合法时 `activate` 抛错，表现为 `plugin failed to activate`。

**取舍**（ADR 节点会整理成正式记录）：
- **子部件**：
  - id 由 `<id>-rect`、`<id>-label` 派生，见 `Box.partIds`。
  - 两个部件经 `createShape('rect' | 'text', …)` 创建，参数校验沿用 rect / text 自己的规则。
  - 标题位于 `(x + 20, y + h/2 + 5)`，与 Phase 1 §4.4 的示例一致。
- **id 冲突**：创建前由内核检查整棵新子树的 id，有冲突则整条命令失败，不留下任何节点。
- **必要子部件**：`delete`、`addto`、`group` 试图摘走 `<id>-rect` 或 `<id>-label` 时一律拒绝，报 `cannot detach <part>: required part of box <id>`。
  - 直接编辑子部件（例如 `set n1-rect stroke red`）仍然允许。
  - 往 box 里追加、删除额外子节点也允许。
  - `ungroup` 拒绝。
- **`fill` 的语义**：普通 `g` 的 `set fill` 会递归改所有子节点；box 的处理器只改框体，标题和额外子节点不受影响。处理器覆盖不到的属性（如 `stroke`）仍按 Phase 1 的 `g` 规则处理。
- **读回**：带 `data-kind="box"` 的元素按以下规则处理：
  - 装了插件：还原为 box。
  - 没装插件：降级为普通 `g`，并给出警告。
  - 缺少必要子部件，或子部件类型不对：用 `warning: box n1 is missing part …` 或 `… part n1-rect is a circle, expected rect` 警告，并降级为普通 `g`，不会生成不完整的 box。
  - 重复 id 违反全局唯一性，整个读入被拒绝，当前文档保持不变。

**两种装配方式各演示一次**：从同一个内核提交分出两个分支，各自接入 `box`，再合并回 `main`。

| | 方式 A：改代码 | 方式 B：改配置 |
|---|---|---|
| 分支 | `demo/box-code` | `demo/box-config` |
| 运行代码 | 新增 `plugins/shape-box/**`；只改 `src/main.ts`（`CODE_PLUGINS` 加一项，外加对应的 import） | 新增 `plugins/shape-box/**`；只改 `plugins.config.json`（加一项） |
| 依赖元数据 | 无 | `package-lock.json`：npm workspaces 为新包加一条本地链接，使包名 `@svgframe/plugin-shape-box` 可解析 |
| 内核与既有插件 | `git diff C^ C -- src/core src/builtin src/host plugins/command-stats plugins/command-dir` 为空 | 同左 |
| 单独检出该提交时 | 只有 e2e 的双装配一致性用例失败，因为此时只有代码清单里有 box，`help` 在两种方式下不同；其余全部通过 | 同左（反过来，只有配置清单里有 box） |

两条分支合并回 `main` 后，两份清单又一致了，全部测试和双装配回放都通过。tag `p2-demo-box-code`、`p2-demo-box-config` 分别指向 A、B 两个提交。

**测试**：
- [BoxPlugin.test.ts](../plugins/shape-box/tests/BoxPlugin.test.ts)：用测试替身代替扩展上下文，不装任何其他插件，连内置图形也不装。覆盖注册内容与 `contributes` 一致、`options.fill`、子部件的创建参数、读回校验。
- [BoxSession.test.ts](../plugins/shape-box/tests/BoxSession.test.ts)：在缺省装配上跑命令。覆盖完整的 §6.1 版本 B，以及嵌套、id 冲突、必要子部件、`set` 的 undo/redo 与失败回滚、序列化、降级、重复 id。
- 会话 [doc/transcript/cli-2-box.txt](transcript/cli-2-box.txt)：§6.1 版本 B 加上读回和不变量检查。用两种装配方式分别回放，输出逐字节相同（`npm run transcripts -- assembly`，现在覆盖全部 4 个会话，包括 Phase 1 的两个）。

### B.7 树标签：`modified-star` 与 `(box)` 并存

[plugins/tree-star](../plugins/tree-star/)（`@svgframe/plugin-tree-star`）提供一个类 [`ModifiedStar`](../plugins/tree-star/src/ModifiedStar.ts)，它同时实现两个接口：
- `TreeDecorator`，注册名 `modified-star`；
- `DocumentListener`：在打开、保存时建立快照。

`DocumentListener` 不属于四个扩展点，所以不参与清单比较，`contributes` 只声明 `decorators: [modified-star]`。插件的状态（当前文档的只读视图、节点快照、整份文档的快照）全部在实例字段里，没有模块级变量。两个会话各用一个插件实例时互不影响，有测试。

**语义**（收尾节点会写成 ADR）：

| 取舍 | 选择 | 理由 |
|---|---|---|
| dirty 判定 | **按内容与上次保存（或打开）时比较**：`undo` 回到保存点、或手动改回原值后，`*` 消失 | `*` 回答"现在保存会不会改变文件"；undo/redo 栈不写入文件。和常见编辑器的习惯一致 |
| 节点的"内容" | 自身属性 + 文本 + 父节点 id | `move` 容器时实际变的是叶子坐标，所以标叶子；换了父节点的节点也标 |
| 祖先传播 | **不传播**：子孙被修改、子节点增减时，容器行不标 `*` | 修改很深的节点时，不会出现一长串 `*` |
| 标题行 `svg (WxH)` | 代表整份文档：画布尺寸、任一节点的内容、节点集合、兄弟顺序有一项与快照不同，就标 `*` | 删除节点、`front` / `back` 不改变任何节点的自身内容，只能在这里看出来 |
| 新建节点 | **立即标记**（id 不在快照里） | 它还不在已保存的文件中；建了又删则回到保存点 |
| 基准 | `init`、`read` 成功、`save` 成功时整体替换快照；失败的 `read` / `save` 不影响快照 | 依赖 `Editor` 只在成功时通知 `DocumentListener` |
| 拼接顺序 | **按注册（装配）顺序**，两份插件清单都把 `modified-star` 放在 `box` 之后，所以显示为 `g#n1 (box) *` | 渲染器本来就按注册顺序拼接，不认识具体标签；`*` 总在行尾 |

Phase 1 在 `save` 时会清空 undo 历史，所以撤销不会越过保存点。"undo 回到保存点"指的是保存之后编辑、再撤销这些编辑。

这套语义只用到了原有的 `DocumentListener` 通知，**内核和渲染器都没有改动**。

**测试**：
- [ModifiedStar.test.ts](../plugins/tree-star/tests/ModifiedStar.test.ts)（13 条）：只装本插件。状态机覆盖"编辑 → 保存 → 再编辑 → undo 回到保存点 → redo → 手动改回原值"、`read` 成功和失败、`init`、另存为，以及每一种编辑落在哪一行（深层修改、移动容器、`addto`、`group`、`delete`、`back`、`canvas`、`tree <id>`）、实例隔离、不装插件时的树。
- [tests/plugins/LabelCoexistence.test.ts](../tests/plugins/LabelCoexistence.test.ts)：两个标签并存时的输出，以及交换装配顺序后拼接顺序随之交换、两个插件都不用改。
- 会话 [doc/transcript/cli-2-labels.txt](transcript/cli-2-labels.txt)：两种装配方式下输出逐字节相同。

`--builtin-only` 不装任何标签，`tree` 的输出和 `final` 逐字节相同。[cli-2-box](transcript/expected/cli-2-box.out) 的预期输出里，第一次 `tree` 在保存之前，所以各行都多了 `*`。[tests/e2e/Cli.test.ts](../tests/e2e/Cli.test.ts) 的第一条用例检查缺省启动下的树，同样改成了带 `*` 的期望。
