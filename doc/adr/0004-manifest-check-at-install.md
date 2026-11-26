# ADR 0004：插件清单在安装时校验，失败整体回滚

- 状态：已采纳
- 相关代码：[PluginHost.install](../../src/core/plugin/PluginHost.ts)、[StagedRegistrations](../../src/core/plugin/StagedRegistrations.ts)、[PluginLoader](../../src/host/PluginLoader.ts)

## 背景

插件包用 `package.json` 的 `contributes` 声明自己提供哪些扩展。需要决定三件事：
1. 声明与实际注册何时比较：加载前、安装时，还是首次使用时；
2. 失败时如何撤销已经做了一半的注册；
3. 代码装配和配置装配如何走同一条路径。

## 决策

**1. 单一路径。** 两种装配方式最终都调用 `PluginHost.install(plugin, { options, manifest })`。
- 配置装配：加载器从插件包的 `package.json` 读出 `contributes`，作为 `manifest` 传入。
- 代码装配：可以省略 `manifest`，因为有 TypeScript 类型检查兜底。其余步骤完全相同。

**2. 先暂存，校验通过再提交。**
- `activate(context)` 拿到的 context 是一个暂存区，注册只记录、不生效。
- `activate` 返回后暂存区关闭，之后再注册视为违反契约。
- 然后依次校验：
  1. `activate` 没有抛错；
  2. 注册名不与已安装的或本插件内的其他注册重复；
  3. 属性处理器不同级重叠；
  4. 清单与实际注册一致（给出清单时）：按四个类别比较名称集合。
- 全部通过，才一次性提交到注册表。

**3. 失败整体回滚。** 任何一步失败，就丢弃暂存区，抛出 `PluginInstallError`。注册表里从来不会出现这个插件的任何东西；已经装好的插件不受影响；加载器打印一行 `error: …` 后继续加载下一个。

**4. 配置本身先全部校验。** 语法或结构不合法时打印 `error: invalid plugin config`，一个插件也不加载，只用内置能力启动。不会出现"加载了一半"的状态。

## 备选方案

- **加载前只读清单、不执行代码**：只能检查清单格式，发现不了"声明了 A、实际注册了 B"。放弃。
- **首次使用时才比较**：错误会推迟到某条命令执行时才暴露，而且那时插件已经部分生效，没法干净地撤销。放弃。
- **直接注册、失败时逐项注销**：要求每个注册表都支持注销，并且要处理"注销时又失败"。暂存再提交更简单，也更可靠。

## 后果

- 清单一旦写错，启动时就会看到明确的 `plugin manifest mismatch: <name> (declared: …, registered: …)`。
- 插件的 `activate` 必须同步完成全部注册。需要异步准备的插件，应该在 `activate` 之前（比如模块顶层）完成。
- `DocumentListener` 不属于四个扩展点，不参与清单比较，但同样随插件整体生效或撤销。

## 验证

- [tests/core/PluginHost.test.ts](../../tests/core/PluginHost.test.ts)：激活失败、重复注册（与已安装的、在插件内部）、处理器冲突、清单不一致，每一种都验证了回滚，以及对已安装插件没有影响。
- [tests/host/PluginLoader.test.ts](../../tests/host/PluginLoader.test.ts)：加载器的四条失败路径、重复注册、模块求值失败，以及配置不合法的 7 种写法，都只打印一行错误并继续。
- [tests/e2e/Cli.test.ts](../../tests/e2e/Cli.test.ts)：真实进程中，配置出错时先打印错误行，然后正常启动。
