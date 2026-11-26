# SVG Editor — Lab1 Phase 2

## 第一部分：VSCode 插件实践

扩展位于 [`vscode-svg/svg-helper/`](../vscode-svg/svg-helper/)，与 CLI 源码分开存放，有自己的 `package.json`、构建和测试。根目录的 `vitest.config.ts` 排除了这个目录，CLI 的 `npm test` 不会运行扩展的测试。

### 实现效果截图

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

### A.4 测试与验证证据

`npm test`（扩展宿主）共 **31 条，全部通过**；其中 25 条单元测试也可以用 `npm run test:unit` 在纯 Node 中运行。

| 文件 | 条数 | 覆盖 |
|---|---|---|
| [`test/unit/SvgOutlineParser.test.ts`](../vscode-svg/svg-helper/src/test/unit/SvgOutlineParser.test.ts) | 25 | **嵌套分组**（三层 `g`）；**无 id 元素**、`id=""`；跳过 XML 声明 / 注释 / DOCTYPE / CDATA；命名空间前缀；元素区间和标签名区间；多字节字符的偏移；**编辑更新**（同一文档编辑前后分别解析、从不完整恢复）；**不完整 XML** 16 种（标签 / 属性 / 引号未闭合、结束标签不匹配或多余、孤立的 `<`、注释 / CDATA 未闭合、多个根……）都返回失败、不抛异常；把一个合法文档**逐字符截断**，每个前缀都不抛异常 |
| [`test/integration/outline.test.ts`](../vscode-svg/svg-helper/src/test/integration/outline.test.ts) | 3 | 通过 `vscode.executeDocumentSymbolProvider` 让 VSCode 真实调用本插件：层级与标签；`rect#start` 的 `selectionRange` 在第 3 行；用 `WorkspaceEdit` 编辑后大纲更新 → 改坏后为 `[]` → 修复后恢复 |
| [`test/integration/badge.test.ts`](../vscode-svg/svg-helper/src/test/integration/badge.test.ts) | 3 | `.svg` / `.SVG` 文件有 `[]`；`.txt` 文件、名为 `svg` 的文件、名为 `icons.svg` 的目录、不存在的路径都没有标记；调用前后文件名和内容不变 |

图 1、图 2 是在扩展开发宿主中手工操作的截图，对应"标记正确且文件不变"、"大纲层级与定位"和"异常输入不崩溃"三项。

### A.5 与 AI 协作的检查与修正

| 事项 | 发现者 | 处理 |
|---|---|---|
| 扩展脚手架生成在 `vscode-svg/svg-helper/` 后，根目录的 vitest 会扫描到模板里的 mocha 测试（`import 'vscode'`），导致 CLI 的 `npm test` 失败 | Agent 用 `vitest list` 检查时发现 | 根目录新增 `vitest.config.ts`，排除 `vscode-svg/**`；`.gitignore` 增加扩展的 `out/` 与 `.vscode-test/` |
| 在扩展开发宿主中打开 `demo.svg` 后，大纲提示"活动编辑器无法提供大纲信息" | 用户手工验证时发现 | Agent 根据提示文字判断编辑器是图片预览而不是文本编辑器（集成测试已证明 provider 对文本文档正常）；在 `examples/.vscode/settings.json` 中把 `*.svg` 关联到文本编辑器，用户确认大纲出现 |
| Agent 最初给出的示例代码只按扩展名判断 | 用户指出 名为 `xxx.svg` 的目录也会命中 | 实现时改为用 `stat` 确认是文件（`FileType` 是位标志，指向文件的符号链接同样标记），并在示例和测试中加入 `assets.svg/` 目录 |
| 属性值引号未闭合时（`<rect id="a/>` 后面还有别的标签），简单地"找下一个引号"会把后续标签吞进属性值，大纲会无声地少掉节点 | Agent 设计解析器时 | 属性值中出现 `<` 即判定为引号未闭合（XML 不允许属性值含 `<`），并加入对应的单元测试 |

## 第二部分：CLI 插件式重构

> 各节点的提交、指标解读与过程中发现的问题见 [迭代报告](iteration-report.md)。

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

四个扩展点都是内核里的接口，各有一个注册表。注册表一开始为空，内容全部由插件经 `PluginHost.install` 注册。

| 扩展点 | 一个实现代表什么 | 注册表 | 已有实现 |
|---|---|---|---|
| [`ShapeProvider`](../src/core/model/extension/ShapeProvider.ts) | 一种图形类型 | `ShapeRegistry` | 内置 6 种（`ShapeSpec`）；`box`（`BoxProvider`） |
| [`Command`](../src/core/cli/Command.ts) | 一条命令 | `CommandRegistry` | 内置 20 条（`ArgCountCommand` 子类）；`stats`、`dir` |
| [`TreeDecorator`](../src/core/cli/TreeDecorator.ts) | 结构树行尾的一个标签 | `TreeDecoratorRegistry` | `(box)`（`BoxTypeLabel`）、`*`（`ModifiedStar`） |
| [`AttributeHandler`](../src/core/model/extension/AttributeHandler.ts) | 某些属性在某类图形上的语义 | `AttributeHandlerRegistry` | box 的 `fill` / `label`（`BoxAttributes`） |

**四个扩展点共同的契约**：
- 注册名在同类中必须唯一，重复时安装失败：`duplicate registration: <category>/<name>`，该插件的全部注册撤销。
- 实现在运行时抛出领域错误（`DomainError`）时，打印为 `error: <message>`；抛出其他异常时，打印为 `error: internal: …`。两种情况都不改变文档，会话继续。

#### `ShapeProvider`：图形类型

- **职责**：
  - `create(id, args)`：解析 `create` 的参数并构造图形；
  - `fromElement(id, attrs)`：从 SVG 元素读回；
  - `checkReadback(shape)`：读回后检查不变量。
- **内核调用处**：
  - `ShapeRegistry.create()` ← [`CreateShapeEdit.execute()`](../src/core/edits/CreateShapeEdit.ts)；
  - `ShapeRegistry.readerFor()`、`fromElement()`、`checkReadback()` ← [`SvgParser.build()`](../src/core/io/SvgParser.ts)。
- **不装可选扩展时**：只有六种图形。`create box` 报 `unknown shape type: box (is the plugin loaded?)`；读到 `data-kind="box"` 时，警告并降级为普通 `g`。
- **违反契约时**：
  - 新子树里任何一个 id 冲突：报 `id already exists`，整条命令不留痕迹；
  - `checkReadback` 不通过：警告，并降级为普通元素（[ADR 0002](adr/0002-readback-degradation.md)）。

#### `Command`：命令

- **职责**：提供命令名、用法、help 文案，以及执行逻辑 `run(args, context)`。
- **内核调用处**：`CommandRegistry.dispatch()` ← [`Interpreter.run()`](../src/core/cli/Interpreter.ts)。
- **不装可选扩展时**：只有 Phase 1 的 20 条命令。`stats` / `dir` 报 `unknown command`。
- **违反契约时**：只有共同契约中的那两条。

#### `TreeDecorator`：树标签

- **职责**：`decorate(node)` 为一行返回一个标签，或者返回 `undefined`。
- **内核调用处**：`labelsFor()` ← [`TreeRenderer`](../src/core/cli/TreeRenderer.ts) 的 `renderDocument()` / `renderSubtree()`。多个标签按注册顺序拼接。
- **不装可选扩展时**：没有标签，`tree` 的输出与 Phase 1 逐字节相同。
- **违反契约时**：`decorate` 抛异常时，这次 `tree` 输出 `error: internal: …`，文档不变。

#### `AttributeHandler`：属性语义

- **职责**：`apply(target, attr, value)`，作用于 `scope` 覆盖的图形，以及它声明的 `attributes`。
- **内核调用处**：`AttributeHandlerRegistry.resolve()` 与 `handler.apply()` ← [`SetAttributeEdit.execute()`](../src/core/edits/SetAttributeEdit.ts)。
- **不装可选扩展时**：`set` 完全按 Phase 1 的白名单规则处理。
- **违反契约时**：
  - 与已注册的处理器同属性、同特异性、范围重叠：安装时报 `attribute handler conflict: …`；
  - `apply` 抛错，或访问越出目标子树：恢复快照、报错、不进入 undo 栈，也不转去走白名单规则（[ADR 0001](adr/0001-attribute-handler-contract.md)）。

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

**取舍**（正式记录见 [ADR 0002](adr/0002-readback-degradation.md)、[ADR 0005](adr/0005-composite-parts.md)）：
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

**语义**（正式记录见 [ADR 0003](adr/0003-modified-star-semantics.md)）：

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

### B.8 重构前后的模块依赖图

两张图都由 [scripts/dependency-graph.mjs](../scripts/dependency-graph.mjs)（`npm run graph`）从 git 历史中的实际 import 关系生成，不是手画的：
- 模块 = 源文件所在目录；`src/core/index.ts` 单列为公开 API。
- 边上的数字 = 两个模块之间文件级依赖对的个数。
- 测试与脚本不计入。

PlantUML 源文件是 [modules-phase1.puml](diagrams/modules-phase1.puml) 和 [modules-phase2.puml](diagrams/modules-phase2.puml)，下面的图片由它们渲染而来。生成时所用的提交号写在 `.puml` 的注释行里。脚本还会生成一份不依赖 PlantUML 的 SVG 预览，见 [doc/diagrams/](diagrams/)。

**Phase 1（`final`）**

![Phase 1 模块依赖](diagrams/modules-phase1.png)

**Phase 2（`p2`）**

![Phase 2 模块依赖](diagrams/modules-phase2.png)

从图上能读出的变化：
- **命令表与界面层之间的环没有了。** Phase 1 里 `cli` 和 `cli/handlers` 互相依赖（22 对和 20 对），原因是界面层要按名字认识每一个处理器。Phase 2 里这些处理器变成了 `builtin/commands`，只依赖 `core/index`；`core/cli` 只认识 `Command` 接口。
- **插件只连到一个点。** 6 个插件包都只指向 `core/index`，彼此之间没有边。
- **内核不知道外面有什么。** 内核框里除了 `core/io → @xmldom/xmldom`，没有任何边指向框外：脚本输出 `kernel→non-kernel edges: 0`，`npm run deps` 也会检查同样的规则。
- **一处没有变的地方。** `model` 和 `model/shape` 之间在模块级仍有一对回边：`NumberCodec` 放在 `model` 根目录，而 `Document` 依赖 `shape`。这在文件级没有环，两个阶段都有，本次没有调整。

<details>
<summary>PlantUML 源码：Phase 1</summary>

```plantuml
@startuml
' 由 scripts/dependency-graph.mjs 从 final (25183b7) 生成，请勿手改（注释不出现在图上，换提交号不影响渲染结果）
title Phase 1 模块依赖（final）
skinparam componentStyle rectangle
skinparam shadowing false

package "内核" #dbe8f7 {
  [app] as app
  [cli] as cli
  [cli/handlers] as cli_handlers
  [commands] as commands
  [io] as io
  [model] as model
  [model/errors] as model_errors
  [model/shape] as model_shape
}

package "装配处" #fbe7cf {
  [main] as main
}

package "第三方" #eeeeee {
  [@xmldom/xmldom] as _xmldom_xmldom
}

app --> commands : 11
app --> io : 3
app --> model : 3
app --> model_errors : 3
app --> model_shape : 2
cli --> app : 4
cli --> cli_handlers : 20
cli --> model : 2
cli --> model_errors : 4
cli --> model_shape : 2
cli_handlers --> app : 18
cli_handlers --> cli : 22
cli_handlers --> model : 4
commands --> model : 11
commands --> model_errors : 8
commands --> model_shape : 14
io --> _xmldom_xmldom : 1
io --> model : 4
io --> model_errors : 4
io --> model_shape : 3
main --> app : 1
main --> cli : 1
main --> io : 1
model --> model_errors : 6
model --> model_shape : 3
model_shape --> model : 7
model_shape --> model_errors : 11
@enduml
```

</details>

<details>
<summary>PlantUML 源码：Phase 2</summary>

```plantuml
@startuml
' 由 scripts/dependency-graph.mjs 从 HEAD (4da32f5) 生成，请勿手改（注释不出现在图上，换提交号不影响渲染结果）
title Phase 2 模块依赖（p2）
skinparam componentStyle rectangle
skinparam shadowing false

package "内核" #dbe8f7 {
  [core/app] as core_app
  [core/cli] as core_cli
  [core/edits] as core_edits
  [core/index] as core_index
  [core/io] as core_io
  [core/model] as core_model
  [core/model/errors] as core_model_errors
  [core/model/extension] as core_model_extension
  [core/model/shape] as core_model_shape
  [core/plugin] as core_plugin
}

package "插件" #dff2dc {
  [builtin/commands] as builtin_commands
  [builtin/shapes] as builtin_shapes
  [plugins/command-dir] as plugins_command_dir
  [plugins/command-stats] as plugins_command_stats
  [plugins/shape-box] as plugins_shape_box
  [plugins/tree-star] as plugins_tree_star
}

package "装配处" #fbe7cf {
  [host] as host
  [main] as main
}

package "第三方" #eeeeee {
  [@xmldom/xmldom] as _xmldom_xmldom
}

builtin_commands --> core_index : 21
builtin_shapes --> core_index : 6
core_app --> core_edits : 11
core_app --> core_io : 3
core_app --> core_model : 5
core_app --> core_model_errors : 3
core_app --> core_model_extension : 2
core_app --> core_model_shape : 1
core_cli --> core_app : 3
core_cli --> core_model : 2
core_cli --> core_model_errors : 4
core_cli --> core_model_shape : 3
core_edits --> core_model : 11
core_edits --> core_model_errors : 8
core_edits --> core_model_extension : 4
core_edits --> core_model_shape : 13
core_index --> core_app : 2
core_index --> core_cli : 7
core_index --> core_model : 2
core_index --> core_model_errors : 4
core_index --> core_model_extension : 10
core_index --> core_model_shape : 5
core_index --> core_plugin : 3
core_io --> _xmldom_xmldom : 1
core_io --> core_model : 4
core_io --> core_model_errors : 4
core_io --> core_model_extension : 2
core_io --> core_model_shape : 2
core_model --> core_model_errors : 6
core_model --> core_model_shape : 3
core_model_extension --> core_model : 1
core_model_extension --> core_model_errors : 3
core_model_extension --> core_model_shape : 10
core_model_shape --> core_model : 1
core_model_shape --> core_model_errors : 4
core_plugin --> core_app : 4
core_plugin --> core_cli : 7
core_plugin --> core_model_extension : 7
core_plugin --> core_model_shape : 2
host --> builtin_commands : 1
host --> builtin_shapes : 1
host --> core_app : 1
host --> core_cli : 2
host --> core_io : 1
host --> core_plugin : 6
main --> core_io : 1
main --> core_plugin : 2
main --> host : 2
main --> plugins_command_dir : 1
main --> plugins_command_stats : 1
main --> plugins_shape_box : 1
main --> plugins_tree_star : 1
plugins_command_dir --> core_index : 3
plugins_command_stats --> core_index : 2
plugins_shape_box --> core_index : 6
plugins_tree_star --> core_index : 2
@enduml
```

</details>

### B.9 架构决策记录（ADR）

完整记录在 [doc/adr/](adr/)。每条都写了背景、决策、考虑过的备选方案、后果，以及由哪些测试验证。

| ADR | 决策 | 主要理由 |
|---|---|---|
| [0001 属性扩展点契约](adr/0001-attribute-handler-contract.md) | 处理器经 `AttributeTarget` 只能读写目标子树的属性。多个处理器命中时，类似 CSS 选择器，只执行特异性最高的一个（类型 3 > 类别 2 > 任意 1）；同级且范围重叠的在安装时就被拒绝。一次 `set` 用目标子树的快照实现撤销和失败回滚，失败时不转去走白名单规则 | 结果与注册顺序无关；冲突在启动时暴露；处理器不必自己写撤销逻辑 |
| [0002 读回降级](adr/0002-readback-degradation.md) | 有 `data-kind` 但没装对应插件，或者缺部件、部件类型不对：警告后降级为普通 `g`。重复 id：拒绝整个读入，保留原文档 | 一个手改坏的节点不应让整份合法的 SVG 打不开；id 是全局寻址的基础，不能靠降级消除 |
| [0003 `modified-star` 语义](adr/0003-modified-star-semantics.md) | 按内容与上次保存（或打开）时比较；不向祖先传播；标题行代表整份文档；新建节点立即标记；拼接顺序 = 装配顺序 | `*` 表示"现在保存会不会改变文件"；修改深层节点时不会出现一长串 `*`；内核零改动 |
| [0004 清单校验时机](adr/0004-manifest-check-at-install.md) | 两种装配方式都走 `PluginHost.install`：暂存 → 激活 → 查重 / 冲突 / 清单比较 → 整体提交。任何一步失败，就丢弃该插件的全部暂存注册 | 错误在启动时暴露；注册表里不会留下"装了一半"的插件 |
| [0005 box 子部件](adr/0005-composite-parts.md) | id 派生为 `<id>-rect` / `<id>-label`；子部件经 `PluginContext.createShape` 用已注册的类型创建；创建前检查整棵子树的 id；`delete`、`addto`、`group` 不能摘走必要部件 | 插件不依赖内置插件的实现类；任何时刻都不存在不完整的 box |

### B.10 与 AI 协作的检查与修正

**用户的决策与要求**

| 事项 | 决定 |
|---|---|
| 多个属性处理器同时命中时怎么办 | 用户提出类比 CSS 选择器，按"行内 > 文件内 > 全局"的优先级处理。实现为类型 3 > 类别 2 > 任意 1，只执行特异性最高的一个，同级重叠的在安装时拒绝（[ADR 0001](adr/0001-attribute-handler-contract.md)） |
| 未知命令的提示文本 | 保持 Phase 1 原样：`error: unknown command: <name> (type 'help' for commands)` |
| `modified-star` 的 dirty 语义 | 用户先选了"执行过编辑命令"，理由是 undo/redo 栈已经被修改。Agent 说明了两种方案的差别：按命令判定需要内核新增编辑通知，按内容判定内核零改动，并且与常见编辑器的习惯一致。用户随后改为"按内容比较"（[ADR 0003](adr/0003-modified-star-semantics.md)） |
| 祖先容器行是否标 `*` | 用户决定不标，理由是修改很深的子节点时会出现一长串 `*` |

**Agent 发现并纠正的问题**

| 事项 | 发现时机 | 处理 |
|---|---|---|
| 测试替身 `fbox` 直接导入了内置的 `Rect` / `Text`，掩盖了一个内核缺口：真正的插件没有合法的办法创建子部件 | 动手写真正的 `box` 插件时 | 在接入 box 之前，单独一次内核提交补上 `PluginContext.createShape`（`def6d0b`），让 `fbox` 也改用它；B.2 节和 [ADR 0005](adr/0005-composite-parts.md) 都如实记录了这件事 |
| vitest 把 `.worktrees/final`（用于回放对照的 `final` 工作树）里的测试也跑了，报告 493 条 | 搭建回放脚本时 | 在 `vitest.config.ts` 和依赖规则中排除 `.worktrees/` |
| `Command` 与 `CommandContext` 在类型层面互相引用 | 定义扩展点时 | 抽出只读的 `CommandInfo` 接口，打破这个环 |
| 双装配 e2e 测试用 `--import tsx` 从临时目录启动，找不到 tsx | 编写 e2e 测试时 | 改为用绝对路径调用 tsx 的命令行入口，与回放脚本相同 |
| 一条状态机测试原本想测"撤销越过保存点"，但 Phase 1 在 `save` 时会清空 undo 历史，这条路径走不到 | 测试失败时 | 把用例改为验证"不能越过"，并在 ADR 0003 中写明"回到保存点"的具体含义 |
| 演示方式 A / B 的两个提交单独检出时，双装配一致性的 e2e 测试会失败 | 验证演示分支时 | 这是"一次只改一份清单"的演示本身带来的，合并后恢复通过；已在 B.6 节说明，不为此修改测试 |
| 缺省装配加入 `modified-star` 后，一条 e2e 用例和 `cli-2-box` 的预期输出仍是没有 `*` 的旧结果 | 运行全部检查时 | 逐行核对确认差异只有 `*`，然后更新期望并重新录制 |
| 依赖图显示 `model` 与 `model/shape` 之间在模块级有一对回边 | 生成依赖图时 | 文件级没有环，两个阶段都存在，本次没有调整，在 B.8 节和迭代报告中如实写明 |
