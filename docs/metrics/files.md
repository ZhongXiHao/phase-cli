# 文件清单与职责

> 由 `node scripts/metrics.mjs --base final --head HEAD` 生成，请勿手改。
> base = final (25183b7)，head = HEAD (b47af57)。口径见脚本头部注释。

职责取自每个文件第一个导出声明的文档注释首句。

## 内核（88 个文件）

| 文件 | 代码行 | 圈复杂度 | 职责 |
|---|---:|---:|---|
| `src/core/app/DocumentListener.ts` | 5 | 0 | 文档生命周期的观察者（Observer）。 |
| `src/core/app/DocumentListenerRegistry.ts` | 18 | 5 | 已注册的文档监听者，按注册顺序通知。 |
| `src/core/app/Editor.ts` | 178 | 29 | 一个编辑会话的门面：持有当前文档、撤销历史，以及"io 命令之后禁止 undo"的栏位。 |
| `src/core/app/EditorExtensions.ts` | 8 | 0 | Editor 用到的扩展：图形类型、属性处理器、文档监听者。 |
| `src/core/app/NoDocumentError.ts` | 6 | 1 | `class NoDocumentError extends DomainError` |
| `src/core/app/NoFilePathError.ts` | 6 | 1 | `class NoFilePathError extends DomainError` |
| `src/core/app/UndoNotAllowedError.ts` | 6 | 1 | `class UndoNotAllowedError extends DomainError` |
| `src/core/cli/ArgCountCommand.ts` | 25 | 7 | Command 的便捷基类（Template Method）：先检查参数个数，再交给子类把 字符串参数转成类型化参数、调用 Editor。 |
| `src/core/cli/CliExtensions.ts` | 6 | 0 | 文本界面用到的扩展：命令与树标签。 |
| `src/core/cli/Command.ts` | 5 | 0 | 扩展点：一条用户可输入的命令。 |
| `src/core/cli/CommandContext.ts` | 9 | 0 | 内核交给命令的运行环境：编辑会话门面，以及当前已注册扩展的只读清单。 |
| `src/core/cli/CommandInfo.ts` | 5 | 0 | 一条命令对外可见的说明（help 用）；Command 在此基础上加上执行方法。 |
| `src/core/cli/CommandRegistry.ts` | 30 | 6 | 已注册的命令：命令名 → Command。 |
| `src/core/cli/Interpreter.ts` | 33 | 9 | 一行文本 → 输出行。 |
| `src/core/cli/Repl.ts` | 61 | 13 | 读一行、执行、打印的循环。 |
| `src/core/cli/ReplOptions.ts` | 4 | 0 | `interface ReplOptions` |
| `src/core/cli/ShowRenderer.ts` | 7 | 3 | 单个图形的属性明细：首行标签与父级，其后是缩进的明细行。 |
| `src/core/cli/Tokenizer.ts` | 45 | 14 | 把一行输入切成 token。 |
| `src/core/cli/TreeDecorator.ts` | 5 | 0 | 扩展点：结构树每行行尾的标签（如 `(box)`、`*`）。 |
| `src/core/cli/TreeDecoratorRegistry.ts` | 18 | 5 | 已注册的树标签，按注册顺序。 |
| `src/core/cli/TreeRenderer.ts` | 57 | 18 | 结构树，属性内联。 |
| `src/core/cli/UnknownCommandError.ts` | 6 | 1 | `class UnknownCommandError extends DomainError` |
| `src/core/cli/UnterminatedQuoteError.ts` | 6 | 1 | `class UnterminatedQuoteError extends DomainError` |
| `src/core/edits/AddToEdit.ts` | 34 | 6 | 把已有图形移入容器，作为最后一个子节点。 |
| `src/core/edits/CreateShapeEdit.ts` | 38 | 9 | `class CreateShapeEdit implements EditCommand` |
| `src/core/edits/DeleteShapeEdit.ts` | 25 | 3 | `class DeleteShapeEdit implements EditCommand` |
| `src/core/edits/EditCommand.ts` | 4 | 0 | 一次可撤销的编辑（Command 模式）。 |
| `src/core/edits/GroupEdit.ts` | 78 | 20 | 新建容器并收入若干图形。 |
| `src/core/edits/History.ts` | 43 | 8 | 撤销栈与重做栈。 |
| `src/core/edits/MoveEdit.ts` | 37 | 6 | `class MoveEdit implements EditCommand` |
| `src/core/edits/NothingToRedoError.ts` | 6 | 1 | `class NothingToRedoError extends DomainError` |
| `src/core/edits/NothingToUndoError.ts` | 6 | 1 | `class NothingToUndoError extends DomainError` |
| `src/core/edits/ScaleEdit.ts` | 26 | 3 | `class ScaleEdit implements EditCommand` |
| `src/core/edits/SetAttributeEdit.ts` | 66 | 15 | `set <id> <attr> <value>`。 |
| `src/core/edits/UngroupEdit.ts` | 47 | 10 | 解散容器：子图形提升到容器原来的父级，占据容器原来的位置。 |
| `src/core/edits/ZOrderEdit.ts` | 32 | 7 | 调整同级 z-order：front = 同级最后一个（绘制在最上层），back = 同级第一个。 |
| `src/core/index.ts` | 33 | 0 | — |
| `src/core/io/FileReadError.ts` | 6 | 1 | `class FileReadError extends DomainError` |
| `src/core/io/FileSystem.ts` | 4 | 0 | 文件读写的最小抽象。 |
| `src/core/io/FileWriteError.ts` | 6 | 1 | `class FileWriteError extends DomainError` |
| `src/core/io/InvalidSvgError.ts` | 6 | 1 | `class InvalidSvgError extends DomainError` |
| `src/core/io/NodeFileSystem.ts` | 20 | 4 | 真实磁盘上的 UTF-8 文本文件。 |
| `src/core/io/ParseResult.ts` | 5 | 0 | `interface ParseResult` |
| `src/core/io/SvgParser.ts` | 192 | 59 | SVG 文本 → Document。 |
| `src/core/io/SvgSerializer.ts` | 48 | 10 | Document → SVG 文本。 |
| `src/core/model/Document.ts` | 84 | 25 | 一份 SVG 文档：画布尺寸 + 图形树。 |
| `src/core/model/DocumentView.ts` | 6 | 0 | `interface DocumentView` |
| `src/core/model/errors/CannotGroupIntoDescendantError.ts` | 6 | 1 | `class CannotGroupIntoDescendantError extends DomainError` |
| `src/core/model/errors/CannotUngroupCompositeError.ts` | 6 | 1 | `class CannotUngroupCompositeError extends DomainError` |
| `src/core/model/errors/CannotUngroupTopLevelError.ts` | 6 | 1 | `class CannotUngroupTopLevelError extends DomainError` |
| `src/core/model/errors/DomainError.ts` | 6 | 1 | 所有"用户可见"的领域错误的基类；message 即规范里 `error:` 之后的文本。 |
| `src/core/model/errors/IdAlreadyExistsError.ts` | 6 | 1 | `class IdAlreadyExistsError extends DomainError` |
| `src/core/model/errors/InvalidArgumentsError.ts` | 6 | 1 | `class InvalidArgumentsError extends DomainError` |
| `src/core/model/errors/InvalidCanvasSizeError.ts` | 6 | 1 | `class InvalidCanvasSizeError extends DomainError` |
| `src/core/model/errors/InvalidNumberError.ts` | 6 | 1 | `class InvalidNumberError extends DomainError` |
| `src/core/model/errors/InvalidScaleFactorError.ts` | 6 | 1 | `class InvalidScaleFactorError extends DomainError` |
| `src/core/model/errors/InvalidValueError.ts` | 6 | 1 | `class InvalidValueError extends DomainError` |
| `src/core/model/errors/NoSuchContainerError.ts` | 6 | 1 | `class NoSuchContainerError extends DomainError` |
| `src/core/model/errors/NoSuchShapeError.ts` | 6 | 1 | `class NoSuchShapeError extends DomainError` |
| `src/core/model/errors/NotAContainerError.ts` | 6 | 1 | `class NotAContainerError extends DomainError` |
| `src/core/model/errors/UnknownAttributeError.ts` | 6 | 1 | `class UnknownAttributeError extends DomainError` |
| `src/core/model/errors/UnknownShapeTypeError.ts` | 6 | 1 | `class UnknownShapeTypeError extends DomainError` |
| `src/core/model/extension/AnyShapeScope.ts` | 11 | 2 | 任意图形（类比 CSS 的 `*`）。 |
| `src/core/model/extension/AttributeChange.ts` | 4 | 0 | 属性处理器执行一次修改后的结果摘要：执行（及 redo）时显示 `applied`，undo 时显示 `reverted`。 |
| `src/core/model/extension/AttributeHandler.ts` | 9 | 0 | 扩展点：某些属性在某类图形上的领域语义（例如 box 的 `fill` 改内部矩形、`label` 改内部文字）。 |
| `src/core/model/extension/AttributeHandlerRegistry.ts` | 54 | 18 | 已注册的属性处理器，以及"按特异性选一个"的选择规则。 |
| `src/core/model/extension/AttributeScope.ts` | 7 | 0 | 属性处理器声明的作用范围，类比 CSS 选择器：范围越具体，特异性越高。 |
| `src/core/model/extension/AttributeTarget.ts` | 34 | 10 | 交给属性处理器的受限门面：只能读取目标图形的子树，只能通过 `set` 修改子树内图形的属性。 |
| `src/core/model/extension/CategoryScope.ts` | 21 | 7 | 一类图形：全部容器或全部叶子。 |
| `src/core/model/extension/ShapeAttributes.ts` | 23 | 8 | 创建图形时的"属性名 → 文本值"袋。 |
| `src/core/model/extension/ShapeProvider.ts` | 8 | 0 | 扩展点：一种图形类型。 |
| `src/core/model/extension/ShapeRegistry.ts` | 42 | 12 | 已注册的图形类型：类型名 → ShapeProvider。 |
| `src/core/model/extension/ShapeSpec.ts` | 35 | 8 | 普通图形的 ShapeProvider 便捷实现："位置参数表 + 构造函数"。 |
| `src/core/model/extension/TypeScope.ts` | 15 | 4 | 某一种图形类型（按 `kind`），如 `box`。 |
| `src/core/model/NumberCodec.ts` | 15 | 4 | 数字与文本之间的唯一转换点：解析用户输入、格式化输出。 |
| `src/core/model/shape/Group.ts` | 118 | 33 | 容器（SVG 的 `<g>`）。 |
| `src/core/model/shape/RootGroup.ts` | 15 | 4 | 画布根（`<svg>` 本身）：一个特殊的容器，不参与按 id 查找，也不能被 ungroup。 |
| `src/core/model/shape/Shape.ts` | 232 | 59 | 所有图形（叶子与容器）的统一抽象 —— 透明式 Composite。 |
| `src/core/model/shape/ShapeState.ts` | 36 | 10 | 图形状态快照（Memento）。 |
| `src/core/model/shape/ShapeView.ts` | 13 | 0 | 图形的只读视图：cli 只能通过它观察模型，看不到任何变更方法。 |
| `src/core/model/shape/StyleInit.ts` | 5 | 0 | 所有图形共有的外观属性；缺省表示"不写入该属性，遵循 SVG 渲染默认"。 |
| `src/core/plugin/Contributes.ts` | 8 | 0 | 插件 package.json 中的 `contributes`：四类扩展的注册名列表，缺省为空。 |
| `src/core/plugin/Extensions.ts` | 14 | 0 | 全部已生效的扩展。 |
| `src/core/plugin/Plugin.ts` | 5 | 0 | 一个插件：在 `activate` 中通过 PluginContext 注册自己提供的扩展。 |
| `src/core/plugin/PluginContext.ts` | 16 | 0 | 插件在 activate 中拿到的注册入口。 |
| `src/core/plugin/PluginHost.ts` | 107 | 37 | 插件的唯一注册路径：暂存 → 激活 → 校验 → 整体提交。 |
| `src/core/plugin/PluginInstallError.ts` | 6 | 1 | 插件安装失败。 |
| `src/core/plugin/StagedRegistrations.ts` | 63 | 16 | 一个插件在 activate 期间的暂存区，同时是交给插件的 PluginContext。 |

## 装配处（4 个文件）

| 文件 | 代码行 | 圈复杂度 | 职责 |
|---|---:|---:|---|
| `src/host/Application.ts` | 25 | 4 | 装配处：一个 PluginHost，先装内置插件（Phase 1 的 20 条命令与 6 种图形）， 再由组合根（代码装配）或配置加载器（配置装配）追加可选插件，最后建出 Editor 与 Repl。 |
| `src/host/PluginConfig.ts` | 48 | 17 | `plugins.config.json` 中的一项。 |
| `src/host/PluginLoader.ts` | 130 | 41 | 加载器把插件交给谁：Application / PluginHost 的 install（与代码装配同一条注册与校验路径）。 |
| `src/main.ts` | 66 | 19 | — |

## 插件（47 个文件）

| 文件 | 代码行 | 圈复杂度 | 职责 |
|---|---:|---:|---|
| `plugins/command-dir/src/DirCommand.ts` | 30 | 10 | 适配器模式中的 Client：`dir` 只认识 DirectoryReader，不知道背后是 Node 的 fs 还是测试替身。 |
| `plugins/command-dir/src/DirectoryEntry.ts` | 4 | 0 | 目录中的一个直接子项。 |
| `plugins/command-dir/src/DirectoryReader.ts` | 4 | 0 | 适配器模式中的 Target：`dir` 命令所需要的、最小的目录访问接口。 |
| `plugins/command-dir/src/DirectoryReadError.ts` | 6 | 1 | 目录读取失败（不存在、无权限、不是目录……）；内核打印为 `error: cannot read directory: <path>`。 |
| `plugins/command-dir/src/DirPlugin.ts` | 14 | 3 | 命令插件：注册 `dir`。 |
| `plugins/command-dir/src/index.ts` | 7 | 0 | — |
| `plugins/command-dir/src/NodeDirectoryReader.ts` | 24 | 7 | 适配器模式中的 Adapter：把 Node 的 `fs.readdirSync(path, { withFileTypes: true })`（Adaptee） 转成 DirectoryReader（Target）。 |
| `plugins/command-stats/src/index.ts` | 3 | 0 | — |
| `plugins/command-stats/src/StatsCommand.ts` | 22 | 7 | `stats`：从画布子节点起按当前子节点顺序深度优先遍历。 |
| `plugins/command-stats/src/StatsPlugin.ts` | 8 | 1 | 命令插件：只注册一条 `stats`。 |
| `plugins/shape-box/src/Box.ts` | 50 | 14 | 带标题的矩形框：一个容器，必有两个子部件 `<id>-rect`（rect）与 `<id>-label`（text）。 |
| `plugins/shape-box/src/BoxAttributes.ts` | 19 | 5 | AttributeHandler（作用于类型 box）： fill → 只改内部矩形的 fill（不像普通 g 那样递归到全部子节点） label → 改写内部文字的内容（g 本身没有 label 属性，不必扩张内核白名单） 只经由 AttributeTarget 读写目标子树；一次 set 的撤销与失败回滚由内核的快照负责。 |
| `plugins/shape-box/src/BoxPlugin.ts` | 17 | 4 | 图形插件 box：一个类型（ShapeProvider）、一个属性处理器、一个树标签。 |
| `plugins/shape-box/src/BoxProvider.ts` | 32 | 6 | ShapeProvider：`create box <id> <x> <y> <w> <h> "<label>"`。 |
| `plugins/shape-box/src/BoxTypeLabel.ts` | 8 | 2 | TreeDecorator：在 box 容器行尾追加 `(box)`，例如 `g#n1 (box)`。 |
| `plugins/shape-box/src/index.ts` | 7 | 0 | — |
| `plugins/shape-box/src/RequiredPartError.ts` | 6 | 1 | delete / addto / group 试图把必要子部件从 box 中摘走。 |
| `plugins/tree-star/src/index.ts` | 3 | 0 | — |
| `plugins/tree-star/src/ModifiedStar.ts` | 39 | 14 | 树标签 `modified-star`：为"与上次保存（或打开）时内容不一致"的节点在行尾追加 `*`。 |
| `plugins/tree-star/src/TreeStarPlugin.ts` | 10 | 1 | 树标签插件：同一个 ModifiedStar 实例既是树标签，又观察文档的打开与保存（用于建立快照）。 |
| `src/builtin/commands/AddToCommand.ts` | 10 | 2 | `class AddToCommand extends ArgCountCommand` |
| `src/builtin/commands/BackCommand.ts` | 9 | 2 | `class BackCommand extends ArgCountCommand` |
| `src/builtin/commands/BuiltinCommandsPlugin.ts` | 50 | 3 | 内置命令插件：Phase 1 的 20 条命令，经同一条注册路径装入。 |
| `src/builtin/commands/CanvasCommand.ts` | 17 | 5 | `class CanvasCommand extends ArgCountCommand` |
| `src/builtin/commands/CreateCommand.ts` | 18 | 6 | `class CreateCommand extends ArgCountCommand` |
| `src/builtin/commands/DeleteCommand.ts` | 9 | 2 | `class DeleteCommand extends ArgCountCommand` |
| `src/builtin/commands/ExitCommand.ts` | 10 | 2 | `class ExitCommand extends ArgCountCommand` |
| `src/builtin/commands/FrontCommand.ts` | 9 | 2 | `class FrontCommand extends ArgCountCommand` |
| `src/builtin/commands/GroupCommand.ts` | 10 | 2 | `class GroupCommand extends ArgCountCommand` |
| `src/builtin/commands/HelpCommand.ts` | 14 | 4 | 列出当前已注册的全部命令（含插件命令），按注册顺序。 |
| `src/builtin/commands/InitCommand.ts` | 15 | 5 | `class InitCommand extends ArgCountCommand` |
| `src/builtin/commands/MoveCommand.ts` | 10 | 2 | `class MoveCommand extends ArgCountCommand` |
| `src/builtin/commands/ReadCommand.ts` | 9 | 2 | `class ReadCommand extends ArgCountCommand` |
| `src/builtin/commands/RedoCommand.ts` | 9 | 2 | `class RedoCommand extends ArgCountCommand` |
| `src/builtin/commands/SaveCommand.ts` | 9 | 2 | `class SaveCommand extends ArgCountCommand` |
| `src/builtin/commands/ScaleCommand.ts` | 10 | 2 | `class ScaleCommand extends ArgCountCommand` |
| `src/builtin/commands/SetCommand.ts` | 10 | 2 | `class SetCommand extends ArgCountCommand` |
| `src/builtin/commands/ShowCommand.ts` | 10 | 2 | `class ShowCommand extends ArgCountCommand` |
| `src/builtin/commands/TreeCommand.ts` | 12 | 3 | 结构树；行尾标签来自当前已注册的 TreeDecorator，本命令不认识任何具体标签。 |
| `src/builtin/commands/UndoCommand.ts` | 9 | 2 | `class UndoCommand extends ArgCountCommand` |
| `src/builtin/commands/UngroupCommand.ts` | 9 | 2 | `class UngroupCommand extends ArgCountCommand` |
| `src/builtin/shapes/BuiltinShapesPlugin.ts` | 17 | 4 | 内置图形插件：Phase 1 的六种图形，经同一条注册路径装入。 |
| `src/builtin/shapes/Circle.ts` | 84 | 18 | `class Circle extends Shape` |
| `src/builtin/shapes/Ellipse.ts` | 94 | 20 | `class Ellipse extends Shape` |
| `src/builtin/shapes/Line.ts` | 96 | 20 | `class Line extends Shape` |
| `src/builtin/shapes/Rect.ts` | 94 | 20 | `class Rect extends Shape` |
| `src/builtin/shapes/Text.ts` | 91 | 20 | `class Text extends Shape` |

## VSCode 扩展（5 个文件）

| 文件 | 代码行 | 圈复杂度 | 职责 |
|---|---:|---:|---|
| `vscode-svg/svg-helper/src/extension.ts` | 14 | 2 | 扩展入口。 |
| `vscode-svg/svg-helper/src/outline/OutlineNode.ts` | 16 | 3 | 源码中的一段字符区间，[start, end)，按 UTF-16 偏移计（与 TextDocument.positionAt 一致）。 |
| `vscode-svg/svg-helper/src/outline/SvgOutlineParser.ts` | 203 | 53 | 解析结果：成功时给出根元素列表；XML 不完整/不合法时给出原因与出错位置，而不是抛异常。 |
| `vscode-svg/svg-helper/src/SvgBadgeProvider.ts` | 16 | 5 | 为 Explorer 中的 .svg 文件附加 `[]` 标记。 |
| `vscode-svg/svg-helper/src/SvgOutlineProvider.ts` | 40 | 12 | 把 SvgOutlineParser 产出的 OutlineNode 树适配成 VSCode 的 DocumentSymbol 树。 |
